import { it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import VendorUpload from "../pages/Public/VendorUpload";

vi.mock("axios", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("react-toastify", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

it("test_vendor_upload_rejected_file_shows_server_reason", async () => {
  axios.get.mockResolvedValue({
    data: { vendor_name: "Acme", pending_documents: [{ id: "d1", document_type: "Emission Report" }] },
  });
  axios.post.mockRejectedValue({
    response: { status: 400, data: { file: ["File extension “html” is not allowed."] } },
  });

  const { container } = render(
    <MemoryRouter initialEntries={["/upload/t1"]}>
      <Routes>
        <Route path="/upload/:token" element={<VendorUpload />} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText("Emission Report");
  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: [new File(["x"], "a.html")] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Upload" }));

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("File extension “html” is not allowed.")
  );
});
