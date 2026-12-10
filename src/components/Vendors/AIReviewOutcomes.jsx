import React, { useEffect, useState } from "react";
import { validationService } from "../../services/validationService";
import { formatDate } from "../../utils/formatters";
import ValidationStatusBadge from "../Validation/ValidationStatusBadge";
import ConfidenceBadge from "../Validation/ConfidenceBadge";

export default function AIReviewOutcomes({ vendorId }) {
  const [state, setState] = useState({ loading: true, error: false, items: [] });

  useEffect(() => {
    let ignore = false;
    validationService
      .getAllValidationsByVendor(vendorId)
      .then((items) => { if (!ignore) setState({ loading: false, error: false, items }); })
      .catch(() => { if (!ignore) setState({ loading: false, error: true, items: [] }); });
    return () => { ignore = true; };
  }, [vendorId]);

  const { loading, error, items } = state;

  return (
    <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
      <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">AI Review Outcomes</h2>
      {loading ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">Loading AI results…</p>
      ) : error ? (
        <p className="text-sm text-red-600 dark:text-red-400">Could not load AI review outcomes</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">No AI reviews yet</p>
      ) : (
        <ul className="divide-y dark:divide-gray-700">
          {items.map((item) => (
            <li key={item.id} className="py-3 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">{item.document_name}</span>
              <ValidationStatusBadge status={item.status} />
              {item.overall_confidence !== null && item.overall_confidence !== undefined && (
                <span className="text-gray-600 dark:text-gray-400">
                  Confidence <ConfidenceBadge confidence={item.overall_confidence} />
                </span>
              )}
              {item.requires_manual_review && (
                <span className="text-yellow-600 dark:text-yellow-400">Manual review required</span>
              )}
              {item.completed_at && (
                <span className="text-gray-500 dark:text-gray-400">{formatDate(item.completed_at)}</span>
              )}
              {item.flagged_reason && (
                <p className="w-full text-gray-600 dark:text-gray-400">{item.flagged_reason}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
