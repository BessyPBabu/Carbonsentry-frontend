import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../context/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: vi.fn(),
}));
vi.mock("../context/ThemeContext", () => ({
  ThemeProvider: ({ children }) => children,
  useTheme: () => ({ theme: "light", toggleTheme: () => {} }),
}));
vi.mock("../components/Layout/DashboardLayout", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});
vi.mock("../services/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../services/reportService", () => ({
  default: { getReports: vi.fn(), getReportById: vi.fn() },
}));

// App-level route tests only need to know which page was reached
vi.mock("../pages/Auth/Login", () => ({ default: () => <div>Login Page</div> }));
vi.mock("../pages/Auth/ForceChangePassword", () => ({ default: () => <div>Change Password Page</div> }));
vi.mock("../pages/Admin/Dashboard", () => ({ default: () => <div>Admin Home</div> }));
vi.mock("../pages/Officer/Dashboard", () => ({ default: () => <div>Officer Home</div> }));
vi.mock("../pages/Viewer/Dashboard", () => ({ default: () => <div>Viewer Home</div> }));
vi.mock("../pages/Officer/Vendors/VendorsList", () => ({ default: () => <div>Vendors Page</div> }));

import App from "../App";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import reportService from "../services/reportService";

const HOME = { admin: "Admin Home", officer: "Officer Home", viewer: "Viewer Home" };
const AREAS = ["admin", "officer", "viewer"];

const authAs = (role, extra = {}) =>
  useAuth.mockReturnValue({
    isAuthenticated: role !== null,
    loading: false,
    role,
    user: role ? { role, must_change_password: false } : null,
    ...extra,
  });

const visit = (path) => {
  window.history.pushState({}, "", path);
  return render(<App />);
};

const expectedPage = (actor) => {
  if (actor === "anonymous") return "Login Page";
  if (actor === "user") return "Change Password Page";
  return HOME[actor]; // own area renders it; any other area redirects to it
};

beforeEach(() => vi.clearAllMocks());

describe("route guards", () => {
  const cells = ["admin", "officer", "viewer", "user", "anonymous"].flatMap((actor) =>
    AREAS.map((area) => [actor, area])
  );

  it.each(cells)("test_guard_%s_visiting_%s_area_lands_on_allowed_page", (actor, area) => {
    authAs(actor === "anonymous" ? null : actor);

    visit(`/${area}/dashboard`);

    expect(screen.getByText(expectedPage(actor))).toBeInTheDocument();
  });

  it.each(AREAS)("test_guard_loading_%s_area_shows_loading_without_redirect", (area) => {
    authAs(null, { loading: true });

    visit(`/${area}/dashboard`);

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/${area}/dashboard`);
  });

  it.each(AREAS)("test_guard_must_change_password_%s_redirects_to_change_page", (role) => {
    authAs(role, { user: { role, must_change_password: true } });

    visit(`/${role}/dashboard`);

    expect(screen.getByText("Change Password Page")).toBeInTheDocument();
  });
});

describe("landing page after login", () => {
  it.each([
    ["admin", false, "Admin Home"],
    ["officer", false, "Officer Home"],
    ["viewer", false, "Viewer Home"],
    ["user", false, "Change Password Page"],
    ["officer", true, "Change Password Page"],
  ])("test_login_%s_with_must_change_%s_lands_on_%s", async (role, mustChange, page) => {
    const login = vi.fn().mockResolvedValue({ role, must_change_password: mustChange });
    useAuth.mockReturnValue({ login, loading: false });
    const { default: Login } = await vi.importActual("../pages/Auth/Login");
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          {AREAS.map((a) => (
            <Route key={a} path={`/${a}/dashboard`} element={<div>{HOME[a]}</div>} />
          ))}
          <Route path="/force-change-password" element={<div>Change Password Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText("email@company.com"), { target: { value: "a@b.co" } });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText(page)).toBeInTheDocument();
  });
});

const report = (status) => ({
  id: "r1", title: "Q1 Report", status, report_type: "compliance_summary",
  generated_by_name: "O", generated_at: "2026-01-01T00:00:00Z", data: {},
});

describe("report approval button", () => {
  it.each([
    ["admin", true],
    ["officer", false],
    ["viewer", false],
  ])("test_approve_button_%s_on_generated_report_visible_%s", async (role, visible) => {
    authAs(role);
    reportService.getReportById.mockResolvedValue(report("generated"));
    const { default: ReportPreview } = await vi.importActual("../pages/Reports/ReportPreview");

    render(
      <MemoryRouter initialEntries={["/x/r1"]}>
        <Routes><Route path="/x/:reportId" element={<ReportPreview />} /></Routes>
      </MemoryRouter>
    );
    await screen.findByText("Q1 Report");

    expect(screen.queryByRole("button", { name: /approve report/i }) !== null).toBe(visible);
  });
});

describe("write buttons on list pages", () => {
  const renderActual = async (path) => {
    const { default: Page } = await vi.importActual(path);
    render(<MemoryRouter><Page /></MemoryRouter>);
  };
  const writeButtons = () =>
    screen.queryAllByRole("button", { name: /generate|delete|approve|add|upload|send|edit/i });

  it.each(["viewer", "admin"])("test_reports_page_%s_has_no_write_buttons", async (role) => {
    authAs(role);
    reportService.getReports.mockResolvedValue([report("generated")]);

    await renderActual("../pages/Reports/ReportsPage");
    await screen.findByText("Q1 Report");

    expect(writeButtons()).toEqual([]);
  });

  it("test_reports_page_officer_has_generate_and_delete_buttons", async () => {
    authAs("officer");
    reportService.getReports.mockResolvedValue([report("generated")]);

    await renderActual("../pages/Reports/ReportsPage");
    await screen.findByText("Q1 Report");

    expect(writeButtons().map((b) => b.textContent)).toEqual(["+ Generate Report", "Delete"]);
  });

  const mockVendors = (results) =>
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: url === "/vendors/" ? { results, count: results.length, total_pages: 1 } : [] })
    );
  const vendor = {
    id: "v1", name: "Acme Corp", contact_email: "a@acme.test", country: "India",
    industry_name: "Tech", compliance_status: "pending", risk_level: "low",
  };

  it.each([
    ["populated", [vendor], "Acme Corp"],
    ["empty", [], "No vendors found"],
  ])("test_vendors_page_viewer_%s_list_has_no_write_buttons", async (_name, results, marker) => {
    authAs("viewer");
    mockVendors(results);

    await renderActual("../pages/Officer/Vendors/VendorsList");
    await screen.findByText(marker);

    expect(writeButtons()).toEqual([]);
  });

  it("test_vendors_page_officer_has_add_and_upload_buttons", async () => {
    authAs("officer");
    mockVendors([vendor]);

    await renderActual("../pages/Officer/Vendors/VendorsList");
    await screen.findByText("Acme Corp");

    expect(writeButtons().map((b) => b.textContent)).toEqual(["+ Add Vendor", "Bulk Upload CSV"]);
  });
});
