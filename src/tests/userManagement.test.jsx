// Regression tests for the user management UI fixes.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { toast } from "react-toastify";
import App from "../App";
import ProtectedRoute from "../components/Auth/ProtectedRoute";
import { AuthProvider } from "../context/AuthContext";
import AddUser from "../pages/Admin/AddUser";
import EditUser from "../pages/Admin/EditUser";
import UserManagement from "../pages/Admin/UserManagement";
import ForceChangePassword from "../pages/Auth/ForceChangePassword";
import ResetPassword from "../pages/Auth/ResetPassword";
import VendorsList from "../pages/Officer/Vendors/VendorsList";
import ReportsPage from "../pages/Reports/ReportsPage";
import VendorRiskList from "../pages/Validation/VendorRiskList";
import api from "../services/api";
import reportService from "../services/reportService";
import { riskService } from "../services/riskService";

const { auth } = vi.hoisted(() => ({ auth: { current: null } }));

// auth.current = null means "use the real AuthProvider"
vi.mock("../context/AuthContext", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useAuth: () => auth.current ?? actual.useAuth() };
});
vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("../services/reportService", () => ({ default: { getReports: vi.fn() } }));
vi.mock("../services/riskService", () => ({ riskService: { getAllRiskProfiles: vi.fn() } }));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  ToastContainer: () => null,
}));
vi.mock("../pages/Officer/Vendors/VendorDetails", () => ({
  default: () => <p>vendor details page</p>,
}));
vi.mock("../components/Layout/DashboardLayout", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});

function Location() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

const renderAt = (element, path = "/", entry = path) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={path} element={element} />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  auth.current = { role: "admin", user: { id: "me" }, loading: false };
});

// ── User list ────────────────────────────────────────────────────────────────

const row = (extra) => ({
  id: "u1",
  full_name: "New Hire",
  email: "new@acme.com",
  role: "user",
  intended_role: "viewer",
  email_status: "sent",
  status: "active",
  ...extra,
});

async function renderUsers(extra) {
  api.get.mockResolvedValue({ data: { count: 1, results: [row(extra)] } });
  renderAt(<UserManagement />);
  await screen.findByText("New Hire");
  return userEvent.setup();
}

const tableRow = () => screen.getByText("New Hire").closest("tr");

