import { num } from './reportFormatters';

export const highRiskReason = (profile, expiredVendorIds = new Set()) => {
    if (!profile || typeof profile !== 'object') return '';

    const reasons = [];
    if (profile.exceeds_threshold) reasons.push('Exceeds emission threshold');
    if (num(profile.flagged_documents, 0) > 0) reasons.push('Flagged documents');
    if (profile.vendor_id && expiredVendorIds.has(profile.vendor_id)) reasons.push('Expired documents');

    const score = num(profile.risk_score, null);
    if (reasons.length === 0 && score !== null && score >= 60) reasons.push('High risk score');

    return reasons.join(', ');
};
