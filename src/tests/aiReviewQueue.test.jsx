import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import api from "../services/api";
import { validationService } from "../services/validationService";
import ReviewDetailsPanel from "../components/Validation/ReviewDetailsPanel";
import AIReviewQueue from "../pages/Validation/AIReviewQueue";
import OfficerDashboard from "../pages/Officer/Dashboard";
import DocumentsList from "../pages/Officer/Documents/DocumentsList";
import VendorUpload from "../pages/Public/VendorUpload";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../services/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../services/validationService", () => ({
  validationService: { getReviewQueue: vi.fn(), resolveReview: vi.fn() },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ role: "officer" }) }));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const { createObjectURL, revokeObjectURL } = URL;

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
  vi.restoreAllMocks();
});

const review = (id, validation = {}) => ({
  id, priority: "low", reason: `reason ${id}`,
  validation: { vendor_name: `Vendor ${id}`, document_name: "ISO Cert", ...validation },
});

const wrap = (element) => render(<MemoryRouter>{element}</MemoryRouter>);
const notesBox = () => screen.getByPlaceholderText(/add review notes/i);
const typeNotes = (value) => fireEvent.change(notesBox(), { target: { value } });
const approve = () => fireEvent.click(screen.getByRole("button", { name: "Approve" }));

describe("ReviewDetailsPanel comment", () => {
  it.each([["empty", ""], ["whitespace", "  \n "]])(
    "test_approve_with_%s_comment_makes_no_call",
    (_, value) => {
      const onResolve = vi.fn().mockResolvedValue();
      wrap(<ReviewDetailsPanel review={review("r1")} onResolve={onResolve} />);

      typeNotes(value);
      approve();

      expect(onResolve).not.toHaveBeenCalled();
    },
  );

  it("test_approve_with_padded_comment_sends_trimmed_comment", async () => {
    const onResolve = vi.fn().mockResolvedValue();
    wrap(<ReviewDetailsPanel review={review("r1")} onResolve={onResolve} />);

    typeNotes("  Checked original  ");
    approve();

    await waitFor(() => expect(onResolve).toHaveBeenCalledWith("approved", "Checked original"));
  });
});

describe("ReviewDetailsPanel document preview", () => {
  const withDocument = review("r1", { document_id: "d1" });

  beforeEach(() => {
    api.get.mockResolvedValue({
      headers: { "content-type": "application/pdf" }, data: new Blob(["%PDF-1.4"]),
    });
  });

  it("test_view_document_click_fetches_and_shows_file", async () => {
    wrap(<ReviewDetailsPanel review={withDocument} onResolve={vi.fn()} />);
    expect(api.get).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "View document" }));

    expect(await screen.findByTitle("Document Preview")).toHaveAttribute("src", "blob:preview");
    expect(api.get).toHaveBeenCalledWith("/vendors/documents/d1/file/", { responseType: "blob" });
  });

  it("test_hide_document_click_removes_preview", async () => {
    wrap(<ReviewDetailsPanel review={withDocument} onResolve={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "View document" }));
    await screen.findByTitle("Document Preview");

    fireEvent.click(screen.getByRole("button", { name: "Hide document" }));

    expect(screen.queryByTitle("Document Preview")).not.toBeInTheDocument();
  });

  it("test_view_document_without_document_id_is_not_offered", () => {
    wrap(<ReviewDetailsPanel review={review("r1")} onResolve={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "View document" })).not.toBeInTheDocument();
  });
});

