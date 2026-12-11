import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../services/api", () => ({
  default: { get: mockGet, interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ role: "officer" }) }));
vi.mock("../components/Dashboard/EmissionsOverview", () => ({ default: () => null }));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import AdminDashboard from "../pages/Admin/Dashboard";
import VendorDetails from "../pages/Officer/Vendors/VendorDetails";

const RISK_URL = "/ai-validation/risk-profiles/";
const TABLE_PARAMS = { risk_level: "high,critical", page: 1, page_size: 5 };

const profile = (n, extra = {}) => ({
  id: `p${n}`, vendor_id: `v${n}`, vendor_name: `Vendor ${n}`, risk_level: "high",
  exceeds_threshold: false, flagged_documents: 0, risk_score: "65", ...extra,
});

function mockDashboard(table) {
  mockGet.mockImplementation((url, config) => {
    if (url === RISK_URL) {
      return config.params.risk_level
        ? table(config.params.page)
        : Promise.resolve({ data: { count: 9, results: [], average_risk_score: 50 } });
    }
    return Promise.resolve({ data: { results: [], count: 0 } });
  });
}

const page = (results, count = results.length) => () =>
  Promise.resolve({ data: { count, results, average_risk_score: 90 } });

const renderDashboard = () => render(<MemoryRouter><AdminDashboard /></MemoryRouter>);

beforeEach(() => vi.clearAllMocks());

describe("AdminDashboard high-risk vendors", () => {
  it("test_table_load_requests_high_and_critical_first_page", async () => {
    mockDashboard(page([profile(1)]));
    renderDashboard();

    expect(await screen.findByText("Vendor 1")).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith(RISK_URL, { params: TABLE_PARAMS });
  });

  it("test_next_page_click_refetches_only_the_table", async () => {
    mockDashboard((n) => page([profile(n)], 7)());
    renderDashboard();
    await screen.findByText("Page 1 of 2");
    await screen.findByText("Vendor 1");
    await waitFor(() => expect(mockGet).toHaveBeenCalledWith("/accounts/users/", { params: { role: "viewer" } }));
    mockGet.mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("Vendor 2")).toBeInTheDocument();
    expect(mockGet.mock.calls).toEqual([[RISK_URL, { params: { ...TABLE_PARAMS, page: 2 } }]]);
  });

  it("test_single_page_of_results_hides_paging_controls", async () => {
    mockDashboard(page([profile(1)]));
    renderDashboard();
    await screen.findByText("Vendor 1");

    expect(mockGet).toHaveBeenCalledWith(RISK_URL, { params: TABLE_PARAMS });
    expect(screen.queryByRole("button", { name: /next|previous/i })).not.toBeInTheDocument();
  });

  it("test_table_request_failure_shows_error_instead_of_empty_state", async () => {
    mockDashboard(() => Promise.reject(new Error("boom")));
    renderDashboard();

    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load high-risk vendors");
    expect(screen.queryByText("No high-risk vendors found")).not.toBeInTheDocument();
  });

  it("test_profile_with_expired_documents_shows_expired_reason", async () => {
    mockDashboard(page([profile(1, { has_expired_documents: true })]));
    renderDashboard();

    expect((await screen.findByText("Vendor 1")).closest("tr")).toHaveTextContent("Expired documents");
  });

  it("test_average_risk_score_comes_from_unfiltered_request", async () => {
    mockDashboard(page([profile(1)]));
    renderDashboard();

    const label = await screen.findByText("Avg Risk Score:");

    expect(label.parentElement).toHaveTextContent("2.5");
    expect(mockGet).toHaveBeenCalledWith(RISK_URL, { params: { page_size: 1 } });
  });
});

describe("VendorDetails risk explanation", () => {
  function renderVendor(riskExplanationEntries) {
    mockGet.mockImplementation((url) => {
      if (url === "/vendors/v1/") return Promise.resolve({ data: { id: "v1", name: "Acme Corp" } });
      if (url.includes("/documents/")) return Promise.resolve({ data: [] });
      if (url.includes("risk-profiles")) {
        return Promise.resolve({ data: { results: [profile(1, { risk_explanation: riskExplanationEntries })] } });
      }
      return Promise.resolve({ data: { results: [] } });
    });
    render(
      <MemoryRouter initialEntries={["/officer/vendors/v1"]}>
        <Routes>
          <Route path="/officer/vendors/:id" element={<VendorDetails />} />
        </Routes>
      </MemoryRouter>
    );
  }

  it("test_stored_explanation_present_shows_its_messages", async () => {
    renderVendor([{ rule: "rejected_documents", points: 20, message: "Rejected documents: ISO." }]);

    expect(await screen.findByText("Rejected documents: ISO.")).toBeInTheDocument();
    expect(screen.queryByText("Risk score is 3.3 out of 5.")).not.toBeInTheDocument();
  });

  it("test_stored_explanation_empty_falls_back_to_derived_reasons", async () => {
    renderVendor([]);

    expect(await screen.findByText("Risk score is 3.3 out of 5.")).toBeInTheDocument();
  });
});
