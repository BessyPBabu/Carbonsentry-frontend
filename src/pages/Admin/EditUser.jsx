import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import api from "../../services/api";
import { getApiErrorMessage } from "../../utils/apiErrors";

export default function EditUser() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useAuth();
  const isOwnAccount = user?.id === id;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);


  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    role: "officer",
    intended_role: "",
    is_active: true,  
  });
  const isPending = formData.role === "user";
  const isAdminAccount = formData.role === "admin";

  useEffect(() => {
    fetchUser();
  }, [id]);

  const fetchUser = async () => {
    try {
      const res = await api.get(`/accounts/users/${id}/`);
      
      setFormData({
        full_name: res.data.full_name,
        email: res.data.email,
        role: res.data.role,
        intended_role: res.data.intended_role || "",
        is_active: res.data.is_active,  
      });
    } catch {
      toast.error("Failed to load user");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };
  
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const payload = { full_name: formData.full_name };
      if (isPending) {
        // the server stores this as intended_role; the account stays "user"
        if (formData.intended_role) payload.role = formData.intended_role;
      } else if (!isAdminAccount) {
        payload.role = formData.role;
      }
      if (!isOwnAccount) payload.is_active = formData.is_active;

      await api.patch(`/accounts/users/${id}/`, payload);
      toast.success("User updated successfully");
      navigate("/admin/user-management");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update user"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8">Loading...</div>;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
        <p className="text-gray-600 mt-1">Edit system user</p>
      </div>

      <div className="max-w-2xl bg-white rounded-xl shadow-sm p-8">
        <h2 className="text-2xl font-bold mb-6">Edit User</h2>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Full Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              name="full_name"
              value={formData.full_name}
              onChange={handleChange}
              className="w-full px-4 py-2 border border-gray-300 rounded-md text-gray-700"
            />
          </div>

          {/* Email  */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Email Address
            </label>
            <input
              value={formData.email}
              disabled
              className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-100 text-gray-600"
            />
            <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
          </div>

          {/* Role */}
          <div>
            <label htmlFor="role" className="block text-sm font-medium text-gray-700 mb-2">
              Role <span className="text-red-500">*</span>
            </label>
            {isAdminAccount ? (
              <input
                id="role"
                value="Admin"
                readOnly
                className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-100 text-gray-600"
              />
            ) : (
              <select
                id="role"
                name={isPending ? "intended_role" : "role"}
                value={isPending ? formData.intended_role : formData.role}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
              >
                {isPending && !formData.intended_role && (
                  <option value="">Select a role</option>
                )}
                <option value="officer">Compliance Officer</option>
                <option value="viewer">Viewer</option>
              </select>
            )}
            {isPending && (
              <p className="text-xs text-gray-500 mt-1">
                Pending: this role applies once the user sets their own password
              </p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Status <span className="text-red-500">*</span>
            </label>
            <select
              name="is_active"
              value={formData.is_active}  
              disabled={isOwnAccount}
              onChange={(e) => setFormData(prev => ({ 
                ...prev, 
                is_active: e.target.value === 'true'  
              }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-md bg-gray-50"
            >
              <option value={true}>Active</option>
              <option value={false}>Inactive</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              {isOwnAccount
                ? "You cannot change the status of your own account"
                : "Inactive users cannot log in to the system"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4">
            <button
              type="button"
              onClick={() => navigate("/admin/user-management")}
              className="border border-gray-300 rounded-md py-2 hover:bg-gray-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className="bg-[#1a8f70] hover:bg-[#12654e] text-white rounded-md py-2 disabled:opacity-60 transition-colors font-medium"
            >
              {saving ? "Updating..." : "Update User"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
