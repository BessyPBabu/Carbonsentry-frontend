import React, { useId, useState } from "react";
import api from "../../services/api";
import { getApiErrorMessage } from "../../utils/apiErrors";

// Pass `email` to show only the button; omit it to ask for the address.
export default function ResendVerification({ email }) {
  const inputId = useId();
  const [typedEmail, setTypedEmail] = useState("");
  const [sending, setSending]       = useState(false);
  const [message, setMessage]       = useState("");
  const [error, setError]           = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");

    const target = (email || typedEmail).trim().toLowerCase();
    if (!target) {
      setError("Enter your email address");
      return;
    }

    setSending(true);
    try {
      const res = await api.post("accounts/organizations/resend-verification/", { email: target });
      setMessage(res.data?.message || "If your account needs verification, a new email has been sent.");
    } catch (err) {
      setError(
        err.response?.status === 429
          ? "Too many requests. Please wait a while and try again."
          : getApiErrorMessage(err, "Could not resend the verification email. Please try again.")
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      {!email && (
        <div className="text-left">
          <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-2">
            Email address
          </label>
          <input
            id={inputId}
            type="email"
            value={typedEmail}
            disabled={sending}
            onChange={(e) => setTypedEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full px-4 py-3 border border-gray-300 rounded-lg text-gray-700 placeholder:text-gray-400 focus:ring-2 focus:ring-[#1a8f70] outline-none"
          />
        </div>
      )}
      <button
        type="submit"
        disabled={sending}
        className="w-full border border-[#1a8f70] text-[#1a8f70] py-3 rounded-lg hover:bg-green-50 font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {sending ? "Sending…" : "Resend verification email"}
      </button>
      {message && <p role="status" className="text-sm text-green-700 text-center">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-700 text-center">{error}</p>}
    </form>
  );
}
