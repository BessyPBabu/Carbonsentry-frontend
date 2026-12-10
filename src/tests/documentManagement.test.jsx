import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import api from "../services/api";
import VendorUpload from "../pages/Public/VendorUpload";
import DocumentsList from "../pages/Officer/Documents/DocumentsList";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../services/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-toastify", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

beforeEach(() => vi.resetAllMocks());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const renderUpload = async (doc = {}) => {
  axios.get.mockResolvedValue({
    data: {
      vendor_name: "Acme",
      max_upload_mb: 10,
      pending_documents: [{ id: "d1", document_type: "Emission Report", ...doc }],
    },
  });
  const view = render(
    <MemoryRouter initialEntries={["/upload/t1"]}>
      <Routes>
        <Route path="/upload/:token" element={<VendorUpload />} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText("Emission Report");
  return view;
};

describe("VendorUpload", () => {
  it.each([
    ["invalid", "The emissions figure could not be found.", "Rejected: The emissions figure could not be found."],
    ["expired", null, "Expired — please upload a current document"],
  ])("test_vendor_upload_%s_document_shows_reason_and_expiry", async (status, reason, shown) => {
    await renderUpload({ status, rejection_reason: reason, expiry_date: "2020-01-15" });

    expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.getByText(/Expiry date: .*2020/)).toBeInTheDocument();
  });

  it("test_vendor_upload_oversize_file_is_blocked_before_posting", async () => {
    const { container } = await renderUpload();
    const file = new File(["x"], "big.pdf");
    Object.defineProperty(file, "size", { value: 10 * 1024 * 1024 + 1 });

    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));

    expect(screen.getByRole("alert")).toHaveTextContent("big.pdf is larger than the 10 MB limit");
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("test_vendor_upload_instructions_list_accepted_types_and_limit", async () => {
    await renderUpload();

    expect(screen.getByText(/accepted: PDF, JPG, PNG, WEBP, TIFF \(max 10 MB\)/)).toBeInTheDocument();
    expect(screen.queryByText(/DOCX/)).not.toBeInTheDocument();
  });
});

const ROW = {
  id: "doc-1",
  vendor_name: "Acme",
  document_type: "Emission Report",
  status: "invalid",
  download_url: "/d",
};

const mockApi = ({ job, fileType = "image/png" } = {}) => {
  const jobs = [{ status: "queued" }, job];
  api.get.mockImplementation(async (url, config) => {
    if (url === "/vendors/") {
      const page = config?.params?.page ?? 1;
      return { data: { total_pages: 2, results: [{ id: `v${page}`, name: `Vendor page ${page}` }] } };
    }
    if (url.startsWith("/vendors/documents/?")) {
      return { data: { count: 30, results: [ROW], status_counts: { pending: 7, valid: 12, flagged: 4 } } };
    }
    if (url.startsWith("/vendors/send-emails/")) return { data: jobs.shift() };
    return { data: new Blob(["x"]), headers: { "content-type": fileType } };
  });
};

const renderList = async () => {
  render(
    <MemoryRouter>
      <DocumentsList />
    </MemoryRouter>
  );
  await screen.findByText("Emission Report");
};

describe("DocumentsList", () => {
  it.each([
    ["Pending Upload", "7"],
    ["Valid", "12"],
    ["Flagged", "4"],
  ])("test_documents_list_%s_stat_uses_server_status_counts", async (title, total) => {
    mockApi();

    await renderList();

    const card = screen.getAllByText(title).find((el) => el.tagName === "DIV").parentElement;
    expect(within(card).getByText(total)).toBeInTheDocument();
  });

  it("test_documents_list_vendor_filter_includes_every_page", async () => {
    mockApi();

    await renderList();

    expect(await screen.findByRole("option", { name: "Vendor page 2" })).toBeInTheDocument();
  });

  it.each([
    ["image/png", "png"],
    ["image/jpeg", "jpg"],
  ])("test_documents_list_download_of_%s_keeps_type_and_extension", async (fileType, extension) => {
    mockApi({ fileType });
    const create = vi.fn(() => "blob:x");
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    let name;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      name = this.download;
    });
    await renderList();

    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() => expect(name).toBe(`Emission Report.${extension}`));
    expect(create.mock.calls[0][0].type).toBe(fileType);
  });

  it.each([
    ["sent", { sent: 1, failed: 0 }, "success", "Upload link sent to vendor"],
    ["failed", { sent: 0, failed: 1 }, "error", "Failed to send upload link"],
  ])("test_documents_list_resend_%s_job_reports_outcome", async (_, counts, level, message) => {
    mockApi({ job: { status: "completed", ...counts } });
    api.post.mockResolvedValue({ data: { job_id: "j1" } });
    await renderList();
    vi.useFakeTimers();

    fireEvent.click(screen.getByRole("button", { name: "Resend Link" }));
    await act(() => vi.advanceTimersByTimeAsync(2000));

    expect(toast[level]).toHaveBeenCalledWith(message);
  });
});
