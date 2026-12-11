// Officer <-> vendor chat: socket credentials, history paging and officer-only views.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { get, post, auth } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  auth: { user: { full_name: "Officer" }, role: "officer" },
}));

vi.mock("../services/api", () => ({
  default: { get, post, interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } },
}));
vi.mock("../context/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
vi.mock("../components/Vendors/VendorDocuments", () => ({ default: () => null }));
vi.mock("../components/Vendors/AIReviewOutcomes", () => ({ default: () => null }));
vi.mock("../components/Vendors/AuditHistory", () => ({ default: () => null }));

import { toast } from "react-toastify";
import communicationService from "../services/communicationService";
import CommunicationPage from "../pages/Officer/Vendors/CommunicationPage";
import VendorChatPage from "../pages/Public/VendorChatPage";
import VendorDetails from "../pages/Officer/Vendors/VendorDetails";

let sockets;
class FakeSocket {
  static OPEN = 1;
  constructor(url, protocols) {
    this.url = url;
    this.protocols = protocols;
    this.readyState = 1;
    sockets.push(this);
  }
  close() {}
  send() {}
}

const message = (id, minute) => ({
  id,
  content: `text-${id}`,
  sender_type: "vendor",
  sender_name: "Acme",
  message_type: "vendor_message",
  created_at: `2026-01-01T10:${String(minute).padStart(2, "0")}:00Z`,
});

// Newest first, with one message repeated across the two pages
const pages = {
  1: { results: [message("c", 3), message("b", 2)], next: "page-2" },
  2: { results: [message("b", 2), message("a", 1)], next: null },
};

function serve(url, config) {
  const page = config?.params?.page || 1;
  if (url.includes("/messages/") || url.includes("vendor-history")) {
    return Promise.resolve({ data: pages[page] });
  }
  if (url.includes("/validate/")) {
    return Promise.resolve({ data: { valid: true, otp_required: true, vendor_id: "v1", vendor_name: "Acme" } });
  }
  if (url === "/communication/chats/") {
    return Promise.resolve({ data: { results: [{ vendor_id: "v1", vendor_name: "Acme" }], total_pages: 1 } });
  }
  if (url.startsWith("/vendors/")) {
    return Promise.resolve({ data: { id: "v1", name: "Acme" } });
  }
  return Promise.resolve({ data: {} });
}

const renderAt = (path, route, element) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>
  );

const officerChat = () =>
  renderAt("/officer/communication/v1", "/officer/communication/:vendorId", <CommunicationPage />);
const vendorChat = () => renderAt("/vendor-chat/tok", "/vendor-chat/:token", <VendorChatPage />);
const vendorDetail = () => renderAt("/officer/vendors/v1", "/officer/vendors/:id", <VendorDetails />);

async function loadOlder() {
  await screen.findByText("text-c");
  fireEvent.click(screen.getByRole("button", { name: /load older messages/i }));
  await screen.findByText("text-a");
}

const shownTexts = () => screen.getAllByText(/^text-/).map((node) => node.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  sockets = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  sessionStorage.clear();
  localStorage.setItem("access", "the-jwt");
  auth.role = "officer";
  get.mockImplementation(serve);
  post.mockImplementation((url) =>
    Promise.resolve({
      data: url.includes("verify-otp") ? { success: true, session_secret: "sess~secret" } : { ticket: "tick-1" },
    })
  );
});

