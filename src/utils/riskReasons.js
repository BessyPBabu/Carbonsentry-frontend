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

// Sentences explaining a vendor's risk level from its risk profile.
export const riskExplanation = (profile, expiredCount = 0) => {
    if (!profile || !profile.risk_level || profile.risk_level === 'unknown') {
        return ['Risk has not been assessed yet. It is calculated once documents are validated.'];
    }

    const lines = [];
    const score = num(profile.risk_score, null);
    if (score !== null) lines.push(`Risk score is ${(score / 20).toFixed(1)} out of 5.`);

    if (profile.exceeds_threshold) {
        lines.push('Reported emissions are above the industry threshold.');
    } else if (num(profile.total_co2_emissions, null) !== null) {
        lines.push('Reported emissions are within the industry threshold.');
    }

    const total = num(profile.total_documents, null);
    if (total !== null) {
        lines.push(`${num(profile.validated_documents, 0)} of ${total} documents validated.`);
    }

    const flagged = num(profile.flagged_documents, 0);
    if (flagged > 0) lines.push(`Documents flagged by AI review: ${flagged}.`);
    if (expiredCount > 0) lines.push(`Expired documents: ${expiredCount}.`);

    const confidence = num(profile.avg_document_confidence, null);
    if (confidence !== null) lines.push(`Average AI confidence is ${confidence.toFixed(0)}%.`);

    return lines;
};
