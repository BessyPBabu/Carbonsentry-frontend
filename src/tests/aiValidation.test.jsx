import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../services/api", () => ({
  default: { get: mockGet, interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } },
}));

vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ role: "officer" }) }));

vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock("../services/reportService", () => ({ default: { getReportById: vi.fn() } }));

import VendorDetails from "../pages/Officer/Vendors/VendorDetails";
import ReportPreview from "../pages/Reports/ReportPreview";
import reportService from "../services/reportService";
import DocumentsList from "../pages/Officer/Documents/DocumentsList";

const VENDOR = {
  id: "v1", name: "Acme Corp", industry: "Technology", country: "India",
  contact_email: "acme@acme.com", compliance_status: "compliant", risk_level: "low",
};

function renderAt(path, route, element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>
  );
}

async function openVendorWithUnit(unit) {
  mockGet.mockImplementation((url) => {
    if (url === "/vendors/v1/") return Promise.resolve({ data: VENDOR });
    if (url.includes("/documents/")) return Promise.resolve({
      data: [{
        id: "d1", document_type: "Emission Report", status: "flagged",
        validation: { metadata: { co2_value: 750, co2_unit: unit } },
      }],
    });
    if (url.includes("risk-profiles")) return Promise.resolve({
      data: [{ id: "rp1", vendor_id: "v1", total_co2_emissions: "1500.00", risk_score: "60" }],
    });
    return Promise.resolve({ data: [] });
  });
  renderAt("/officer/vendors/v1", "/officer/vendors/:id", <VendorDetails />);
  await screen.findByText("Total Reported Emissions");
}

async function openReportWithUnit(unit) {
  reportService.getReportById.mockResolvedValue({
    id: "r1", title: "Unit Report", status: "generated", report_type: "vendor_compliance_report",
    data: {
      vendor: { name: "Acme Corp" },
      emission_verification: {
        document_details: [{
          document_type: "Emission Report", document_status: "flagged",
          co2_extracted: 750, co2_unit: unit,
        }],
      },
    },
  });
  renderAt("/officer/reports/r1", "/officer/reports/:reportId", <ReportPreview />);
  await screen.findByText("Document Detail");
}

describe("CO2 unit display", () => {
  beforeEach(() => vi.clearAllMocks());

  it("test_vendor_details_summary_card_blank_unit_shows_unit_unknown", async () => {
    await openVendorWithUnit("");

    expect(screen.getByText("750", { selector: "p" })).toHaveTextContent("750unit unknown");
  });

  it("test_vendor_details_documents_table_blank_unit_shows_unit_unknown", async () => {
    await openVendorWithUnit("");

    expect(screen.getByRole("cell", { name: /750/ })).toHaveTextContent("750 unit unknown");
  });

  it.each([
    ["kg", "750 kg"],
    ["", "750 unit unknown"],
  ])("test_report_preview_document_table_unit_%s_shows_%s", async (unit, cell) => {
    await openReportWithUnit(unit);

    expect(screen.getByRole("cell", { name: cell })).toBeInTheDocument();
  });
});

describe("Expired documents", () => {
  beforeEach(() => vi.clearAllMocks());

  it("test_documents_list_expired_document_is_not_marked_validated", async () => {
    const doc = (id, status) => ({
      id, status, vendor_name: `Vendor ${id}`, document_type: "Emission Report",
      validation: { status: "completed", requires_manual_review: false },
    });
    mockGet.mockResolvedValue({ data: [doc("d1", "expired"), doc("d2", "valid")] });

    renderAt("/officer/documents", "/officer/documents", <DocumentsList />);
    await screen.findByText("Vendor d1");

    expect(screen.getAllByText("Validated ✓")).toHaveLength(1);
  });
});
