import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../components/Dashboard/EmissionsOverview", () => ({ default: () => null }));

import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import reportService from "../services/reportService";
import ReportsPage from "../pages/Reports/ReportsPage";
import ReportPreview from "../pages/Reports/ReportPreview";
import GenerateReportModal from "../components/Reports/GenerateReportModal";
import AdminDashboard from "../pages/Admin/Dashboard";

const report = (status) => ({
  id: "r1", title: "Q1 Report", status, report_type: "compliance_summary",
  generated_by_name: "O", generated_at: "2026-01-01T00:00:00Z", data: {},
});

const authAs = (role) => useAuth.mockReturnValue({ role, user: { role } });

const serveReports = (status) =>
  api.get.mockImplementation((url) =>
    Promise.resolve({ data: url === "/reports/r1/" ? report(status) : { results: [report(status)] } })
  );

const renderPage = (element) =>
  render(
    <MemoryRouter initialEntries={["/x/r1"]}>
      <Routes><Route path="/x/:reportId" element={element} /></Routes>
    </MemoryRouter>
  );

beforeEach(() => vi.resetAllMocks());

describe("report workflow", () => {
  it("test_submit_button_officer_on_draft_report_submits_it", async () => {
    authAs("officer");
    serveReports("generated");
    api.post.mockResolvedValue({ data: report("submitted") });
    renderPage(<ReportsPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Submit" }));

    await waitFor(() => expect(screen.queryByRole("button", { name: "Submit" })).toBeNull());
    expect(api.post).toHaveBeenCalledWith("/reports/r1/submit/");
  });

  it("test_delete_button_officer_on_submitted_report_is_hidden", async () => {
    authAs("officer");
    serveReports("submitted");
    renderPage(<ReportsPage />);

    await screen.findByText("Q1 Report");

    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });

  it("test_return_report_admin_requires_comment_then_calls_api", async () => {
    authAs("admin");
    serveReports("submitted");
    api.patch.mockResolvedValue({ data: { ...report("returned"), approval_notes: "Fix totals" } });
    renderPage(<ReportPreview />);

    fireEvent.click(await screen.findByRole("button", { name: "Return Report" }));
    const confirm = screen.getByRole("button", { name: "Confirm Return" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/comment/i), { target: { value: "  Fix totals " } });
    fireEvent.click(confirm);

    expect(await screen.findByText("Returned with comment")).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith("/reports/r1/return/", { approval_notes: "Fix totals" });
  });

  it("test_get_reports_with_next_page_returns_every_page", async () => {
    api.get
      .mockResolvedValueOnce({ data: { results: [{ id: 1 }], next: "page-2" } })
      .mockResolvedValueOnce({ data: { results: [{ id: 2 }], next: null } });

    const reports = await reportService.getReports();

    expect(reports).toEqual([{ id: 1 }, { id: 2 }]);
    expect(api.get).toHaveBeenLastCalledWith("/reports/", { params: { page: 2 } });
  });

  it("test_generate_modal_org_report_offers_vendor_and_shows_date_to_error", async () => {
    api.get.mockResolvedValue({ data: [{ id: "v1", name: "Acme Corp" }] });
    api.post.mockRejectedValue({
      response: { status: 400, data: { date_to: ["date_to must be on or after date_from."] } },
    });
    render(<GenerateReportModal onClose={vi.fn()} onGenerated={vi.fn()} />);
    fireEvent.change(document.querySelector("select"), { target: { value: "compliance_summary" } });
    fireEvent.change(await screen.findByLabelText(/vendor.*optional/i), { target: { value: "v1" } });
    fireEvent.change(screen.getByPlaceholderText("Enter report title"), { target: { value: "T" } });

    fireEvent.click(screen.getByRole("button", { name: /^generate report$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("on or after date_from");
    expect(api.post).toHaveBeenCalledWith(
      "/reports/generate/", expect.objectContaining({ vendor_id: "v1" }),
    );
  });

  // The dashboard fetches this count but does not display it, so assert the query
  it("test_admin_dashboard_pending_approvals_queries_submitted_reports", async () => {
    api.get.mockResolvedValue({ data: { count: 0, results: [] } });

    render(<AdminDashboard />);

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith("/reports/", { params: { status: "submitted" } })
    );
  });
});
