// Backend status values mapped to what users see. "generated" is shown as "Draft".
export const REPORT_STATUSES = {
    draft:     { label: 'Not generated', color: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' },
    generated: { label: 'Draft',         color: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200' },
    submitted: { label: 'Submitted',     color: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200' },
    returned:  { label: 'Returned',      color: 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-200' },
    approved:  { label: 'Approved',      color: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200' },
};

export const getReportStatus = (status) =>
    REPORT_STATUSES[status] || { label: status, color: REPORT_STATUSES.draft.color };

export const canSubmitReport = (role, status) =>
    role === 'officer' && (status === 'generated' || status === 'returned');
