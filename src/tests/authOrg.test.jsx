// Regression tests for the auth / organization UI fixes.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { toast } from "react-toastify";
import api from "../services/api";
import ProtectedRoute from "../components/Auth/ProtectedRoute";
import AddUser from "../pages/Admin/AddUser";
import EditUser from "../pages/Admin/EditUser";
import UserManagement from "../pages/Admin/UserManagement";
import ForceChangePassword from "../pages/Auth/ForceChangePassword";
import Login from "../pages/Auth/Login";
import Register from "../pages/Auth/Register";
import ResetPassword from "../pages/Auth/ResetPassword";
import VerifyEmail from "../pages/Auth/VerifyEmail";
import VerifyEmailSent from "../pages/Auth/VerifyEmailSent";

const { auth } = vi.hoisted(() => ({ auth: { current: {} } }));

vi.mock("../context/AuthContext", () => ({ useAuth: () => auth.current }));
vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const RESEND = "accounts/organizations/resend-verification/";
const RESEND_BUTTON = { name: "Resend verification email" };

const failure = (status, data) => ({ response: { status, data } });

const renderAt = (element, path = "/", entry = path) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={path} element={element} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  auth.current = { loading: false, isAuthenticated: false, login: vi.fn(), logout: vi.fn() };
});

async function submitLogin(error) {
  auth.current.login = vi.fn().mockRejectedValue(error);
  const user = userEvent.setup();
  renderAt(<Login />);
  await user.type(screen.getByPlaceholderText("email@company.com"), "Boss@Acme.com");
  await user.type(screen.getByPlaceholderText("••••••••"), "Secret@Pass1");
  await user.click(screen.getByRole("button", { name: /^log ?in$/i }));
  return user;
}

describe("Login", () => {
  it("shows the server detail on 401", async () => {
    await submitLogin(failure(401, { detail: "This account has been disabled." }));

    expect(toast.error).toHaveBeenCalledWith("This account has been disabled.");
  });

  it("offers to resend verification when the organization is unverified", async () => {
    api.post.mockResolvedValue({ data: { message: "Sent." } });
    const user = await submitLogin(
      failure(403, { error: "Organization not verified", email: "boss@acme.com" })
    );

    await user.click(screen.getByRole("button", RESEND_BUTTON));

    expect(api.post).toHaveBeenCalledWith(RESEND, { email: "boss@acme.com" });
    expect(await screen.findByRole("status")).toHaveTextContent("Sent.");
  });
});

describe("resend verification on the email pages", () => {
  it("VerifyEmail error state resends to a typed address", async () => {
    api.get.mockRejectedValue(failure(400, { message: "Link expired" }));
    api.post.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderAt(<VerifyEmail />, "/verify-email/:token", "/verify-email/abc");

    await user.type(await screen.findByLabelText("Email address"), "Boss@Acme.com");
    await user.click(screen.getByRole("button", RESEND_BUTTON));

    expect(api.post).toHaveBeenCalledWith(RESEND, { email: "boss@acme.com" });
  });

  it("VerifyEmailSent resends to the registered address", async () => {
    api.post.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderAt(<VerifyEmailSent />, "/", { pathname: "/", state: { email: "boss@acme.com" } });

    await user.click(screen.getByRole("button", RESEND_BUTTON));

    expect(api.post).toHaveBeenCalledWith(RESEND, { email: "boss@acme.com" });
  });
});

