import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import api from "../../services/api";
import EmissionsOverview from "../../components/Dashboard/EmissionsOverview";
import { highRiskReason } from "../../utils/riskReasons";
import { countOf } from "../../utils/apiCounts";

export default function AdminDashboard() {
    const [loading, setLoading] = useState(true);

    const [stats, setStats] = useState({
        totalVendors: 0,
        compliantVendors: 0,
        pendingDocuments: 0,
        highRiskVendors: 0,
    });

    const [riskSummary, setRiskSummary] = useState({
        complianceRate: 0,
        vendorsWithExpiredDocs: 0,
        avgRiskScore: null,
    });

    // userOverview, reportsStats and recentActivity are loaded but not shown in the
    // current layout; only their setters are kept until those panels return.
    const [, setUserOverview] = useState({
        totalUsers: 0,
        officers: 0,
        viewers: 0,
    });

    const [, setReportsStats] = useState({
        generated: 0,
        pendingApprovals: 0,
    });

    const [, setRecentActivity] = useState([]);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const countVendors = (params) =>
                api.get("/vendors/", { params: { ...params, page_size: 1 } });

            const [
                vendorsRes, compliantRes, highRes, criticalRes, expiredVendorsRes,
                pendingDocsRes, riskRes,
                reportsRes, pendingReportsRes, auditRes,
            ] = await Promise.allSettled([
                countVendors({}),
                countVendors({ compliance_status: "compliant" }),
                countVendors({ risk_level: "high" }),
                countVendors({ risk_level: "critical" }),
                countVendors({ document_status: "expired" }),
                api.get("/vendors/documents/", { params: { status: "pending", page_size: 1 } }),
                api.get("/ai-validation/risk-profiles/", { params: { page_size: 1 } }),
                api.get("/reports/"),
                api.get("/reports/", { params: { status: "submitted" } }),
                api.get("/audit_logs/"),
            ]);

            const riskData =
                riskRes.status === "fulfilled" ? riskRes.value.data : {};

            const auditLogs =
                auditRes.status === "fulfilled"
                    ? auditRes.value.data.results || auditRes.value.data || []
                    : [];

            const total = countOf(vendorsRes);
            const compliant = countOf(compliantRes);

            setStats({
                totalVendors: total,
                compliantVendors: compliant,
                pendingDocuments: countOf(pendingDocsRes),
                highRiskVendors: countOf(highRes) + countOf(criticalRes),
            });

            const average = riskData.average_risk_score;

            setRiskSummary({
                complianceRate: total > 0 ? Math.round((compliant / total) * 100) : 0,
                vendorsWithExpiredDocs: countOf(expiredVendorsRes),
                avgRiskScore:
                    average === null || average === undefined
                        ? null
                        : (Number(average) / 20).toFixed(1),
            });

            setReportsStats({
                generated: countOf(reportsRes),
                pendingApprovals: countOf(pendingReportsRes),
            });

            setRecentActivity(
                auditLogs.slice(0, 5).map((log) => {
                    const detail =
                        typeof log.details === "object" && log.details !== null
                            ? Object.values(log.details)[0] || log.entity_type
                            : log.entity_type;

                    return {
                        label: `${(log.action || "").replace(
                            /_/g,
                            " "
                        )} — ${detail}`,
                    };
                })
            );

            const [usersRes, officersRes, viewersRes] = await Promise.allSettled([
                api.get("/accounts/users/"),
                api.get("/accounts/users/", { params: { role: "officer" } }),
                api.get("/accounts/users/", { params: { role: "viewer" } }),
            ]);

            setUserOverview({
                totalUsers: countOf(usersRes),
                officers: countOf(officersRes),
                viewers: countOf(viewersRes),
            });

        } catch (err) {
            console.error("AdminDashboard.fetchDashboardData:", err);
            toast.error("Failed to load dashboard data");
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="p-8 flex justify-center items-center min-h-screen text-gray-600">
                Loading dashboard…
            </div>
        );
    }

    return (
        <div className="p-8">

            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-900">
                    Admin Dashboard
                </h1>
                <p className="text-gray-600 mt-1">
                    Organization Risk & Compliance Overview
                </p>
            </div>

            {/* Stats */}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                <StatCard title="Total Vendors" value={stats.totalVendors} />
                <StatCard
                    title="Compliant Vendors"
                    value={stats.compliantVendors}
                    color="green"
                />
                <StatCard
                    title="Pending Documents"
                    value={stats.pendingDocuments}
                    color="yellow"
                />
                <StatCard
                    title="High-Risk Vendors"
                    value={stats.highRiskVendors}
                    color="red"
                />
            </div>

            <EmissionsOverview />

            {/* Risk Summary */}

            <div className="mb-6">
                <div className="bg-white rounded-lg border p-6">
                    <h3 className="text-base font-semibold text-gray-900 mb-4">
                        Risk Summary
                    </h3>

                    <div className="space-y-4">
                        <Row
                            label="Overall Compliance Rate:"
                            value={`${riskSummary.complianceRate}%`}
                            valueClass="text-green-600 font-semibold"
                        />

                        <Row
                            label="Vendors with Expired Docs:"
                            value={riskSummary.vendorsWithExpiredDocs}
                        />

                        <Row
                            label="Avg Risk Score:"
                            value={
                                riskSummary.avgRiskScore === null
                                    ? "N/A"
                                    : `${riskSummary.avgRiskScore} / 5`
                            }
                        />
                    </div>
                </div>
            </div>

            {/* High Risk Vendors */}

            <HighRiskVendors />

        </div>
    );
}