describe("officer chat", () => {
  it("test_officer_socket_url_has_ticket_and_no_jwt", async () => {
    officerChat();

    await waitFor(() => expect(sockets).toHaveLength(1));

    expect(sockets[0].url).toContain("?ticket=tick-1");
    expect(sockets[0].url).not.toContain("the-jwt");
  });

  it("test_officer_load_older_merges_without_duplicates", async () => {
    officerChat();

    await loadOlder();

    expect(shownTexts()).toEqual(["text-a", "text-b", "text-c"]);
  });

  it("test_officer_socket_open_refetches_missed_messages", async () => {
    officerChat();
    await screen.findByText("text-c");
    await waitFor(() => expect(sockets).toHaveLength(1));
    get.mockImplementation((url, config) =>
      url.includes("/messages/")
        ? Promise.resolve({ data: { results: [message("d", 4), message("c", 3)], next: "page-2" } })
        : serve(url, config)
    );

    await act(async () => sockets[0].onopen());

    expect(shownTexts()).toEqual(["text-b", "text-c", "text-d"]);
  });

  it("test_invite_email_not_sent_shows_error", async () => {
    post.mockImplementation((url) =>
      Promise.resolve({
        data: url.includes("invite")
          ? { email_sent: false, message: "could not be sent" }
          : { ticket: "t" },
      })
    );
    officerChat();
    await screen.findByText("text-c");

    fireEvent.click(screen.getByRole("button", { name: "Send Chat Link" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send Invitation" }));
    });

    expect(toast.error).toHaveBeenCalledWith("could not be sent");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("test_chat_list_multiple_pages_fetches_all", async () => {
    get.mockImplementation((url, config) =>
      Promise.resolve({ data: { results: [{ vendor_id: `v${config?.params?.page}` }], total_pages: 3 } })
    );

    const chats = await communicationService.getChatList();

    expect(chats.map((c) => c.vendor_id)).toEqual(["v1", "v2", "v3"]);
  });
});

describe("vendor chat", () => {
  async function passOtp() {
    await screen.findByText(/verify your identity/i);
    screen.getAllByRole("textbox").forEach((i) => fireEvent.change(i, { target: { value: "1" } }));
    fireEvent.click(screen.getByRole("button", { name: /continue to chat/i }));
  }

  async function connected() {
    sessionStorage.setItem("chatSession:tok", "sess~secret");
    vendorChat();
    await waitFor(() => expect(sockets).toHaveLength(1));
    act(() => sockets[0].onopen());
  }

  it("test_vendor_otp_success_stores_secret_and_passes_it", async () => {
    vendorChat();

    await passOtp();
    await waitFor(() => expect(sockets).toHaveLength(1));

    expect(sessionStorage.getItem("chatSession:tok")).toBe("sess~secret");
    expect(sockets[0].protocols).toEqual(["carbonsentry.chat", "sess~secret"]);
    expect(sockets[0].url).not.toContain("sess~secret");
    expect(get).toHaveBeenCalledWith("/communication/vendor-history/tok/", {
      params: { page: 1 },
      headers: { "X-Chat-Session": "sess~secret" },
    });
  });

  it("test_vendor_history_403_returns_to_otp", async () => {
    sessionStorage.setItem("chatSession:tok", "stale");
    get.mockImplementation((url, config) =>
      url.includes("vendor-history") ? Promise.reject({ response: { status: 403 } }) : serve(url, config)
    );

    vendorChat();

    await screen.findByText(/verify your identity/i);
    expect(sessionStorage.getItem("chatSession:tok")).toBeNull();
    expect(sockets).toHaveLength(0);
  });

  it("test_vendor_chat_opens_at_newest_message", async () => {
    const tops = new WeakMap();
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 500 });
    Object.defineProperty(HTMLElement.prototype, "scrollTop", {
      configurable: true,
      get() { return tops.get(this) || 0; },
      set(value) { tops.set(this, value); },
    });
    try {
      await connected();

      const list = (await screen.findByText("text-c")).closest(".overflow-y-auto");
      expect(list.scrollTop).toBe(500);
    } finally {
      delete HTMLElement.prototype.scrollHeight;
      delete HTMLElement.prototype.scrollTop;
    }
  });

  it("test_vendor_close_4002_returns_to_otp", async () => {
    await connected();

    act(() => sockets[0].onclose({ code: 4002 }));

    await screen.findByText(/verify your identity/i);
    expect(sessionStorage.getItem("chatSession:tok")).toBeNull();
    expect(screen.queryByText(/link expired/i)).not.toBeInTheDocument();
  });

  it("test_vendor_socket_open_refetches_missed_messages_and_keeps_cursor", async () => {
    sessionStorage.setItem("chatSession:tok", "sess~secret");
    vendorChat();
    await waitFor(() => expect(sockets).toHaveLength(1));
    act(() => sockets[0].onopen());
    await loadOlder();
    get.mockImplementation((url, config) =>
      url.includes("vendor-history")
        ? Promise.resolve({ data: { results: [message("d", 4), message("c", 3)], next: "page-2" } })
        : serve(url, config)
    );

    await act(async () => sockets[0].onopen());

    expect(shownTexts()).toEqual(["text-a", "text-b", "text-c", "text-d"]);
    expect(screen.queryByRole("button", { name: /load older messages/i })).not.toBeInTheDocument();
  });

  it("test_vendor_load_older_merges_without_duplicates", async () => {
    await connected();

    await loadOlder();

    expect(shownTexts()).toEqual(["text-a", "text-b", "text-c"]);
  });
});

describe("Vendor Detail messages", () => {
  it("test_vendor_detail_officer_load_older_merges_without_duplicates", async () => {
    vendorDetail();

    await loadOlder();

    expect(shownTexts()).toEqual(["text-a", "text-b", "text-c"]);
    expect(get).toHaveBeenCalledWith("/communication/chats/v1/messages/", {
      params: { page: 1, mark_read: 0 },
    });
  });

  it.each(["admin", "viewer"])("test_vendor_detail_%s_sees_no_timeline", async (role) => {
    auth.role = role;
    vendorDetail();

    await screen.findAllByText("Acme");
    await act(async () => {});

    expect(screen.queryByRole("heading", { name: "Messages" })).not.toBeInTheDocument();
    expect(get.mock.calls.filter(([url]) => url.includes("/messages/"))).toEqual([]);
  });
});