describe("Register", () => {
  it("warns when the verification email was not sent", async () => {
    api.post.mockResolvedValue({ data: { email: "boss@acme.com", email_sent: false } });
    const user = userEvent.setup();
    renderAt(<Register />);
    await user.type(screen.getByPlaceholderText("Your company name"), "Acme");
    await user.type(screen.getByPlaceholderText(/manufacturing/i), "Logistics");
    await user.type(screen.getByPlaceholderText(/germany/i), "India");
    await user.type(screen.getByPlaceholderText("your.email@company.com"), "boss@acme.com");
    await user.type(screen.getByPlaceholderText(/strong password/i), "Zebra!Quartz7Lamp");

    await user.click(screen.getByRole("button", { name: /register|create/i }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(toast.warning.mock.calls[0][0]).toMatch(/could not be sent/i);
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("forced password change", () => {
  it("redirects an admin who must change their password", () => {
    auth.current = {
      loading: false,
      isAuthenticated: true,
      role: "admin",
      user: { must_change_password: true },
    };

    renderAt(<ProtectedRoute allowedRoles={["admin"]}><p>dashboard</p></ProtectedRoute>);

    expect(screen.queryByText("dashboard")).not.toBeInTheDocument();
    expect(screen.getByText("elsewhere")).toBeInTheDocument();
  });

  it("stores the new token pair returned by the server", async () => {
    localStorage.setItem("access", "old-access");
    localStorage.setItem("refresh", "old-refresh");
    auth.current = { user: { email: "boss@acme.com", role: "officer" }, loadUser: vi.fn() };
    api.post.mockResolvedValue({ data: { access: "new-access", refresh: "new-refresh" } });
    const user = userEvent.setup();
    renderAt(<ForceChangePassword />);
    await user.type(screen.getByPlaceholderText("Enter your current password"), "Temp!Value9");
    await user.type(screen.getByPlaceholderText(/create a strong password/i), "Zebra!Quartz7Lamp");
    await user.type(screen.getByPlaceholderText("Re-enter your new password"), "Zebra!Quartz7Lamp");

    await user.click(screen.getByRole("button", { name: "Change Password" }));

    await waitFor(() => expect(localStorage.getItem("refresh")).toBe("new-refresh"));
    expect(localStorage.getItem("access")).toBe("new-access");
  });
});

describe("ResetPassword", () => {
  it("shows the password field errors from the server", async () => {
    api.post.mockRejectedValue(failure(400, { password: ["This password is too common."] }));
    const user = userEvent.setup();
    renderAt(<ResetPassword />, "/reset-password/:uid/:token", "/reset-password/u/t");
    await user.type(screen.getByPlaceholderText("Min 8 characters"), "P@ssw0rd");
    await user.type(screen.getByPlaceholderText("Re-enter new password"), "P@ssw0rd");

    await user.click(screen.getByRole("button", { name: "Reset Password" }));

    expect(await screen.findByText("This password is too common.")).toBeInTheDocument();
  });
});

async function submitAddUser() {
  const user = userEvent.setup();
  renderAt(<AddUser />);
  await user.type(screen.getByPlaceholderText("Enter full name"), "New Person");
  await user.type(screen.getByPlaceholderText("user@company.com"), "new@acme.com");
  await user.click(screen.getByRole("button", { name: "Create User" }));
}

describe("AddUser", () => {
  it("warns when the invite email was not sent", async () => {
    api.post.mockResolvedValue({ data: { email_sent: false } });

    await submitAddUser();

    expect(toast.warning).toHaveBeenCalled();
    expect(toast.warning.mock.calls[0][0]).toMatch(/invite email could not be sent/i);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows field errors from the server", async () => {
    api.post.mockRejectedValue(failure(400, { password: ["This password is too common."] }));

    await submitAddUser();

    expect(toast.error).toHaveBeenCalledWith("This password is too common.");
  });
});

describe("EditUser", () => {
  it("shows the server's field error when the update is rejected", async () => {
    api.get.mockResolvedValue({
      data: { full_name: "Me", email: "me@acme.com", role: "admin", is_active: true },
    });
    api.patch.mockRejectedValue(
      failure(400, { is_active: ["You cannot deactivate your own account"] })
    );
    const user = userEvent.setup();
    renderAt(<EditUser />, "/edit/:id", "/edit/1");

    await user.click(await screen.findByRole("button", { name: /save|update/i }));

    expect(toast.error).toHaveBeenCalledWith("You cannot deactivate your own account");
  });
});

describe("UserManagement", () => {
  const page = {
    data: {
      count: 25,
      results: [{ id: "1", full_name: "Zed", email: "zed@acme.com", role: "officer", status: "active" }],
    },
  };
  const lastParams = () => api.get.mock.calls.at(-1)[1].params;

  const renderList = async () => {
    api.get.mockResolvedValue(page);
    const user = userEvent.setup();
    renderAt(<UserManagement />);
    await screen.findByText("zed@acme.com");
    return user;
  };

  it("requests the selected page", async () => {
    const user = await renderList();

    await user.click(screen.getByRole("button", { name: "2" }));

    await waitFor(() => expect(lastParams()).toMatchObject({ page: 2 }));
  });

  it.each([
    ["Filter by role", "viewer", { role: "viewer" }],
    ["Filter by status", "inactive", { status: "inactive" }],
  ])("refetches when '%s' changes", async (label, value, expected) => {
    const user = await renderList();

    await user.selectOptions(screen.getByLabelText(label), value);

    await waitFor(() => expect(lastParams()).toMatchObject(expected));
  });

  it("returns to page 1 when a filter changes", async () => {
    const user = await renderList();
    await user.click(screen.getByRole("button", { name: "2" }));
    await screen.findByText("zed@acme.com");

    await user.selectOptions(screen.getByLabelText("Filter by role"), "viewer");

    await waitFor(() => expect(lastParams()).toMatchObject({ role: "viewer", page: 1 }));
  });
});