describe("UserManagement", () => {
  it("shows the intended role and a pending badge for an invitee", async () => {
    await renderUsers();

    expect(tableRow()).toHaveTextContent("viewer");
    expect(tableRow()).toHaveTextContent("pending");
  });

  it.each([
    ["failed", "Email failed"],
    ["queued", "Sending"],
  ])("shows a badge when email_status is %s", async (email_status, label) => {
    await renderUsers({ email_status });

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("resends the invite of a pending user", async () => {
    api.post.mockResolvedValue({ data: { email_status: "queued" } });
    const user = await renderUsers();

    await user.click(screen.getByRole("button", { name: "Resend invite" }));

    expect(api.post).toHaveBeenCalledWith("/accounts/users/u1/resend-invite/");
    expect(toast.success).toHaveBeenCalledWith("The invite email is being sent");
  });

  it.each([
    ["resend invite", "Resend invite"],
    ["password reset", /^Reset\s+PW$/],
  ])("shows the server message as an error when the %s email failed", async (_, name) => {
    api.post.mockResolvedValue({ data: { email_status: "failed", message: "Not sent." } });
    const user = await renderUsers();

    await user.click(screen.getByRole("button", { name }));

    expect(toast.error).toHaveBeenCalledWith("Not sent.");
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("AddUser", () => {
  it("says the invite email is being sent", async () => {
    api.post.mockResolvedValue({ data: { email_status: "queued" } });
    const user = userEvent.setup();
    renderAt(<AddUser />);
    await user.type(screen.getByPlaceholderText("Enter full name"), "New Hire");
    await user.type(screen.getByPlaceholderText("user@company.com"), "new@acme.com");

    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(toast.success.mock.calls[0][0]).toMatch(/invite email is being sent/i);
  });
});

// ── Edit user ────────────────────────────────────────────────────────────────

async function renderEdit(extra, id = "u1") {
  api.get.mockResolvedValue({ data: { ...row(extra), is_active: true } });
  api.patch.mockResolvedValue({ data: {} });
  renderAt(<EditUser />, "/edit/:id", `/edit/${id}`);
  await screen.findByDisplayValue("New Hire");
  return userEvent.setup();
}

const save = (user) => user.click(screen.getByRole("button", { name: /save|update/i }));

describe("EditUser", () => {
  it("selects the intended role of a pending user", async () => {
    await renderEdit();

    expect(screen.getByLabelText(/^Role/)).toHaveValue("viewer");
  });

  it("sends the new intended role of a pending user as role", async () => {
    const user = await renderEdit();
    await user.selectOptions(screen.getByLabelText(/^Role/), "officer");

    await save(user);

    expect(api.patch.mock.calls[0][1]).toMatchObject({ role: "officer" });
  });

  it("shows an admin role as read-only and does not send it", async () => {
    const user = await renderEdit({ role: "admin", intended_role: "" });
    const field = screen.getByLabelText(/^Role/);

    await save(user);

    expect(field).toHaveAttribute("readonly");
    expect(field).toHaveValue("Admin");
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty("role");
  });

  it("does not send is_active for the admin's own account", async () => {
    const user = await renderEdit({ role: "admin", intended_role: "" }, "me");

    await save(user);

    expect(api.patch.mock.calls[0][1]).toEqual({ full_name: "New Hire" });
  });
});

// ── Password pages ───────────────────────────────────────────────────────────

const base64 = (value) => btoa(JSON.stringify(value));

describe("forced password change", () => {
  afterEach(() => vi.useRealTimers());

  it("lands a pending user on the confirmed role's dashboard", async () => {
    auth.current = null;
    const exp = 4102444800; // 2100-01-01
    localStorage.setItem("access", `${base64({ alg: "none" })}.${base64({ exp, role: "user" })}.x`);
    let role = "user";
    api.get.mockImplementation((url) =>
      Promise.resolve({
        data: url.includes("users/me")
          ? { id: "u1", email: "new@acme.com", role, must_change_password: role === "user" }
          : { name: "Acme" },
      })
    );
    api.post.mockImplementation(() => {
      role = "officer";
      return Promise.resolve({ data: {} });
    });
    render(
      <MemoryRouter initialEntries={["/force-change-password"]}>
        <AuthProvider>
          <Routes>
            <Route path="/force-change-password" element={<ForceChangePassword />} />
            <Route
              path="/officer/dashboard"
              element={
                <ProtectedRoute allowedRoles={["officer"]}>
                  <p>officer dashboard</p>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Location />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
    const current = await screen.findByPlaceholderText("Enter your current password");
    vi.useFakeTimers();
    const fill = (element, value) => fireEvent.change(element, { target: { value } });
    fill(current, "Temp!Quartz7Lamp");
    fill(screen.getByPlaceholderText(/Create a strong password/), "Zebra!Quartz7Lamp");
    fill(screen.getByPlaceholderText("Re-enter your new password"), "Zebra!Quartz7Lamp");

    fireEvent.click(screen.getByRole("button", { name: "Change Password" }));
    await act(() => vi.advanceTimersByTimeAsync(2000));

    expect(screen.getByText("officer dashboard")).toBeInTheDocument();
  });
});

async function submitReset(data) {
  auth.current = { logout: vi.fn() };
  api.post.mockRejectedValue({ response: { status: 400, data } });
  const user = userEvent.setup();
  renderAt(<ResetPassword />, "/reset-password/:uid/:token", "/reset-password/abc/def");
  await user.type(screen.getByPlaceholderText("Min 8 characters"), "Zebra!Quartz7Lamp");
  await user.type(screen.getByPlaceholderText("Re-enter new password"), "Zebra!Quartz7Lamp");
  await user.click(screen.getByRole("button", { name: /reset|set|change|update/i }));
}

describe("ResetPassword", () => {
  it("offers a new link when the link is rejected", async () => {
    await submitReset({ non_field_errors: ["Invalid or expired token"] });

    expect(await screen.findByRole("link", { name: "Request a new link" })).toHaveAttribute(
      "href",
      "/forgot-password"
    );
  });

  it("does not offer a new link when only the password is rejected", async () => {
    await submitReset({ password: ["This password is too common."] });

    await screen.findByText(/too common/i);
    expect(screen.queryByRole("link", { name: "Request a new link" })).not.toBeInTheDocument();
  });
});

// ── Role base paths and vendor detail routes ─────────────────────────────────

function mockVendors() {
  api.get.mockImplementation((url) =>
    Promise.resolve({
      data:
        url === "/vendors/"
          ? { count: 1, results: [{ id: "v1", name: "Acme Supply" }] }
          : [],
    })
  );
}

describe("role base paths", () => {
  it.each(["admin", "viewer"])("links %s to the vendor details of their area", async (role) => {
    auth.current = { role };
    mockVendors();

    renderAt(<VendorsList />);

    expect(await screen.findByRole("link", { name: "View Details" })).toHaveAttribute(
      "href",
      `/${role}/vendors/v1`
    );
  });

  it("opens a report inside the viewer area", async () => {
    auth.current = { role: "viewer" };
    reportService.getReports.mockResolvedValue([{ id: "r1", title: "Q1", status: "approved" }]);
    const user = userEvent.setup();
    renderAt(<ReportsPage />);
    await screen.findByText("Q1");

    await user.click(screen.getByRole("button", { name: /view/i }));

    expect(screen.getByTestId("location")).toHaveTextContent("/viewer/reports/r1");
  });

  it("opens a risk analysis inside the viewer area", async () => {
    auth.current = { role: "viewer" };
    riskService.getAllRiskProfiles.mockResolvedValue([
      { id: "p1", vendor_id: "v1", vendor_name: "Acme Supply", risk_level: "high" },
    ]);
    const user = userEvent.setup();
    renderAt(<VendorRiskList />);

    await user.click(await screen.findByRole("button", { name: "View Details" }));

    expect(screen.getByTestId("location")).toHaveTextContent("/viewer/risk-analysis/v1");
  });

  it.each(["admin", "viewer"])("routes /%s/vendors/:id to the vendor details", async (role) => {
    auth.current = { role, isAuthenticated: true, loading: false, user: {} };
    window.history.pushState({}, "", `/${role}/vendors/v1`);

    render(<App />);

    await waitFor(() => expect(screen.getByText("vendor details page")).toBeInTheDocument());
  });
});
