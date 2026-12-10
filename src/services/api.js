import axios from "axios";
import { isTransientError } from "../utils/apiErrors";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const api = axios.create({
  baseURL: `${API_BASE_URL}/api/`,
  headers: { "Content-Type": "application/json" },
});

// Anonymous endpoints: a stale token makes DRF answer 401, and their 401s must reach the caller.
const PUBLIC_AUTH_PATHS = [
  "accounts/auth/login/",
  "accounts/auth/token/refresh/",
  "accounts/auth/password/forgot/",
  "accounts/auth/password/reset/",
  "accounts/organizations/register/",
  "accounts/organizations/verify-email/",
  "accounts/organizations/resend-verification/",
];

const PUBLIC_PAGES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/verify-email-sent",
  "/upload",
  "/vendor-chat",
];

const isPublicAuthCall = (config) => {
  const url = (config?.url || "").replace(/^\//, "");
  return PUBLIC_AUTH_PATHS.some((path) => url.startsWith(path));
};

function endSession() {
  localStorage.removeItem("access");
  localStorage.removeItem("refresh");

  const current = window.location.pathname || "";
  const onPublicPage = PUBLIC_PAGES.some(
    (page) => current === page || current.startsWith(`${page}/`)
  );
  if (!onPublicPage) window.location.href = "/login";
}

api.interceptors.request.use((config) => {
  const access = localStorage.getItem("access");
  if (access && !isPublicAuthCall(config)) {
    config.headers.Authorization = `Bearer ${access}`;
  }
  return config;
});

let refreshPromise = null;

async function refreshAccessToken() {
  const refresh = localStorage.getItem("refresh");
  if (!refresh) {
    throw new Error("No refresh token available");
  }
  let res;
  try {
    res = await axios.post(
      `${API_BASE_URL}/api/accounts/auth/token/refresh/`,
      { refresh }
    );
  } catch (err) {
    // another tab may have rotated the token while this request was in flight
    const storedRefresh = localStorage.getItem("refresh");
    const storedAccess = localStorage.getItem("access");
    if (storedRefresh && storedRefresh !== refresh && storedAccess) {
      return storedAccess;
    }
    throw err;
  }
  const newAccess = res.data.access;
  localStorage.setItem("access", newAccess);
  // refresh tokens rotate: the one just used is now blacklisted
  if (res.data.refresh) {
    localStorage.setItem("refresh", res.data.refresh);
  }
  return newAccess;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;

    if (!error.response) {
      error.message = "Network error";
      return Promise.reject(error);
    }

    if (error.response.status === 401 && !original._retry && !isPublicAuthCall(original)) {
      original._retry = true;

      if (!localStorage.getItem("refresh")) {
        endSession();
        return Promise.reject(error);
      }

      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken().finally(() => {
            refreshPromise = null;
          });
        }
        const newAccess = await refreshPromise;
        original.headers.Authorization = `Bearer ${newAccess}`;
        return api(original);
      } catch (refreshError) {
        if (isTransientError(refreshError)) {
          // keep the session; surface why the refresh failed
          if (!refreshError.response) refreshError.message = "Network error";
          return Promise.reject(refreshError);
        }
        endSession();
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  }
);

export default api;