describe("AIReviewQueue", () => {
  it("test_selecting_another_review_clears_comment", async () => {
    validationService.getReviewQueue.mockResolvedValue({
      count: 2, results: [review("r1"), review("r2")],
    });
    wrap(<AIReviewQueue />);
    await screen.findByPlaceholderText(/add review notes/i);
    typeNotes("meant for the first review");

    fireEvent.click(screen.getByRole("cell", { name: "Vendor r2" }));

    expect(notesBox()).toHaveValue("");
  });

  it("test_queue_load_requests_pending_and_in_progress", async () => {
    validationService.getReviewQueue.mockResolvedValue({ count: 0, results: [] });

    wrap(<AIReviewQueue />);

    await screen.findByText(/no documents pending review/i);
    expect(validationService.getReviewQueue).toHaveBeenCalledWith(
      expect.objectContaining({ status: "pending,in_progress" }),
    );
  });

  it("test_resolving_last_item_on_page_two_falls_back_to_page_one", async () => {
    const firstPage = Array.from({ length: 10 }, (_, i) => review(`r${i}`));
    let resolved = false;
    validationService.getReviewQueue.mockImplementation(({ page }) => {
      if (page === 1) {
        return Promise.resolve({ count: resolved ? 10 : 11, results: firstPage });
      }
      return resolved
        ? Promise.reject({ response: { status: 404 } })
        : Promise.resolve({ count: 11, results: [review("last")] });
    });
    validationService.resolveReview.mockImplementation(async () => { resolved = true; });
    wrap(<AIReviewQueue />);
    fireEvent.click(await screen.findByRole("button", { name: "2" }));
    await screen.findByRole("cell", { name: "Vendor last" });

    typeNotes("Checked");
    approve();

    expect(await screen.findByRole("cell", { name: "Vendor r0" })).toBeInTheDocument();
    expect(screen.queryByRole("cell", { name: "Vendor last" })).not.toBeInTheDocument();
    expect(validationService.getReviewQueue).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1 }),
    );
  });
});

describe("OfficerDashboard review queue", () => {
  it("test_dashboard_load_requests_pending_and_in_progress_reviews", async () => {
    api.get.mockResolvedValue({ data: { results: [], count: 0 } });

    wrap(<OfficerDashboard />);

    await screen.findByText(/no items pending review/i);
    expect(api.get).toHaveBeenCalledWith("/ai-validation/manual-reviews/", {
      params: { status: "pending,in_progress", page_size: 5 },
    });
  });
});

const reasonBox = () => screen.getByLabelText("Reason for vendor (optional)");
const typeReason = (value) => fireEvent.change(reasonBox(), { target: { value } });
const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

