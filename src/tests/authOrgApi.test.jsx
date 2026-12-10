// Regression tests for token handling: the real api.js interceptors run against a
// fake transport (instance adapter + stubbed axios.post for the refresh call).
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import axios, { AxiosError } from "axios";
import api from "../services/api";
import { AuthProvider, useAuth } from "../context/AuthContext";

const originalAdapter = api.defaults.adapter;
const originalLocation = window.location;

const reply = (config, data) =>
  Promise.resolve({ data, status: 200, statusText: "OK", headers: {}, config });

const httpError = (status, config = {}) =>
  new AxiosError("failed", "ERR", config, {}, { status, data: {}, headers: {}, config });

const networkError = () => new AxiosError("Network Error", "ERR_NETWORK", {}, {});

/** Rejects the old access token with 401 and accepts anything else. */
const expiredSessionAdapter = vi.fn((config) => {
  if (config.headers.Authorization !== "Bearer new-access") {
    return Promise.reject(httpError(401, config));
  }
  if (config.url.includes("users/me")) return reply(config, { role: "officer" });
  return reply(config, { name: "Test Org" });
});

const setPath = (pathname) =>
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: { href: "", pathname },
  });

const storeSession = (access = "old-access", refresh = "old-refresh") => {
  localStorage.setItem("access", access);
  localStorage.setItem("refresh", refresh);
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  setPath("/officer/dashboard");
  api.defaults.adapter = expiredSessionAdapter;
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  Object.defineProperty(window, "location", {
    configurable: true,
    writable: true,
    value: originalLocation,
  });
  vi.restoreAllMocks();
});

describe("api token refresh", () => {
  it("saves the rotated refresh token", async () => {
    storeSession();
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { access: "new-access", refresh: "new-refresh" },
    });

    await api.get("accounts/users/me/");

    expect(localStorage.getItem("refresh")).toBe("new-refresh");
  });

  it.each([
    "accounts/auth/login/",
    "/accounts/auth/password/forgot/",
    "/accounts/auth/password/reset/",
    "/accounts/organizations/register/",
    "accounts/organizations/resend-verification/",
  ])("sends %s without Authorization and without refreshing on 401", async (url) => {
    storeSession();
    const refresh = vi.spyOn(axios, "post");

    await expect(api.post(url, {})).rejects.toMatchObject({ response: { status: 401 } });

    expect(expiredSessionAdapter.mock.calls[0][0].headers.Authorization).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();
    expect(window.location.href).toBe("");
  });

  it.each(["/upload/abc", "/vendor-chat/abc", "/login"])(
    "does not redirect from public page %s when the refresh is rejected",
    async (path) => {
      setPath(path);
      storeSession();
      vi.spyOn(axios, "post").mockRejectedValue(httpError(401));

      await expect(api.get("accounts/users/me/")).rejects.toBeDefined();

      expect(localStorage.getItem("refresh")).toBeNull();
      expect(window.location.href).toBe("");
    }
  );

  it.each([
    ["a network error", networkError],
    ["a 503", () => httpError(503)],
  ])("keeps both tokens when the refresh fails with %s", async (_label, makeError) => {
    storeSession();
    vi.spyOn(axios, "post").mockRejectedValue(makeError());

    await expect(api.get("accounts/users/me/")).rejects.toBeDefined();

    expect(localStorage.getItem("access")).toBe("old-access");
    expect(localStorage.getItem("refresh")).toBe("old-refresh");
    expect(window.location.href).toBe("");
  });

  it("uses the tokens another tab rotated while the refresh was in flight", async () => {
    storeSession();
    vi.spyOn(axios, "post").mockImplementation(() => {
      storeSession("new-access", "new-refresh");
      return Promise.reject(httpError(401));
    });

    const res = await api.get("accounts/users/me/");

    expect(res.data).toEqual({ role: "officer" });
    expect(localStorage.getItem("refresh")).toBe("new-refresh");
    expect(window.location.href).toBe("");
  });
});

function Probe() {
  const { isAuthenticated, role } = useAuth();
  return <p>{isAuthenticated ? `signed in as ${role}` : "signed out"}</p>;
}

const expiredJwt = () => {
  const payload = btoa(JSON.stringify({ role: "officer", exp: 1 }));
  return `${btoa("{}")}.${payload}.sig`;
};

describe("AuthProvider reload with an expired access token", () => {
  it("restores the session through the refresh token", async () => {
    storeSession(expiredJwt());
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { access: "new-access", refresh: "new-refresh" },
    });

    render(<AuthProvider><Probe /></AuthProvider>);

    await waitFor(() => expect(screen.getByText("signed in as officer")).toBeInTheDocument());
  });

  it("keeps the refresh token when the server is unreachable", async () => {
    storeSession(expiredJwt());
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(axios, "post").mockRejectedValue(networkError());

    render(<AuthProvider><Probe /></AuthProvider>);

    await waitFor(() => expect(screen.getByText("signed out")).toBeInTheDocument());
    expect(localStorage.getItem("refresh")).toBe("old-refresh");
  });
});
