import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));

vi.mock("../services/api", () => ({ default: { get: mockGet } }));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import AuditLogsPage from "../pages/Officer/AuditLogs/AuditLogsPage";

const aiEntry = {
  id: "1", created_at: "2026-01-15T10:00:00Z", actor_name: "AI", actor_email: "system",
  action: "validation_failed", entity_type: "DocumentValidation", entity_id: "abc", details: {},
};

const callsTo = (url) => mockGet.mock.calls.filter(([u]) => u === url);
const lastParams = (url) => callsTo(url).at(-1)?.[1]?.params;

beforeEach(() => {
  vi.clearAllMocks();
  mockGet.mockImplementation((url) => {
    const data = {
      "/audit_logs/": { count: 25, results: [aiEntry] },
      "/audit_logs/action_choices/": [],
      "/audit_logs/actors/": [{ id: "u1", name: "Olive Officer", email: "o@test.com" }],
      "/vendors/": { next: null, results: [{ id: "v1", name: "Acme" }] },
      "/audit_logs/export_csv/": "csv",
    }[url];
    return Promise.resolve({ data });
  });
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  window.scrollTo = vi.fn();
});

async function renderOnPageTwo() {
  render(<AuditLogsPage />);
  await screen.findByRole("option", { name: "Olive Officer" });
  await screen.findByRole("option", { name: "Acme" });
  fireEvent.click(await screen.findByRole("button", { name: "2" }));
  await waitFor(() => expect(lastParams("/audit_logs/").page).toBe(2));
}

describe("AuditLogsPage actor and vendor filters", () => {
  it.each([
    ["Actor", "actor", "u1"],
    ["Vendor", "vendor", "v1"],
  ])("sends the %s filter and returns to page 1", async (label, param, value) => {
    await renderOnPageTwo();

    fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });

    await waitFor(() =>
      expect(lastParams("/audit_logs/")).toMatchObject({ [param]: value, page: 1 }));
  });

  it("exports with the same actor and vendor filters", async () => {
    await renderOnPageTwo();
    fireEvent.change(screen.getByRole("combobox", { name: "Actor" }), { target: { value: "u1" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Vendor" }), { target: { value: "v1" } });

    fireEvent.click(screen.getByRole("button", { name: /export csv/i }));

    await waitFor(() =>
      expect(lastParams("/audit_logs/export_csv/")).toEqual({ actor: "u1", vendor: "v1" }));
  });

  it("shows an AI entry without the placeholder email", async () => {
    render(<AuditLogsPage />);

    expect(await screen.findByText("AI")).toBeInTheDocument();
    expect(screen.queryByText("system")).not.toBeInTheDocument();
  });
});
