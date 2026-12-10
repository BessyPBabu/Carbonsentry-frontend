import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import api from "../../services/api";
import { getApiErrorMessage } from "../../utils/apiErrors";

const inputClass = "w-full border dark:border-gray-600 rounded-lg px-4 py-2 " +
  "bg-white dark:bg-gray-700 text-gray-900 dark:text-white";
const labelClass = "block text-sm text-gray-600 dark:text-gray-400 mb-1";

const FIELDS = [
  ["name", "Vendor Name", "text"],
  ["country", "Country", "text"],
  ["contact_email", "Contact Email", "email"],
];

export default function EditVendorForm({ vendor, onSaved, onCancel }) {
  const [form, setForm] = useState({
    name: vendor.name || "",
    country: vendor.country || "",
    contact_email: vendor.contact_email || "",
    industry: vendor.industry_id || "",
  });
  const [industries, setIndustries] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let ignore = false;
    api.get("/vendors/config/industries/")
      .then(({ data }) => {
        if (!ignore) setIndustries(Array.isArray(data) ? data : data.results || []);
      })
      .catch(() => { if (!ignore) toast.error("Failed to load industries"); });
    return () => { ignore = true; };
  }, []);

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      await api.patch(`/vendors/${vendor.id}/`, form);
      toast.success("Vendor updated");
      onSaved();
    } catch (err) {
      const data = err.response?.data;
      if (data && typeof data === "object") setErrors(data);
      toast.error(getApiErrorMessage(err, "Failed to update vendor"));
      setSaving(false);
    }
  };

  const fieldError = (name) => errors[name] && (
    <p role="alert" className="text-sm text-red-600 dark:text-red-400 mt-1">
      {[errors[name]].flat().join(" ")}
    </p>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {FIELDS.map(([name, label, type]) => (
        <div key={name}>
          <label htmlFor={`vendor-${name}`} className={labelClass}>{label}</label>
          <input id={`vendor-${name}`} name={name} type={type} value={form[name]}
            onChange={handleChange} disabled={saving} className={inputClass} />
          {fieldError(name)}
        </div>
      ))}
      <div>
        <label htmlFor="vendor-industry" className={labelClass}>Industry</label>
        <select id="vendor-industry" name="industry" value={form.industry}
          onChange={handleChange} disabled={saving} className={inputClass}>
          <option value="">Select industry</option>
          {industries.map((ind) => (
            <option key={ind.id} value={ind.id}>{ind.name}</option>
          ))}
        </select>
        {fieldError("industry")}
      </div>
      <div className="flex gap-3">
        <button type="submit" disabled={saving}
          className="bg-[#1a8f70] hover:bg-[#12654e] text-white px-4 py-2 rounded-lg disabled:opacity-50">
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving}
          className="border dark:border-gray-600 px-4 py-2 rounded-lg text-gray-700 dark:text-gray-300">
          Cancel
        </button>
      </div>
    </form>
  );
}
