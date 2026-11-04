import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../services/api", () => ({
  default: {
    get:    mockGet,
    post:   vi.fn(),
    delete: vi.fn(),
    patch:  vi.fn(),
    put:    vi.fn(),
    interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
  },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../context/ThemeContext", () => ({
  useTheme:      () => ({ theme: "light", toggleTheme: vi.fn() }),
  ThemeProvider: ({ children }) => children,
}));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import EmissionsOverview from "../components/Dashboard/EmissionsOverview";
import AdminDashboard    from "../pages/Admin/Dashboard";
import OfficerDashboard  from "../pages/Officer/Dashboard";
import { highRiskReason } from "../utils/riskReasons";

beforeEach(() => vi.clearAllMocks());

const OVERVIEW = {
  total_co2_tonnes: 1234.5,
  verification_coverage_pct: 66.7,
  documents_expiring_30d: 3,
  skipped_unknown_unit: 2,
  by_industry: [{ industry: "Steel", total_co2_tonnes: 1000, vendor_count: 2 }],
  top_vendors: [{ vendor_id: "v1", vendor_name: "Acme Steel", total_co2_tonnes: 900, industry: "Steel" }],
  risk_levels: { low: 1, medium: 0, high: 2, critical: 3, unknown: 4 },
};

const tile = (label) => screen.getByText(label).nextElementSibling;

function wrap(element) {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="*" element={element} />
      </Routes>
    </MemoryRouter>
  );
}

describe("EmissionsOverview", () => {
  it("renders the figures from the API", async () => {
    mockGet.mockResolvedValue({ data: OVERVIEW });
    render(<EmissionsOverview />);

    await waitFor(() => expect(tile("Total emissions (tCO2e)")).toHaveTextContent("1,234.5"));
    expect(mockGet).toHaveBeenCalledWith("/ai-validation/emissions-overview/");
    expect(tile("Verification coverage")).toHaveTextContent("66.7%");
    expect(tile("Documents expiring (30 days)")).toHaveTextContent("3");
    expect(tile("Skipped (unknown unit)")).toHaveTextContent("2");
    expect(screen.getByText("Acme Steel")).toBeInTheDocument();
    expect(screen.getByText("Steel")).toBeInTheDocument();
  });

  it("keeps a real zero as 0, not a dash", async () => {
    mockGet.mockResolvedValue({
      data: { ...OVERVIEW, total_co2_tonnes: 0, verification_coverage_pct: 0, documents_expiring_30d: 0, skipped_unknown_unit: 0 },
    });
    render(<EmissionsOverview />);

    await waitFor(() => expect(tile("Total emissions (tCO2e)")).toHaveTextContent(/^0$/));
    expect(tile("Verification coverage")).toHaveTextContent(/^0%$/);
    expect(tile("Skipped (unknown unit)")).toHaveTextContent(/^0$/);
  });

  it("shows dashes for missing or null values", async () => {
    mockGet.mockResolvedValue({
      data: { total_co2_tonnes: null, verification_coverage_pct: null, documents_expiring_30d: undefined },
    });
    render(<EmissionsOverview />);

    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    await waitFor(() => expect(tile("Total emissions (tCO2e)")).toHaveTextContent(/^—$/));
    expect(tile("Verification coverage")).toHaveTextContent(/^—$/);
    expect(tile("Documents expiring (30 days)")).toHaveTextContent(/^—$/);
    expect(tile("Skipped (unknown unit)")).toHaveTextContent(/^—$/);
  });

  it("lists every risk level including unknown", async () => {
    mockGet.mockResolvedValue({ data: OVERVIEW });
    render(<EmissionsOverview />);

    const heading = await screen.findByRole("heading", { name: "Vendors by risk level" });
    const list = heading.nextElementSibling;
    const rows = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toEqual(["low1", "medium0", "high2", "critical3", "unknown4"]);
  });

  it("shows a notice and dashes when the request fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockGet.mockRejectedValue(new Error("boom"));
    render(<EmissionsOverview />);

    expect(await screen.findByText(/unavailable/i)).toBeInTheDocument();
    expect(tile("Total emissions (tCO2e)")).toHaveTextContent(/^—$/);
  });
});

