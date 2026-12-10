import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import VendorRiskAnalysis from "../pages/Validation/VendorRiskAnalysis";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../services/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const REVIEWS = "/ai-validation/manual-reviews/";

const openAs = async (role) => {
  useAuth.mockReturnValue({ role });
  api.get.mockImplementation((url) => {
    if (url === "/ai-validation/risk-profiles/") {
      return Promise.resolve({ data: [{ id: "p1", vendor_name: "Acme Corp", risk_level: "low" }] });
    }
    if (url === REVIEWS) {
      return Promise.resolve({
        data: [{ id: "r1", reason: "Blurry scan", created_at: "2026-01-01T00:00:00Z" }],
      });
    }
    return Promise.resolve({ data: [] });
  });
  render(
    <MemoryRouter initialEntries={["/risk/v1"]}>
      <Routes>
        <Route path="/risk/:vendorId" element={<VendorRiskAnalysis />} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findAllByText(/Acme Corp/);
};

const askedForReviews = () => api.get.mock.calls.some(([url]) => url === REVIEWS);

describe("VendorRiskAnalysis review decision", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(["viewer", "admin"])("test_risk_analysis_%s_does_not_request_or_show_review", async (role) => {
    await openAs(role);

    expect(askedForReviews()).toBe(false);
    expect(screen.queryByText("Blurry scan")).toBeNull();
  });

  it.each(["officer"])("test_risk_analysis_%s_sees_review", async (role) => {
    await openAs(role);

    expect(askedForReviews()).toBe(true);
    expect(await screen.findByText("Blurry scan")).toBeTruthy();
  });
});
