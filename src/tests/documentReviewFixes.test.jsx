import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../services/api";
import { validationService } from "../services/validationService";
import DocumentsList from "../pages/Officer/Documents/DocumentsList";
import AIReviewQueue from "../pages/Validation/AIReviewQueue";

vi.mock("../services/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../services/validationService", () => ({
  validationService: {
    triggerValidation: vi.fn(),
    getReviewQueue: vi.fn(),
    resolveReview: vi.fn(),
  },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ role: "officer" }) }));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

beforeEach(() => vi.clearAllMocks());

const doc = (id, validationStatus) => ({
  id, vendor_name: id, document_type: "Report", status: "uploaded",
  validation: validationStatus ? { status: validationStatus } : null,
});

describe("DocumentsList validate button", () => {
  const rowOf = (name) => within(screen.getByRole("cell", { name }).closest("tr"));

  it("is offered for missing, pending and failed validations but not processing", async () => {
    const docs = [doc("none"), doc("queued", "pending"), doc("broken", "failed"), doc("running", "processing")];
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === "/vendors/" ? { results: [] } : { count: docs.length, results: docs },
    }));
    render(<MemoryRouter><DocumentsList /></MemoryRouter>);
    await screen.findByRole("table");

    for (const name of ["none", "queued", "broken"]) {
      expect(rowOf(name).getByRole("button", { name: "Validate" })).toBeInTheDocument();
    }
    expect(rowOf("running").queryByRole("button", { name: "Validate" })).not.toBeInTheDocument();
  });

  it("stays hidden after retrying a failed validation the worker has not picked up", async () => {
    api.get.mockImplementation((url) => Promise.resolve({
      data: url === "/vendors/" ? { results: [] } : { count: 1, results: [doc("broken", "failed")] },
    }));
    validationService.triggerValidation.mockResolvedValue({});
    const { unmount } = render(<MemoryRouter><DocumentsList /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "Validate" }));

    await screen.findByRole("table");
    await waitFor(() => expect(screen.getByText("Validating…")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Validate" })).not.toBeInTheDocument();
    unmount();
  });
});

describe("AIReviewQueue", () => {
  it("shows the server message and reloads the queue when a review was superseded", async () => {
    validationService.getReviewQueue
      .mockResolvedValueOnce({ count: 1, results: [{ id: "r1", validation: {} }] })
      .mockResolvedValue({ count: 0, results: [] });
    validationService.resolveReview.mockRejectedValue({
      response: { status: 409, data: { error: "This review was superseded" } },
    });
    render(<MemoryRouter><AIReviewQueue /></MemoryRouter>);

    fireEvent.change(await screen.findByPlaceholderText(/add review notes/i), { target: { value: "Checked" } });
    fireEvent.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("This review was superseded"));
    expect(validationService.getReviewQueue).toHaveBeenCalledTimes(2);
  });
});
