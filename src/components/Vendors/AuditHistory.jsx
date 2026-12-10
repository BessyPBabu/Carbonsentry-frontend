import React, { useEffect, useState } from "react";
import auditLogService from "../../services/auditLogService";
import { formatDate } from "../../utils/formatters";

const formatDetails = (details) => {
  if (!details) return "";
  if (typeof details !== "object") return String(details);
  return Object.entries(details)
    .map(([key, value]) =>
      `${key.replace(/_/g, " ")}: ${typeof value === "object" ? JSON.stringify(value) : value}`)
    .join(", ");
};

// Admin and officer only: the caller must not render this for viewers.
export default function AuditHistory({ vendorId }) {
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true, error: false, logs: [], count: 0, next: null });

  useEffect(() => {
    let ignore = false;
    auditLogService
      .getLogs({ vendor: vendorId, page })
      .then((data) => {
        if (ignore) return;
        setState({
          loading: false, error: false,
          logs: data.results || [], count: data.count || 0, next: data.next,
        });
      })
      .catch(() => {
        if (!ignore) setState({ loading: false, error: true, logs: [], count: 0, next: null });
      });
    return () => { ignore = true; };
  }, [vendorId, page]);

  const { loading, error, logs, count, next } = state;

  const goToPage = (target) => {
    setState((prev) => ({ ...prev, loading: true, error: false }));
    setPage(target);
  };
  const buttonClass = "px-3 py-1 border dark:border-gray-600 rounded text-gray-700 dark:text-gray-300 " +
    "disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
      <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">Audit History</h2>
      {loading ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading audit history…</p>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">Could not load audit history</p>
      ) : logs.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">No audit entries yet</p>
      ) : (
        <ul className="divide-y dark:divide-gray-700">
          {logs.map((log, index) => (
            <li key={log.id || index} className="py-3 text-sm">
              <p className="font-medium text-gray-900 dark:text-white">
                {(log.action || "").replace(/_/g, " ")}
              </p>
              <p className="text-gray-500 dark:text-gray-400">
                {log.actor_name} • {formatDate(log.created_at)}
              </p>
              <p className="text-gray-600 dark:text-gray-400 break-words">{formatDetails(log.details)}</p>
            </li>
          ))}
        </ul>
      )}
      {(page > 1 || next) && (
        <div className="flex justify-between items-center mt-4 text-sm">
          <span className="text-gray-600 dark:text-gray-400">Page {page} ({count} entries)</span>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} disabled={loading || page === 1}
              onClick={() => goToPage(page - 1)}>
              Previous
            </button>
            <button type="button" className={buttonClass} disabled={loading || !next}
              onClick={() => goToPage(page + 1)}>
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