describe("ReviewDetailsPanel vendor reason", () => {
  it.each([["Reject", "rejected"], ["Request changes", "needs_changes"]])(
    "test_%s_click_passes_vendor_reason_with_%s_decision",
    async (button, decision) => {
      const onResolve = vi.fn().mockResolvedValue();
      wrap(<ReviewDetailsPanel review={review("r1")} onResolve={onResolve} />);

      typeNotes("Internal");
      typeReason("Sign page 2");
      press(button);

      await waitFor(() =>
        expect(onResolve).toHaveBeenCalledWith(decision, "Internal", "Sign page 2"));
    },
  );

  it("test_approve_with_vendor_reason_typed_does_not_pass_it", async () => {
    const onResolve = vi.fn().mockResolvedValue();
    wrap(<ReviewDetailsPanel review={review("r1")} onResolve={onResolve} />);

    typeNotes("Internal");
    typeReason("Sign page 2");
    approve();

    await waitFor(() => expect(onResolve).toHaveBeenCalled());
    expect(onResolve.mock.calls[0]).toEqual(["approved", "Internal"]);
  });

  it("test_request_changes_without_internal_note_makes_no_call", () => {
    const onResolve = vi.fn();
    wrap(<ReviewDetailsPanel review={review("r1")} onResolve={onResolve} />);

    typeReason("Sign page 2");
    press("Request changes");

    expect(onResolve).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it("test_vendor_reason_box_limits_input_to_500_characters", () => {
    wrap(<ReviewDetailsPanel review={review("r1")} onResolve={vi.fn()} />);

    expect(reasonBox()).toHaveAttribute("maxlength", "500");
  });
});

describe("validationService.resolveReview vendor reason", () => {
  const send = async (decision, reason) => {
    const { validationService: real } = await vi.importActual("../services/validationService");
    api.post.mockResolvedValue({ data: {} });
    await real.resolveReview("r1", decision, "Internal", reason);
    return api.post.mock.calls[0][1];
  };

  it.each(["rejected", "needs_changes"])(
    "test_resolve_%s_with_reason_sends_trimmed_vendor_reason",
    async (decision) => {
      const body = await send(decision, "  Sign page 2  ");

      expect(body).toEqual({ decision, notes: "Internal", vendor_reason: "Sign page 2" });
    },
  );

  it.each([
    ["rejected", ""], ["needs_changes", "   "], ["needs_changes", undefined],
    ["approved", "Sign page 2"],
  ])("test_resolve_%s_with_reason_%j_omits_vendor_reason", async (decision, reason) => {
    const body = await send(decision, reason);

    expect(body).toEqual({ decision, notes: "Internal" });
  });
});

describe("AIReviewQueue request changes", () => {
  it("test_request_changes_sends_reason_and_keeps_item_in_queue", async () => {
    validationService.getReviewQueue.mockResolvedValue({ count: 1, results: [review("r1")] });
    validationService.resolveReview.mockResolvedValue({});
    wrap(<AIReviewQueue />);
    await screen.findByPlaceholderText(/add review notes/i);

    typeNotes("Internal");
    typeReason("Sign page 2");
    press("Request changes");

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(
      "Changes requested. The review stays in the queue"));
    expect(validationService.resolveReview).toHaveBeenCalledWith(
      "r1", "needs_changes", "Internal", "Sign page 2");
    expect(await screen.findByRole("cell", { name: "Vendor r1" })).toBeInTheDocument();
  });

  it("test_selecting_another_review_clears_vendor_reason", async () => {
    validationService.getReviewQueue.mockResolvedValue({
      count: 2, results: [review("r1"), review("r2")],
    });
    wrap(<AIReviewQueue />);
    await screen.findByPlaceholderText(/add review notes/i);
    typeReason("meant for the first vendor");

    fireEvent.click(screen.getByRole("cell", { name: "Vendor r2" }));

    expect(reasonBox()).toHaveValue("");
  });
});

describe("VendorUpload changes requested", () => {
  const openPage = async (doc) => {
    axios.get.mockResolvedValue({
      data: {
        vendor_name: "Acme", max_upload_mb: 10,
        pending_documents: [
          { id: "d1", document_type: "Emission Report", status: "needs_changes", ...doc },
          { id: "d2", document_type: "ISO Cert", status: "pending" },
        ],
      },
    });
    const view = render(
      <MemoryRouter initialEntries={["/upload/t1"]}>
        <Routes><Route path="/upload/:token" element={<VendorUpload />} /></Routes>
      </MemoryRouter>,
    );
    await screen.findByText("Emission Report");
    return view;
  };

  it("test_needs_changes_document_shows_badge_and_reviewer_reason", async () => {
    await openPage({ rejection_reason: "Sign page 2" });

    expect(screen.getByText("Changes requested")).toBeInTheDocument();
    expect(screen.getByText("Sign page 2")).toBeInTheDocument();
  });

  it("test_needs_changes_document_upload_posts_file_and_shows_uploaded", async () => {
    axios.post.mockResolvedValue({ data: {} });
    const { container } = await openPage({ rejection_reason: "Sign page 2" });

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(["x"], "signed.pdf")] },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Upload" })[0]);

    expect(await screen.findByText(/uploaded successfully/i)).toBeInTheDocument();
    expect(axios.post.mock.calls[0][1].get("document_id")).toBe("d1");
    expect(screen.queryByText("Changes requested")).not.toBeInTheDocument();
  });
});

describe("DocumentsList resend link for requested changes", () => {
  const row = (id, status, reuploadRequested) => ({
    id, vendor_name: id, document_type: "Report", status,
    validation: { status: "completed", reupload_requested: reuploadRequested },
  });

  const openList = async (rows) => {
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === "/vendors/" ? { results: [] } : { count: rows.length, results: rows },
    }));
    wrap(<DocumentsList />);
    await screen.findByRole("table");
  };
  const resendIn = (name) =>
    within(screen.getByRole("cell", { name }).closest("tr"))
      .queryByRole("button", { name: "Resend Link" });

  it.each(["flagged", "uploaded"])(
    "test_%s_document_with_reupload_requested_offers_resend_link",
    async (status) => {
      await openList([row("asked", status, true), row("ai-only", status, false)]);

      expect(resendIn("asked")).toBeInTheDocument();
      expect(resendIn("ai-only")).not.toBeInTheDocument();
    },
  );

  it("test_resend_link_click_on_requested_document_posts_resend", async () => {
    api.post.mockResolvedValue({ data: { status: "queued", job_id: "j1" } });
    await openList([row("asked", "flagged", true)]);

    fireEvent.click(resendIn("asked"));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/vendors/documents/asked/resend-link/"));
  });
});