const HIGH_RISK_PAGE_SIZE = 5;

function HighRiskVendors() {
    const [page, setPage] = useState(1);
    const [count, setCount] = useState(0);
    const [result, setResult] = useState({ page: null, rows: [], failed: false });

    useEffect(() => {
        let ignore = false;

        api.get("/ai-validation/risk-profiles/", {
            params: { risk_level: "high,critical", page, page_size: HIGH_RISK_PAGE_SIZE },
        })
            .then(({ data }) => {
                if (ignore) return;
                const rows = data.results || (Array.isArray(data) ? data : []);
                setCount(data.count ?? rows.length);
                setResult({ page, rows, failed: false });
            })
            .catch(() => {
                if (ignore) return;
                toast.error("Failed to load high-risk vendors");
                setResult({ page, rows: [], failed: true });
            });

        return () => { ignore = true; };
    }, [page]);

    const loading = result.page !== page;
    const totalPages = Math.ceil(count / HIGH_RISK_PAGE_SIZE);

    return (
        <div className="bg-white rounded-lg border p-6 mb-6">

            <h3 className="text-base font-semibold text-gray-900 mb-4">
                High-Risk Vendors
            </h3>

            {loading && result.rows.length === 0 ? (
                <p className="text-sm text-gray-400">Loading high-risk vendors…</p>
            ) : result.failed ? (
                <p role="alert" className="text-sm text-red-600">
                    Failed to load high-risk vendors
                </p>
            ) : result.rows.length === 0 ? (
                <p className="text-sm text-gray-400">
                    No high-risk vendors found
                </p>
            ) : (
                <table className="w-full text-sm">

                    <thead>
                        <tr className="text-left text-xs text-gray-500 uppercase border-b">
                            <th className="pb-3 font-medium">Vendor</th>
                            <th className="pb-3 font-medium">Risk Level</th>
                            <th className="pb-3 font-medium">
                                Primary Reason
                            </th>
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">

                        {result.rows.map((p) => (
                            <tr key={p.id} className="hover:bg-gray-50">

                                <td className="py-3 font-medium text-gray-900">
                                    {p.vendor_name}
                                </td>

                                <td className="py-3">
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                            p.risk_level === "critical"
                                                ? "bg-red-100 text-red-700"
                                                : "bg-orange-100 text-orange-700"
                                        }`}
                                    >
                                        {p.risk_level.charAt(0).toUpperCase() +
                                            p.risk_level.slice(1)}
                                    </span>
                                </td>

                                <td className="py-3 text-gray-600">
                                    {highRiskReason(p)}
                                </td>

                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            {totalPages > 1 && (
                <div className="flex justify-end items-center gap-3 mt-4 text-sm text-gray-600">
                    <button
                        type="button"
                        onClick={() => setPage(page - 1)}
                        disabled={loading || page <= 1}
                        className="border rounded-lg px-3 py-1 disabled:opacity-50"
                    >
                        Previous
                    </button>
                    <span>Page {page} of {totalPages}</span>
                    <button
                        type="button"
                        onClick={() => setPage(page + 1)}
                        disabled={loading || page >= totalPages}
                        className="border rounded-lg px-3 py-1 disabled:opacity-50"
                    >
                        Next
                    </button>
                </div>
            )}
        </div>
    );
}

function StatCard({ title, value, color = "gray" }) {

    const colors = {
        gray: "text-gray-900",
        green: "text-green-600",
        yellow: "text-yellow-600",
        red: "text-red-600",
    };

    return (
        <div className="bg-white rounded-xl border p-6">
            <p className="text-sm text-gray-600 mb-1">{title}</p>
            <p className={`text-3xl font-bold ${colors[color]}`}>{value}</p>
        </div>
    );
}

function Row({ label, value, valueClass = "font-semibold text-gray-900", onClick }) {
    return (
        <div className="flex justify-between items-center text-sm">
            <span className="text-gray-600">{label}</span>
            <span
                className={valueClass + (onClick ? " cursor-pointer hover:underline" : "")}
                onClick={onClick}
            >
                {value}
            </span>
        </div>
    );
}