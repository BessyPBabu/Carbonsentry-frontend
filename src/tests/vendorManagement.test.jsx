import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockGet, mockPost, mockPatch, auth, toast } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPatch: vi.fn(),
  auth: { role: "officer" },
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock("../services/api", () => ({
  default: { get: mockGet, post: mockPost, patch: mockPatch },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("react-toastify", () => ({ toast }));
vi.mock("../components/Dashboard/EmissionsOverview", () => ({ default: () => null }));

import VendorsList from "../pages/Officer/Vendors/VendorsList";
import BulkUpload from "../pages/Officer/Vendors/BulkUpload";
import VendorDetails from "../pages/Officer/Vendors/VendorDetails";
import AdminDashboard from "../pages/Admin/Dashboard";
import ViewerDashboard from "../pages/Viewer/Dashboard";
import { riskService } from "../services/riskService";

const VENDOR = {
  id: "v1", name: "Acme Corp", industry: "Technology", industry_id: "i1", country: "India",
  contact_email: "a@acme.example", compliance_status: "compliant", risk_level: "high",
  risk_score: "80.00", total_co2_emissions: "1234.00", last_updated: "2026-01-01T00:00:00Z",
};
const DOC = {
  id: "d1", document_type: "Emission Report", status: "valid",
  file_url: "/media/report.pdf", upload_attempts: 7, uploaded_at: "2026-01-01T00:00:00Z",
};
const COMPLETED_JOB = { status: "completed", sent: 2, failed: 1, skipped: 3 };

const page = (results, count = results.length, next = null) => ({ data: { results, count, next } });

const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

const mockVendorList = (rows = [VENDOR]) =>
  mockGet.mockImplementation((url) => {
    if (url === "/vendors/") return Promise.resolve(page(rows));
    if (url.startsWith("/vendors/send-emails/")) return Promise.resolve({ data: COMPLETED_JOB });
    return Promise.resolve(page([]));
  });

const mockDetails = () =>
  mockGet.mockImplementation((url) => {
    if (url === "/vendors/v1/") return Promise.resolve({ data: VENDOR });
    if (url === "/vendors/v1/documents/") return Promise.resolve({ data: [DOC] });
    if (url.includes("risk-profiles")) {
      return Promise.resolve(page([{
        id: "r1", risk_level: "high", risk_score: "80.00", exceeds_threshold: true,
      }]));
    }
    if (url === "/ai-validation/validations/") {
      return Promise.resolve(page([{
        id: "o1", document_name: "Emission Report", status: "completed",
        flagged_reason: "Figures do not add up", requires_manual_review: true,
      }]));
    }
    if (url === "/audit_logs/") {
      return Promise.resolve(page([{
        id: "l1", action: "vendor_updated", actor_name: "Olive", created_at: "2026-01-02T00:00:00Z",
      }]));
    }
    if (url.startsWith("/vendors/documents/d1/")) {
      return Promise.resolve({
        data: new Blob(["pdf"]), headers: { "content-type": "application/pdf" },
      });
    }
    return Promise.resolve(page([]));
  });

async function renderDetails(role) {
  auth.role = role;
  mockDetails();
  render(
    <MemoryRouter initialEntries={["/x/v1"]}>
      <Routes><Route path="/x/:id" element={<VendorDetails />} /></Routes>
    </MemoryRouter>
  );
  await screen.findByRole("heading", { name: "Acme Corp" });
}

function uploadCsv() {
  const { container } = wrap(<BulkUpload />);
  const file = new File(["name"], "vendors.csv", { type: "text/csv" });
  fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Upload CSV" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.role = "officer";
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("VendorsList", () => {
  it("test_vendor_list_rows_with_risk_data_shows_score_and_co2", async () => {
    mockVendorList();
    wrap(<VendorsList />);

    expect(await screen.findByText("4.0/5")).toBeInTheDocument();
    expect(screen.getByText(`${(1234).toLocaleString()} t`)).toBeInTheDocument();
  });

  it("test_vendor_list_sort_changed_sends_ordering_param", async () => {
    mockVendorList();
    wrap(<VendorsList />);
    await screen.findByText("Acme Corp");

    fireEvent.change(screen.getByRole("combobox", { name: "Sort vendors" }), {
      target: { value: "-risk_level" },
    });

    await waitFor(() => expect(mockGet).toHaveBeenCalledWith(
      "/vendors/", { params: { page: 1, ordering: "-risk_level" } }));
  });

  it("test_vendor_list_search_with_no_results_keeps_same_input_mounted", async () => {
    mockVendorList([]);
    wrap(<VendorsList />);
    await screen.findByText("No vendors found");
    const input = screen.getByPlaceholderText(/search vendors/i);

    fireEvent.change(input, { target: { value: "zzz" } });

    expect(input).toBeInTheDocument();
    await screen.findByText("No vendors found");
    expect(screen.getByPlaceholderText(/search vendors/i)).toBe(input);
  });

  it("test_vendor_list_officer_emails_selected_shows_sent_failed_skipped", async () => {
    mockVendorList();
    mockPost.mockResolvedValue({ data: { job_id: "j1" } });
    wrap(<VendorsList />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Select Acme Corp" }));
    fireEvent.click(screen.getByRole("button", { name: "Email selected (1)" }));

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith("Emails: 2 sent, 1 failed, 3 skipped"));
    expect(mockPost).toHaveBeenCalledWith("/vendors/send-emails/", { vendor_ids: ["v1"] });
  });

  // The "no checkboxes" half alone also holds on HEAD, so pair it with the officer control.
  it.each(["admin", "viewer"])(
    "test_vendor_list_checkboxes_%s_role_hidden_but_officer_has_them",
    async (role) => {
      mockVendorList();
      const { unmount } = wrap(<VendorsList />);
      expect(await screen.findByRole("checkbox", { name: "Select Acme Corp" })).toBeInTheDocument();
      unmount();

      auth.role = role;
      wrap(<VendorsList />);
      await screen.findByText("Acme Corp");

      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    });
});

describe("BulkUpload", () => {
  it("test_bulk_upload_page_load_shows_template_columns", () => {
    wrap(<BulkUpload />);

    expect(screen.getByText("name, contact_email, industry, country")).toBeInTheDocument();
  });

  it("test_bulk_upload_more_than_20_row_errors_shows_all", async () => {
    const error_summary = Array.from({ length: 25 }, (_, i) => ({ row: i + 2, error: "Bad email" }));
    mockPost.mockResolvedValue({
      data: { total_rows: 25, success_count: 0, failure_count: 25, error_summary },
    });

    uploadCsv();

    expect(await screen.findByText("Row 26: Bad email")).toBeInTheDocument();
    expect(screen.getAllByText(/^Row \d+: Bad email$/)).toHaveLength(25);
  });

  it("test_bulk_upload_csv_file_server_error_shows_server_message", async () => {
    mockPost.mockRejectedValue({
      response: { status: 400, data: { csv_file: ["Missing required column: country"] } },
    });

    uploadCsv();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Missing required column: country"));
  });
});

describe("VendorDetails", () => {
  it("test_vendor_details_preview_and_download_fetch_blob_through_api", async () => {
    URL.createObjectURL = vi.fn(() => "blob:doc");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    await renderDetails("officer");

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    expect(await screen.findByTitle("Document Preview")).toHaveAttribute("src", "blob:doc");
    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1));
    for (const action of ["file", "download"]) {
      expect(mockGet).toHaveBeenCalledWith(
        `/vendors/documents/d1/${action}/`, { responseType: "blob" });
    }
  });

  it("test_vendor_details_document_row_shows_upload_count", async () => {
    await renderDetails("officer");

    expect(screen.getByRole("columnheader", { name: "Uploads" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "7" })).toBeInTheDocument();
  });

  it("test_vendor_details_high_risk_profile_shows_explanation", async () => {
    await renderDetails("officer");

    expect(screen.getByText("Risk score is 4.0 out of 5.")).toBeInTheDocument();
    expect(screen.getByText("Reported emissions are above the industry threshold."))
      .toBeInTheDocument();
  });

  it("test_vendor_details_with_validation_shows_ai_outcome", async () => {
    await renderDetails("officer");

    expect(await screen.findByText("Figures do not add up")).toBeInTheDocument();
    expect(screen.getByText("Manual review required")).toBeInTheDocument();
  });

  it("test_vendor_details_officer_edit_sends_patch_and_shows_field_error", async () => {
    mockPatch.mockRejectedValue({
      response: { status: 400, data: { contact_email: ["Enter a valid email address."] } },
    });
    await renderDetails("officer");

    fireEvent.click(screen.getByRole("button", { name: "Edit vendor" }));
    fireEvent.change(screen.getByLabelText("Contact Email"), { target: { value: "bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email address.");
    expect(mockPatch).toHaveBeenCalledWith("/vendors/v1/", {
      name: "Acme Corp", country: "India", contact_email: "bad", industry: "i1",
    });
  });

  it("test_vendor_details_admin_sees_audit_history_without_officer_actions", async () => {
    await renderDetails("admin");

    expect(await screen.findByText("vendor updated")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit vendor" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Email vendor" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open chat" })).not.toBeInTheDocument();
  });

  // "Never requests" alone also holds on HEAD, so require the rest of the new page to have loaded.
  it("test_vendor_details_viewer_loads_ai_outcomes_without_requesting_audit_logs", async () => {
    await renderDetails("viewer");

    await screen.findByText("Figures do not add up");

    expect(mockGet.mock.calls.map(([url]) => url)).not.toContain("/audit_logs/");
    expect(screen.queryByText("Audit History")).not.toBeInTheDocument();
  });
});

describe("dashboard totals", () => {
  // Every list returns one row but a much larger count.
  const mockCounts = () =>
    mockGet.mockImplementation((url, config) => {
      const params = config?.params || {};
      let count = 7;
      if (url === "/vendors/") {
        count = params.risk_level ? 20 : params.compliance_status ? 111 : params.document_status ? 9 : 250;
      }
      return Promise.resolve(page([{ id: "x" }], count));
    });

  it.each(["admin", "viewer"])(
    "test_%s_dashboard_paginated_vendors_shows_api_count_totals", async (role) => {
    const Dashboard = role === "admin" ? AdminDashboard : ViewerDashboard;
    mockCounts();

    wrap(<Dashboard />);

    const total = await screen.findByText("Total Vendors");
    expect(total.nextElementSibling).toHaveTextContent("250");
    expect(screen.getByText("High-Risk Vendors", { selector: "p" }).nextElementSibling)
      .toHaveTextContent("40");
  });

  it("test_viewer_dashboard_loaded_hides_pending_approvals", async () => {
    mockCounts();

    wrap(<ViewerDashboard />);
    await screen.findByText("Approved Reports");

    expect(screen.queryByText("Pending Approvals")).not.toBeInTheDocument();
  });
});

describe("riskService.getAllRiskProfiles", () => {
  it("test_get_all_risk_profiles_multiple_pages_returns_every_profile", async () => {
    mockGet
      .mockResolvedValueOnce(page([{ id: 1 }], 2, "next-url"))
      .mockResolvedValueOnce(page([{ id: 2 }], 2));

    const profiles = await riskService.getAllRiskProfiles();

    expect(profiles).toEqual([{ id: 1 }, { id: 2 }]);
    expect(mockGet).toHaveBeenLastCalledWith(
      "/ai-validation/risk-profiles/", { params: { page: 2, page_size: 200 } });
  });
});

describe("email job polling", () => {
  const polls = () =>
    mockGet.mock.calls.filter(([url]) => url === "/vendors/send-emails/j1/").length;

  async function startCampaign() {
    vi.useFakeTimers();
    mockVendorList();
    mockPost.mockResolvedValue({ data: { job_id: "j1" } });
    const view = wrap(<VendorsList />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    mockGet.mockImplementation(() => Promise.resolve({ data: { status: "processing" } }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Acme Corp" }));
    fireEvent.click(screen.getByRole("button", { name: "Email selected (1)" }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    return view;
  }

  it("test_email_polling_job_completed_stops_requesting", async () => {
    await startCampaign();
    mockGet.mockImplementation(() => Promise.resolve({ data: COMPLETED_JOB }));

    await act(() => vi.advanceTimersByTimeAsync(2000));
    await act(() => vi.advanceTimersByTimeAsync(20000));

    expect(polls()).toBe(2);
    expect(toast.warning).toHaveBeenCalledTimes(1);
  });

  it("test_email_polling_page_unmounted_stops_requesting", async () => {
    const { unmount } = await startCampaign();
    expect(polls()).toBe(1);

    unmount();
    await act(() => vi.advanceTimersByTimeAsync(20000));

    expect(polls()).toBe(1);
  });
});

describe("Admin dashboard review queue", () => {
  it("test_admin_dashboard_loaded_has_no_review_queue_count_or_request", async () => {
    mockGet.mockResolvedValue({ data: { results: [], count: 0 } });
    wrap(<AdminDashboard />);
    await screen.findByText("Risk Summary");

    expect(screen.queryByText("AI Review Queue:")).not.toBeInTheDocument();
    expect(mockGet.mock.calls.map(([url]) => url)).not.toContain("/ai-validation/manual-reviews/");
  });
});
