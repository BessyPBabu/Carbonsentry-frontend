import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import reportService from '../../services/reportService';
import { useAuth } from '../../context/AuthContext';
import {
    text, num, fmtNum, pctLabel, scoreLabel, list, resolveRecommendations,
} from '../../utils/reportFormatters';
import { getApiErrorMessage } from '../../utils/apiErrors';
import { getReportStatus, canSubmitReport } from '../../utils/reportStatus';

const formatDate = (iso) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
};

export default function ReportPreview() {
    const { reportId } = useParams();
    const navigate     = useNavigate();
    const { role }     = useAuth();

    const [report,          setReport]          = useState(null);
    const [loading,         setLoading]         = useState(true);
    const [error,           setError]           = useState('');
    const [reviewAction,    setReviewAction]    = useState(null); // 'approve' | 'return'
    const [approvalNotes,   setApprovalNotes]   = useState('');
    const [saving,          setSaving]          = useState(false);
    const [downloading,     setDownloading]     = useState(false);

    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true);
                const data = await reportService.getReportById(reportId);
                setReport(data);
            } catch (err) {
                console.error('ReportPreview.load:', err);
                setError('Failed to load report. It may have been deleted or you may not have access.');
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [reportId]);

    const closeReviewPanel = () => {
        setReviewAction(null);
        setApprovalNotes('');
    };

    const changeStatus = async (request, successMessage, failureMessage) => {
        try {
            setSaving(true);
            const updated = await request();
            setReport(updated);
            closeReviewPanel();
            toast.success(successMessage);
        } catch (err) {
            toast.error(getApiErrorMessage(err, failureMessage));
        } finally {
            setSaving(false);
        }
    };

    const handleSubmit = () => changeStatus(
        () => reportService.submitReport(reportId),
        'Report submitted for approval',
        'Failed to submit report',
    );

    const handleConfirmReview = () => {
        if (reviewAction === 'approve') {
            return changeStatus(
                () => reportService.approveReport(reportId, approvalNotes),
                'Report approved successfully',
                'Failed to approve report',
            );
        }
        return changeStatus(
            () => reportService.returnReport(reportId, approvalNotes.trim()),
            'Report returned to the officer',
            'Failed to return report',
        );
    };

    const handleDownloadPdf = async () => {
        setDownloading(true);
        try {
            const filename = `${report.title.replace(/\s+/g, '_')}.pdf`;
            await reportService.downloadPdf(report.id, filename);
        } catch (err) {
            toast.error('Failed to download PDF');
        } finally {
            setDownloading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-96 text-gray-400 text-sm">
                Loading report...
            </div>
        );
    }

    if (error || !report) {
        return (
            <div className="flex flex-col items-center justify-center h-96 gap-3">
                <p className="text-red-500 text-sm">{error || 'Report not found'}</p>
                <button onClick={() => navigate(-1)} className="text-sm text-emerald-600 underline">
                    Go back
                </button>
            </div>
        );
    }

    const canReview = role === 'admin' && report.status === 'submitted';
    const returning = reviewAction === 'return';
    const status = getReportStatus(report.status);

    return (
        <div className="max-w-6xl mx-auto px-6 py-8">
            <button
                onClick={() => navigate(-1)}
                className="text-sm text-gray-500 hover:text-gray-700 mb-4 flex items-center gap-1"
            >
                ← Back to Reports
            </button>

            {/* Title row */}
            <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">{report.title}</h1>
                    <div className="flex items-center gap-3 mt-2 text-sm text-gray-500 flex-wrap">
                        <span>Generated by {report.generated_by_name || '—'}</span>
                        <span>•</span>
                        <span>{formatDate(report.generated_at)}</span>
                    </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-sm font-medium shrink-0 ${status.color}`}>
                    {status.label}
                </span>
            </div>

            {/* Actions */}
            <div className="flex gap-3 mb-6 flex-wrap">
                {report.status !== 'draft' && (
                    <button
                        onClick={handleDownloadPdf}
                        disabled={downloading}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                    >
                        {downloading ? 'Downloading...' : 'Download PDF'}
                    </button>
                )}
                {canSubmitReport(role, report.status) && (
                    <button
                        onClick={handleSubmit}
                        disabled={saving}
                        className="px-4 py-2 border border-emerald-300 text-emerald-700 rounded-lg hover:bg-emerald-50 disabled:opacity-50 transition-colors dark:text-emerald-400 dark:hover:bg-emerald-950"
                    >
                        {saving ? 'Submitting...' : 'Submit'}
                    </button>
                )}
                {canReview && !reviewAction && (
                    <>
                        <button
                            onClick={() => setReviewAction('approve')}
                            className="px-4 py-2 border border-emerald-300 text-emerald-700 rounded-lg hover:bg-emerald-50 transition-colors dark:text-emerald-400 dark:hover:bg-emerald-950"
                        >
                            Approve Report
                        </button>
                        <button
                            onClick={() => setReviewAction('return')}
                            className="px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition-colors dark:text-red-400 dark:hover:bg-red-950"
                        >
                            Return Report
                        </button>
                    </>
                )}
            </div>

            {/* Review panel */}
            {reviewAction && canReview && (
                <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <h3 className="text-sm font-semibold text-gray-800 mb-2">
                        {returning ? 'Return to Officer' : 'Confirm Approval'}
                    </h3>
                    <label htmlFor="review-notes" className="block text-sm text-gray-700 mb-1">
                        {returning ? 'Comment' : 'Notes'}{' '}
                        <span className="text-gray-400">({returning ? 'required' : 'optional'})</span>
                    </label>
                    <textarea
                        id="review-notes"
                        value={approvalNotes}
                        onChange={(e) => setApprovalNotes(e.target.value)}
                        placeholder={returning ? 'Explain what needs to change...' : 'Add any notes about this approval...'}
                        required={returning}
                        rows={3}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="flex gap-2 mt-3">
                        <button
                            onClick={handleConfirmReview}
                            disabled={saving || (returning && !approvalNotes.trim())}
                            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                        >
                            {saving ? 'Saving...' : returning ? 'Confirm Return' : 'Confirm Approval'}
                        </button>
                        <button
                            onClick={closeReviewPanel}
                            className="px-4 py-2 text-gray-600 hover:text-gray-900"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Returned banner */}
            {report.status === 'returned' && report.approval_notes && (
                <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg dark:bg-red-950 dark:border-red-800">
                    <p className="text-sm text-red-700 font-medium dark:text-red-300">Returned with comment</p>
                    <p className="text-sm text-gray-600 mt-1 dark:text-gray-300">{report.approval_notes}</p>
                </div>
            )}

            {/* Approved banner */}
            {report.status === 'approved' && report.approved_by_name && (
                <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-sm text-green-700 font-medium">
                        ✓ Approved by {report.approved_by_name} on {formatDate(report.approved_at)}
                    </p>
                    {report.approval_notes && (
                        <p className="text-sm text-gray-600 mt-1">Notes: {report.approval_notes}</p>
                    )}
                </div>
            )}

            {/* Report body */}
            <div className="bg-white border rounded-xl p-6">
                {report.report_type === 'vendor_risk'              && <VendorRiskContent data={report.data} />}
                {report.report_type === 'compliance_summary'       && <ComplianceSummaryContent data={report.data} />}
                {report.report_type === 'emissions_overview'       && <EmissionsOverviewContent data={report.data} />}
                {report.report_type === 'document_audit'           && <DocumentAuditContent data={report.data} />}
                {report.report_type === 'vendor_compliance_report' && <VendorComplianceContent data={report.data} />}
            </div>
        </div>
    );
}


/* ── VendorComplianceContent ─────────────────────────────────────────────── */

function rangeLabel(prefix, low, high) {
    const l = num(low, null);
    const h = num(high, null);
    if (l === null && h === null) return '—';
    return `${prefix}${fmtNum(l)} – ${prefix}${fmtNum(h)}`;
}

function ReductionRoadmapSection({ roadmap }) {
    if (!roadmap || typeof roadmap !== 'object') return null;
    const strategies = list(roadmap.strategies).filter((s) => s && typeof s === 'object');
    const hasFigures = ['current_emissions_tco2e', 'target_emissions_tco2e', 'reduction_needed_tco2e']
        .some((k) => num(roadmap[k], null) !== null);
    if (!hasFigures && strategies.length === 0) return null;

    const pct = num(roadmap.reduction_needed_pct, null);

    return (
        <Section title="CO₂ Reduction Roadmap">
            {hasFigures && (
                <StatGrid items={[
                    { label: 'Current Emissions', value: `${fmtNum(roadmap.current_emissions_tco2e)} tCO₂e` },
                    { label: 'Target Emissions',  value: `${fmtNum(roadmap.target_emissions_tco2e)} tCO₂e` },
                    {
                        label: 'Reduction Needed',
                        value: `${fmtNum(roadmap.reduction_needed_tco2e)} tCO₂e${pct !== null ? ` (${pct}%)` : ''}`,
                    },
                ]} />
            )}
            {strategies.length > 0 && (
                <div className="mt-4">
                    <DataTable
                        headers={['Strategy', 'Typical Reduction', 'Timeframe', 'Cost']}
                        rows={strategies.map((st, i) => [
                            <div key={`strategy-${i}`}>
                                <p>{text(st.strategy)}</p>
                                {text(st.description, null) && (
                                    <p className="text-xs text-gray-500 mt-0.5">{st.description}</p>
                                )}
                            </div>,
                            num(st.typical_reduction_pct, null) !== null ? `${num(st.typical_reduction_pct)}%` : '—',
                            text(st.timeframe),
                            text(st.cost_level),
                        ])}
                    />
                </div>
            )}
            {text(roadmap.note, null) && (
                <p className="text-xs text-gray-500 mt-3">{roadmap.note}</p>
            )}
        </Section>
    );
}

function CarbonCreditSection({ guidance }) {
    if (!guidance || typeof guidance !== 'object') return null;
    const creditTypes = list(guidance.credit_types).filter((c) => c && typeof c === 'object');
    const steps = list(guidance.steps).filter((s) => text(s, null) !== null);
    const hasFigures = [
        'credits_needed_tco2e', 'estimated_cost_usd_low', 'estimated_cost_usd_high',
        'estimated_cost_inr_low', 'estimated_cost_inr_high',
    ].some((k) => num(guidance[k], null) !== null);
    if (!hasFigures && creditTypes.length === 0 && steps.length === 0) return null;

    return (
        <Section title="Carbon Credit Guidance">
            {hasFigures && (
                <StatGrid items={[
                    { label: 'Credits Needed',       value: `${fmtNum(guidance.credits_needed_tco2e)} tCO₂e` },
                    { label: 'Estimated Cost (USD)', value: rangeLabel('$', guidance.estimated_cost_usd_low, guidance.estimated_cost_usd_high) },
                    { label: 'Estimated Cost (INR)', value: rangeLabel('₹', guidance.estimated_cost_inr_low, guidance.estimated_cost_inr_high) },
                ]} />
            )}
            {creditTypes.length > 0 && (
                <div className="mt-4">
                    <DataTable
                        headers={['Credit Type', 'Price Range', 'Best For', 'How to Buy']}
                        rows={creditTypes.map((c, i) => [
                            <div key={`credit-${i}`}>
                                <p>{text(c.type)}</p>
                                {text(c.standard, null) && (
                                    <p className="text-xs text-gray-500 mt-0.5">{c.standard}</p>
                                )}
                            </div>,
                            text(c.price_range),
                            text(c.best_for),
                            text(c.how_to_buy),
                        ])}
                    />
                </div>
            )}
            {steps.length > 0 && (
                <ol className="mt-4 space-y-1 list-decimal pl-5 text-sm text-gray-700">
                    {steps.map((st, i) => <li key={i}>{st.replace(/^Step\s*\d+:\s*/i, '')}</li>)}
                </ol>
            )}
            {text(guidance.important_note, null) && (
                <p className="text-xs text-gray-500 mt-3">{guidance.important_note}</p>
            )}
        </Section>
    );
}


function VendorComplianceContent({ data }) {
    const vendor    = data.vendor || {};
    const ev        = data.emission_verification || {};
    const em        = data.scope_emissions || {};
    const regs      = list(data.regulatory_applicability);
    const exposure  = list(data.regulatory_risk_exposure);
    const gaps      = list(data.compliance_gap_analysis);
    const recs      = resolveRecommendations(data);
    const checklist = list(data.action_checklist);
    const retention = data.vendor_retention || {};
    const docs      = list(ev.document_details);
    const thresholds = em.industry_thresholds && typeof em.industry_thresholds === 'object'
        ? em.industry_thresholds : {};
    const hasThresholds = ['low', 'medium', 'high', 'critical'].some((k) => thresholds[k] != null);
    const hasRetention = ['recommendation', 'reason', 'confidence_level', 'review_date']
        .some((k) => text(retention[k], null) !== null);

    const RA_MET    = ev.reasonable_assurance_met;
    const threshold = num(ev.assurance_threshold, 75);
    const avgConf   = num(ev.average_ai_confidence);

    return (
        <div className="space-y-8">
            {/* Vendor header */}
            <Section title="Vendor Overview">
                <StatGrid items={[
                    { label: 'Vendor',            value: text(vendor.name) },
                    { label: 'Industry',          value: text(vendor.industry) },
                    { label: 'Country',           value: text(vendor.country) },
                    { label: 'Compliance Status', value: text(vendor.compliance_status).replace(/_/g, ' ') },
                    { label: 'Risk Level',        value: text(vendor.risk_level) },
                ]} />
            </Section>

            {/* Regulatory applicability */}
            {regs.length > 0 && (
                <Section title="Regulatory Applicability">
                    <div className="space-y-3">
                        {regs.map((r, i) => (
                            <div key={i} className="border rounded-lg p-4 bg-gray-50">
                                <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
                                    <span className="font-semibold text-gray-900 text-sm">{text(r.regulation)}</span>
                                    <div className="flex items-center gap-2">
                                        {r.applies != null && (
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                                r.applies ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
                                            }`}>
                                                {r.applies ? 'Applies' : 'Does not apply'}
                                            </span>
                                        )}
                                        <span className="text-xs text-gray-500">{text(r.deadline)}</span>
                                    </div>
                                </div>
                                <p className="text-sm text-gray-700">{text(r.requirement)}</p>
                                {text(r.assurance_bar, null) && (
                                    <p className="text-xs text-gray-500 mt-1">Assurance bar: {r.assurance_bar}</p>
                                )}
                                {text(r.consequence, null) && (
                                    <p className="text-xs text-gray-500 mt-1">Consequence: {r.consequence}</p>
                                )}
                            </div>
                        ))}
                    </div>
                </Section>
            )}

            {/* Emission verification */}
            <Section title="Document Verification Status">
                <div className="mb-4">
                    <StatGrid items={[
                        { label: 'Total Documents',    value: num(ev.total_documents) },
                        { label: 'Valid',              value: num(ev.valid_documents) },
                        { label: 'Flagged',            value: num(ev.flagged_documents) },
                        { label: 'Invalid',            value: num(ev.invalid_documents) },
                        { label: 'Pending',            value: num(ev.pending_documents) },
                        { label: 'Expired',            value: num(ev.expired_documents) },
                    ]} />
                </div>
                <div className="flex items-center gap-4 mt-3 flex-wrap">
                    <div className="bg-gray-50 rounded-lg p-3 flex-1 min-w-[10rem]">
                        <p className="text-xs text-gray-500 uppercase font-medium mb-1">Avg AI Confidence</p>
                        <p className={`text-2xl font-bold ${
                            avgConf >= 75 ? 'text-green-600' :
                            avgConf >= 50 ? 'text-yellow-600' : 'text-red-600'
                        }`}>
                            {avgConf}%
                        </p>
                    </div>
                    <div className={`rounded-lg p-3 flex-1 min-w-[10rem] ${RA_MET ? 'bg-green-50' : 'bg-red-50'}`}>
                        <p className="text-xs text-gray-500 uppercase font-medium mb-1">Reasonable Assurance (≥{threshold}%)</p>
                        <p className={`text-lg font-bold ${RA_MET ? 'text-green-700' : 'text-red-700'}`}>
                            {RA_MET ? '✓ Met' : '✗ Not Met'}
                        </p>
                    </div>
                </div>

                {docs.length > 0 && (
                    <div className="mt-4">
                        <p className="text-sm font-medium text-gray-700 mb-2">Document Detail</p>
                        <DataTable
                            headers={['Document Type', 'Status', 'Confidence', 'CO₂', 'Assurance']}
                            rows={docs.map((d, i) => {
                                const meta = [
                                    text(d.issuing_authority, null),
                                    text(d.cert_number, null) && `Cert ${d.cert_number}`,
                                    text(d.expiry_date, null) && `Expires ${d.expiry_date}`,
                                ].filter(Boolean);
                                const reasons = list(d.flagged_reasons).filter((r) => text(r, null) !== null);
                                const confidence = num(d.confidence, null);
                                const co2 = num(d.co2_extracted, null);
                                return [
                                    <div key={`type-${i}`}>
                                        <p>{text(d.document_type)}</p>
                                        {meta.length > 0 && (
                                            <p className="text-xs text-gray-500 mt-0.5">{meta.join(' · ')}</p>
                                        )}
                                        {reasons.length > 0 && (
                                            <ul className="text-xs text-orange-700 mt-0.5 list-disc pl-4">
                                                {reasons.map((r, j) => <li key={j}>{r}</li>)}
                                            </ul>
                                        )}
                                    </div>,
                                    <StatusPill key={`${d.document_type}-${i}`} value={d.document_status} />,
                                    confidence !== null ? `${confidence.toFixed(1)}%` : '—',
                                    co2 !== null
                                        ? `${co2.toLocaleString("en-US")} ${text(d.co2_unit, 'unit unknown')}`
                                        : '—',
                                    d.assurance_met
                                        ? <span className="text-green-600 text-xs font-medium">Met</span>
                                        : <span className="text-red-500 text-xs font-medium">Not met</span>,
                                ];
                            })}
                        />
                    </div>
                )}
            </Section>

            {/* Scope emissions */}
            <Section title="Emission Data">
                <StatGrid items={[
                    { label: 'Total CO₂ Emissions',  value: `${fmtNum(em.total_co2_tonnes, '0')} tonnes CO₂e` },
                    { label: 'Risk Score',            value: scoreLabel(em.risk_score) },
                    { label: 'Risk Level',            value: text(em.risk_level) },
                    { label: 'Emission Band',         value: text(em.emission_band) },
                    { label: 'Exceeds Threshold',     value: em.exceeds_threshold ? 'Yes ⚠' : 'No' },
                ]} />
                {hasThresholds && (
                    <div className="mt-4">
                        <p className="text-sm font-medium text-gray-700 mb-2">Industry Thresholds (tCO₂e)</p>
                        <StatGrid items={[
                            { label: 'Low',      value: fmtNum(thresholds.low) },
                            { label: 'Medium',   value: fmtNum(thresholds.medium) },
                            { label: 'High',     value: fmtNum(thresholds.high) },
                            { label: 'Critical', value: fmtNum(thresholds.critical) },
                        ]} />
                    </div>
                )}
            </Section>

            {/* Regulatory risk exposure */}
            {exposure.length > 0 && (
                <Section title="Regulatory Risk & Financial Exposure">
                    <div className="space-y-3">
                        {exposure.map((e, i) => {
                            const fe = e.financial_exposure && typeof e.financial_exposure === 'object'
                                ? e.financial_exposure : null;
                            return (
                                <div
                                    key={i}
                                    className={`border rounded-lg p-4 ${
                                        e.status === 'compliant' ? 'bg-green-50 border-green-200' :
                                        e.status === 'non_compliant' ? 'bg-red-50 border-red-200' :
                                        'bg-yellow-50 border-yellow-200'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                                        <span className="font-semibold text-gray-900 text-sm">{text(e.regulation)}</span>
                                        <StatusPill value={e.status} />
                                    </div>
                                    {text(e.detail, null) && <p className="text-sm text-gray-700 mb-1">{e.detail}</p>}
                                    {text(e.risk_rating, null) && (
                                        <p className="text-xs text-gray-600">Risk rating: {e.risk_rating}</p>
                                    )}
                                    {fe && num(fe.eur, null) !== null && (
                                        <div className="mt-2 text-sm font-medium text-orange-700">
                                            Estimated CBAM cost: EUR {fmtNum(fe.eur)} / INR {fmtNum(fe.inr)}
                                            {text(fe.basis, null) && (
                                                <span className="block text-xs font-normal text-gray-500">{fe.basis}</span>
                                            )}
                                        </div>
                                    )}
                                    {fe && num(fe.eur, null) === null && num(fe.inr, null) !== null && (
                                        <div className="mt-1 text-sm font-medium text-red-700">
                                            Max NGT penalty: {text(fe.display, `INR ${fmtNum(fe.inr)}`)}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </Section>
            )}

            {/* Compliance gaps */}
            {gaps.length > 0 && (
                <Section title="Compliance Gap Analysis">
                    <ul className="space-y-2">
                        {gaps.map((g, i) => {
                            const isObj = g !== null && typeof g === 'object';
                            const label = isObj
                                ? [text(g.gap, null), text(g.detail, null)].filter(Boolean).join(': ') || '—'
                                : text(g);
                            return (
                                <li key={i} className="flex items-start gap-2 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
                                    <span className="shrink-0 mt-0.5">⚠</span>
                                    <span className="flex-1">{label}</span>
                                    {isObj && text(g.severity, null) && <StatusPill value={g.severity} />}
                                </li>
                            );
                        })}
                    </ul>
                </Section>
            )}

            {/* Recommendations */}
            <Section title="Recommendations">
                {recs.length > 0 ? (
                    <ul className="space-y-2">
                        {recs.map((r, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                                <span className="text-emerald-500 shrink-0 mt-0.5">•</span>
                                {r}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-gray-500">No recommendations</p>
                )}
            </Section>

            <ReductionRoadmapSection roadmap={data.reduction_roadmap} />
            <CarbonCreditSection guidance={data.carbon_credit_guidance} />

            {/* Vendor retention */}
            {hasRetention && (
                <Section title="Vendor Retention Recommendation">
                    <StatGrid items={[
                        { label: 'Decision',         value: text(retention.recommendation).replace(/_/g, ' ') },
                        { label: 'Confidence Level', value: text(retention.confidence_level) },
                        { label: 'Review Date',      value: text(retention.review_date) },
                    ]} />
                    {text(retention.reason, null) && (
                        <p className="text-sm text-gray-700 mt-3">{retention.reason}</p>
                    )}
                </Section>
            )}

            {/* Action checklist */}
            {checklist.length > 0 && (
                <Section title="Action Checklist">
                    <DataTable
                        headers={['#', 'Action', 'Owner', 'Urgency']}
                        rows={checklist.map((a, i) => [
                            text(a?.priority, String(i + 1)),
                            text(a?.action),
                            text(a?.owner),
                            <StatusPill key={`urg-${i}`} value={a?.urgency} />,
                        ])}
                    />
                </Section>
            )}
        </div>
    );
}


/* ── Existing content components (unchanged) ─────────────────────────────── */

function VendorRiskContent({ data }) {
    const rs   = data.risk_summary || {};
    const em   = data.emissions || {};
    const docs = data.documents || {};
    const recs = resolveRecommendations(data);

    return (
        <div className="space-y-8">
            <Section title="Risk Summary">
                <StatGrid items={[
                    { label: 'Overall Risk Score', value: scoreLabel(rs.overall_score) },
                    { label: 'Risk Level',         value: text(rs.risk_level).toUpperCase() },
                    { label: 'Compliance Status',  value: text(data.vendor?.compliance_status) },
                ]} />
                {rs.factors?.length > 0 && (
                    <div className="mt-4">
                        <p className="text-sm font-medium text-gray-700 mb-2">Risk Factors</p>
                        {rs.factors.map((f, i) => (
                            <p key={i} className="text-sm text-gray-600">• {f.name} — {f.impact}</p>
                        ))}
                    </div>
                )}
            </Section>

            <Section title="Emissions Data">
                <StatGrid items={[
                    { label: 'Total CO₂',        value: `${fmtNum(em.total_co2, '0')} ${text(em.unit, 'tonnes')}` },
                    { label: 'Exceeds Threshold', value: em.exceeds_threshold ? 'Yes' : 'No' },
                ]} />
            </Section>

            <Section title="Document Status">
                <StatGrid items={[
                    { label: 'Total',          value: num(docs.total) },
                    { label: 'Valid',          value: num(docs.valid) },
                    { label: 'Flagged',        value: num(docs.flagged) },
                    { label: 'Expired',        value: num(docs.expired) },
                    { label: 'Avg Confidence', value: `${num(docs.avg_confidence)}%` },
                ]} />
            </Section>

            {recs.length > 0 && (
                <Section title="Recommendations">
                    <ul className="space-y-1">
                        {recs.map((r, i) => (
                            <li key={i} className="text-sm text-gray-700 flex gap-2">
                                <span className="text-emerald-500 shrink-0">•</span>{r}
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
        </div>
    );
}

function ComplianceSummaryContent({ data }) {
    const s       = data.summary || {};
    const vendors = list(data.vendors);

    return (
        <div className="space-y-8">
            <Section title="Organisation Summary">
                <StatGrid items={[
                    { label: 'Total Vendors',        value: num(s.total_vendors) },
                    { label: 'Compliant',            value: num(s.compliant) },
                    { label: 'Non-Compliant',        value: num(s.non_compliant) },
                    { label: 'Pending',              value: num(s.pending) },
                    { label: 'Expired',              value: num(s.expired) },
                    { label: 'High / Critical Risk', value: num(s.high_risk) },
                ]} />
            </Section>
            {vendors.length > 0 && (
                <Section title="Vendor Status">
                    <DataTable
                        headers={['Vendor', 'Industry', 'Compliance', 'Risk Level']}
                        rows={vendors.slice(0, 30).map(v => [
                            v.name,
                            text(v.industry),
                            <StatusPill key={v.vendor_id}        value={v.compliance_status} />,
                            <StatusPill key={v.vendor_id + '_r'} value={v.risk_level} />,
                        ])}
                    />
                </Section>
            )}
        </div>
    );
}

function EmissionsOverviewContent({ data }) {
    const s          = data.summary || {};
    const topEmitters = list(data.vendor_emissions);
    const byIndustry  = list(data.by_industry);

    return (
        <div className="space-y-8">
            <Section title="Emissions Summary">
                <StatGrid items={[
                    { label: 'Vendors with Data', value: fmtNum(s.total_vendors_with_data) },
                    {
                        label: 'Total Emissions',
                        value: num(s.total_emissions, null) === null
                            ? '—'
                            : `${fmtNum(s.total_emissions)} ${text(s.unit, 'tonnes CO2e')}`,
                    },
                ]} />
            </Section>
            {topEmitters.length > 0 && (
                <Section title="Top Emitters">
                    <DataTable
                        headers={['Rank', 'Vendor', 'Industry', 'CO₂ (tonnes)', 'Risk']}
                        rows={topEmitters.slice(0, 15).map((v, i) => [
                            i + 1,
                            text(v.vendor_name),
                            text(v.industry),
                            fmtNum(v.total_co2),
                            <StatusPill key={v.vendor_id} value={v.risk_level} />,
                        ])}
                    />
                </Section>
            )}
            {byIndustry.length > 0 && (
                <Section title="By Industry">
                    <DataTable
                        headers={['Industry', 'Total CO₂ (tonnes)', 'Vendors']}
                        rows={byIndustry.map(row => [text(row.industry), fmtNum(row.total_co2), fmtNum(row.vendor_count)])}
                    />
                </Section>
            )}
        </div>
    );
}

function DocumentAuditContent({ data }) {
    const vs             = data.validation_summary || {};
    const qm             = data.quality_metrics || {};
    const vendorSummaries = list(data.vendor_summaries);

    return (
        <div className="space-y-8">
            <Section title="Validation Summary">
                <StatGrid items={[
                    { label: 'Total Validations',  value: fmtNum(vs.total_validations) },
                    { label: 'Completed',          value: fmtNum(vs.completed) },
                    { label: 'Auto-Approved',      value: fmtNum(vs.auto_approved) },
                    { label: 'Flagged for Review', value: fmtNum(vs.flagged_for_review) },
                    { label: 'Auto-Approval Rate', value: pctLabel(vs.auto_approval_rate) },
                    { label: 'Failed',             value: fmtNum(vs.failed) },
                ]} />
            </Section>
            <Section title="Quality Metrics">
                <StatGrid items={[
                    { label: 'Avg Overall Confidence', value: pctLabel(qm.avg_overall_confidence) },
                    { label: 'Avg Readability Score',  value: pctLabel(qm.avg_readability_score) },
                    { label: 'Avg Relevance Score',    value: pctLabel(qm.avg_relevance_score) },
                    { label: 'Avg Authenticity Score', value: pctLabel(qm.avg_authenticity_score) },
                ]} />
            </Section>
            {vendorSummaries.length > 0 && (
                <Section title="Per-Vendor Summary">
                    <DataTable
                        headers={['Vendor', 'Validations', 'Flagged', 'Avg Confidence']}
                        rows={vendorSummaries.slice(0, 25).map(v => [
                            text(v.vendor_name), fmtNum(v.total_validations), fmtNum(v.flagged), pctLabel(v.avg_confidence),
                        ])}
                    />
                </Section>
            )}
        </div>
    );
}


/* ── Shared layout helpers ───────────────────────────────────────────────── */

function Section({ title, children }) {
    return (
        <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4 pb-2 border-b border-gray-100">
                {title}
            </h2>
            {children}
        </div>
    );
}

function StatGrid({ items }) {
    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {items.map(({ label, value }) => (
                <div key={label} className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-500 uppercase font-medium mb-1">{label}</p>
                    <p className="text-lg font-semibold text-gray-900">{value}</p>
                </div>
            ))}
        </div>
    );
}

function DataTable({ headers, rows }) {
    if (!rows.length) return null;
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="bg-gray-50">
                    <tr>
                        {headers.map(h => (
                            <th key={h} className="px-4 py-2 text-left text-xs font-semibold text-gray-500 uppercase">
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {rows.map((row, i) => (
                        <tr key={i} className="hover:bg-gray-50">
                            {row.map((cell, j) => (
                                <td key={j} className="px-4 py-2.5 text-gray-700">{cell}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function StatusPill({ value }) {
    const colors = {
        compliant:     'bg-green-100 text-green-700',
        non_compliant: 'bg-red-100 text-red-700',
        pending:       'bg-yellow-100 text-yellow-700',
        expired:       'bg-gray-100 text-gray-600',
        at_risk:       'bg-orange-100 text-orange-700',
        exposure_calculated: 'bg-blue-100 text-blue-700',
        low:           'bg-green-100 text-green-700',
        medium:        'bg-yellow-100 text-yellow-700',
        high:          'bg-orange-100 text-orange-700',
        critical:      'bg-red-100 text-red-700',
        unknown:       'bg-gray-100 text-gray-500',
        valid:         'bg-green-100 text-green-700',
        invalid:       'bg-red-100 text-red-700',
        flagged:       'bg-orange-100 text-orange-700',
        uploaded:      'bg-blue-100 text-blue-700',
    };
    return (
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${colors[value] || 'bg-gray-100 text-gray-600'}`}>
            {(value || '—').replace(/_/g, ' ')}
        </span>
    );
}