describe("highRiskReason", () => {
  it("names the real reasons", () => {
    expect(highRiskReason({ exceeds_threshold: true, flagged_documents: 2 }))
      .toBe("Exceeds emission threshold, Flagged documents");
  });

  it("flags expired documents by vendor", () => {
    expect(highRiskReason({ vendor_id: "v1", risk_score: "10" }, new Set(["v1"]))).toBe("Expired documents");
  });

  it("falls back to high score only when it is really high and nothing else applies", () => {
    expect(highRiskReason({ risk_score: "72.5" })).toBe("High risk score");
    expect(highRiskReason({ risk_score: "30" })).toBe("");
    expect(highRiskReason({ risk_score: null })).toBe("");
    expect(highRiskReason({ risk_score: "0" })).toBe("");
  });

  it("returns an empty string for missing profiles", () => {
    expect(highRiskReason(null)).toBe("");
  });
});

describe("dashboards", () => {
  const mockApi = (profiles = []) =>
    mockGet.mockImplementation((url) => {
      if (url.includes("emissions-overview")) return Promise.resolve({ data: OVERVIEW });
      if (url.includes("risk-profiles"))      return Promise.resolve({ data: profiles });
      if (url.includes("documents"))          return Promise.resolve({ data: [{ vendor_id: "v3", status: "expired" }] });
      return Promise.resolve({ data: { results: [], count: 0 } });
    });

  it("shows the overview on the admin dashboard with the real high-risk reasons", async () => {
    const { useAuth } = await import("../context/AuthContext");
    useAuth.mockReturnValue({ user: { role: "admin" }, role: "admin", organizationName: "Org" });
    mockApi([
      { id: "p1", vendor_id: "v1", vendor_name: "Over Threshold", risk_level: "critical", exceeds_threshold: true, flagged_documents: 0, risk_score: "90" },
      { id: "p2", vendor_id: "v2", vendor_name: "Flagged Co", risk_level: "high", exceeds_threshold: false, flagged_documents: 2, risk_score: "65" },
      { id: "p3", vendor_id: "v3", vendor_name: "Expired Co", risk_level: "high", exceeds_threshold: false, flagged_documents: 0, risk_score: "61" },
      { id: "p4", vendor_id: "v4", vendor_name: "Score Only", risk_level: "high", exceeds_threshold: false, flagged_documents: 0, risk_score: "70" },
      { id: "p5", vendor_id: "v5", vendor_name: "No Reason", risk_level: "high", exceeds_threshold: false, flagged_documents: 0, risk_score: null },
    ]);
    wrap(<AdminDashboard />);

    expect(await screen.findByRole("heading", { name: "Emissions Overview" })).toBeInTheDocument();
    const rowOf = (name) => screen.getByText(name).closest("tr");
    await waitFor(() => expect(rowOf("Over Threshold")).toHaveTextContent("Exceeds emission threshold"));
    expect(rowOf("Flagged Co")).toHaveTextContent("Flagged documents");
    expect(rowOf("Expired Co")).toHaveTextContent("Expired documents");
    expect(rowOf("Score Only")).toHaveTextContent("High risk score");
    expect(rowOf("No Reason")).not.toHaveTextContent(/threshold|flagged|expired|score/i);
  });

  it("shows the overview on the officer dashboard", async () => {
    const { useAuth } = await import("../context/AuthContext");
    useAuth.mockReturnValue({ user: { role: "officer" }, role: "officer", organizationName: "Org" });
    mockApi();
    wrap(<OfficerDashboard />);

    expect(await screen.findByRole("heading", { name: "Emissions Overview" })).toBeInTheDocument();
    await waitFor(() => expect(tile("Total emissions (tCO2e)")).toHaveTextContent("1,234.5"));
  });
});
