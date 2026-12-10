import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../../services/api";
import Pagination from "../../components/Common/Pagination";
import { getApiErrorMessage } from "../../utils/apiErrors";

const PAGE_SIZE = 10;

export default function UserManagement() {
  const navigate = useNavigate();
  const [users,        setUsers]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [searchTerm,   setSearchTerm]   = useState("");
  const [roleFilter,   setRoleFilter]   = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy,       setSortBy]       = useState("name");
  // submitted search + page; a new object on every Search click forces a refetch
  const [query,        setQuery]        = useState({ search: "", page: 1 });
  const [totalCount,   setTotalCount]   = useState(0);
  const [resendingId,  setResendingId]  = useState(null);
  const latestRequest = useRef(0);

  const goToPage = (page) => setQuery((q) => ({ ...q, page }));
  const runSearch = () => setQuery({ search: searchTerm.trim(), page: 1 });
  const changeFilter = (setter) => (e) => {
    setter(e.target.value);
    goToPage(1);
  };

  // FIX: useCallback so fetchUsers identity is stable across renders
  // and useEffect can safely depend on it without infinite loops
  const fetchUsers = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const params = { page: query.page };
      if (query.search)            params.search   = query.search;
      if (roleFilter   !== "all")  params.role     = roleFilter;
      if (statusFilter !== "all")  params.status   = statusFilter;
      if (sortBy === "name")       params.ordering = "full_name";
      if (sortBy === "email")      params.ordering = "email";
      if (sortBy === "role")       params.ordering = "role";

      const res = await api.get("/accounts/users/", { params });
      if (requestId !== latestRequest.current) return;
      setUsers(res.data.results || res.data);
      setTotalCount(res.data.count || 0);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      // the page no longer exists (e.g. its last user was deleted)
      if (err.response?.status === 404 && query.page > 1) {
        goToPage(query.page - 1);
        return;
      }
      toast.error(getApiErrorMessage(err, "Failed to load users"));
      setUsers([]);
      setTotalCount(0);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [query, roleFilter, statusFilter, sortBy]);

  // refetches on page, filter, sort and submitted-search changes
  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleDelete = async (userId, userName) => {
    if (!window.confirm(`Delete user "${userName}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/accounts/users/${userId}/`);
      toast.success("User deleted");
      fetchUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to delete user"));
    }
  };

  const handleResetPassword = async (userId) => {
    try {
      const res = await api.post(`/accounts/users/${userId}/reset-password/`);
      // 200 with "failed": the request was accepted but no email went out
      if (res.data?.email_status === "failed") toast.error(res.data.message);
      else toast.success("The password reset email is being sent");
      fetchUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to reset password"));
    }
  };

  const handleResendInvite = async (userId) => {
    setResendingId(userId);
    try {
      const res = await api.post(`/accounts/users/${userId}/resend-invite/`);
      // 200 with "failed": the request was accepted but no email went out
      if (res.data?.email_status === "failed") toast.error(res.data.message);
      else toast.success("The invite email is being sent");
      fetchUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to resend invite"));
    } finally {
      setResendingId(null);
    }
  };

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold mb-6 text-gray-900 dark:text-white">
        User Management
      </h1>

      {/* ── Controls ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3 mb-6">
        <button
          onClick={() => navigate("/admin/user-management/add")}
          className="bg-[#1a8f70] hover:bg-[#12654e] text-white px-4 py-2 rounded-md transition-colors font-medium"
        >
          + Add User
        </button>

        <input
          placeholder="Search by name or email"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && runSearch()}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md flex-1 min-w-50 max-w-md
            bg-white dark:bg-gray-800 text-gray-900 dark:text-white
            placeholder:text-gray-400 dark:placeholder:text-gray-500"
        />

        <select
          value={roleFilter}
          aria-label="Filter by role"
          onChange={changeFilter(setRoleFilter)}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md
            bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
        >
          <option value="all">All Roles</option>
          <option value="officer">Officer</option>
          <option value="viewer">Viewer</option>
        </select>

        <select
          value={statusFilter}
          aria-label="Filter by status"
          onChange={changeFilter(setStatusFilter)}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md
            bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        <select
          value={sortBy}
          aria-label="Sort by"
          onChange={changeFilter(setSortBy)}
          className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md
            bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
        >
          <option value="name">Sort by Name</option>
          <option value="email">Sort by Email</option>
          <option value="role">Sort by Role</option>
        </select>

        <button
          onClick={runSearch}
          className="bg-[#1a8f70] hover:bg-[#12654e] text-white px-6 py-2 rounded-md transition-colors font-medium"
        >
          Search
        </button>
      </div>

      {/* ── Table ────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="py-10 text-center text-gray-600 dark:text-gray-400">
          Loading users…
        </div>
      ) : users.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-8 text-center">
          <p className="text-gray-600 dark:text-gray-400">No users found</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-700 border-b dark:border-gray-600">
              <tr>
                {["Name", "Email", "Role", "Status", "Actions"].map((h) => (
                  <th
                    key={h}
                    className="px-6 py-4 text-left text-sm font-semibold text-gray-700 dark:text-gray-300"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                >
                  <td className="px-6 py-4 text-gray-900 dark:text-white font-medium">
                    {u.full_name}
                  </td>
                  <td className="px-6 py-4 text-gray-600 dark:text-gray-400">{u.email}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 capitalize">
                      {u.role === "user" ? u.intended_role || u.role : u.role}
                    </span>
                    {u.role === "user" && (
                      <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-300">
                        pending
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        u.status === "active"
                          ? "bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300"
                          : "bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300"
                      }`}
                    >
                      {u.status}
                    </span>
                    {u.email_status === "failed" && (
                      <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300">
                        Email failed
                      </span>
                    )}
                    {u.email_status === "queued" && (
                      <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-300">
                        Sending
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => navigate(`/admin/user-management/edit/${u.id}`)}
                        className="text-[#1a8f70] hover:text-[#12654e] font-medium hover:underline text-sm"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleResetPassword(u.id)}
                        className="text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium"
                      >
                        Reset&nbsp;PW
                      </button>
                      {u.role === "user" && u.status === "active" && (
                        <button
                          onClick={() => handleResendInvite(u.id)}
                          disabled={resendingId === u.id}
                          className="text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium whitespace-nowrap disabled:opacity-60"
                        >
                          Resend invite
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(u.id, u.full_name)}
                        className="text-red-500 dark:text-red-400 hover:underline text-sm font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && (
        <Pagination
          currentPage={query.page}
          totalPages={Math.ceil(totalCount / PAGE_SIZE)}
          onPageChange={goToPage}
        />
      )}
    </div>
  );
}