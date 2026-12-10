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

    const [userOverview, setUserOverview] = useState({
        totalUsers: 0,
        officers: 0,
        viewers: 0,
    });

    const [reportsStats, setReportsStats] = useState({
        generated: 0,
        pendingApprovals: 0,
    });

    const [highRiskList, setHighRiskList] = useState([]);
    const [recentActivity, setRecentActivity] = useState([]);

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
        try {
            const countVendors = (params) =>
                api.get("/vendors/", { params: { ...params, page_size: 1 } });

            const [
                vendorsRes, compliantRes, highRes, criticalRes, expiredVendorsRes,
                pendingDocsRes, expiredDocsRes, riskRes,
                reportsRes, pendingReportsRes, auditRes,
            ] = await Promise.allSettled([
                countVendors({}),
                countVendors({ compliance_status: "compliant" }),
                countVendors({ risk_level: "high" }),
                countVendors({ risk_level: "critical" }),
                countVendors({ document_status: "expired" }),
                api.get("/vendors/documents/", { params: { status: "pending", page_size: 1 } }),
                api.get("/vendors/documents/", { params: { status: "expired", page_size: 200 } }),
                api.get("/ai-validation/risk-profiles/", { params: { page_size: 200 } }),
                api.get("/reports/"),
                api.get("/reports/", { params: { status: "generated" } }),
                api.get("/audit_logs/"),
            ]);

            const expiredDocs =
                expiredDocsRes.status === "fulfilled"
                    ? expiredDocsRes.value.data.results || expiredDocsRes.value.data
                    : [];

            const riskData =
                riskRes.status === "fulfilled" ? riskRes.value.data : {};
            const profiles = riskData.results || (Array.isArray(riskData) ? riskData : []);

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

            const expiredVendorIds = new Set(
                expiredDocs.map((d) => d.vendor_id).filter(Boolean)
            );

            const average = riskData.average_risk_score;

            setRiskSummary({
                complianceRate: total > 0 ? Math.round((compliant / total) * 100) : 0,
                vendorsWithExpiredDocs: countOf(expiredVendorsRes),
                avgRiskScore:
                    average === null || average === undefined
                        ? null
                        : (Number(average) / 20).toFixed(1),
            });

            setHighRiskList(
                profiles
                    .filter((p) =>
                        ["high", "critical"].includes(p.risk_level)
                    )
                    .slice(0, 5)
                    .map((p) => ({
                        vendor: p.vendor_name,
                        riskLevel: p.risk_level,
                        reason: highRiskReason(p, expiredVendorIds),
                    }))
            );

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

            <div className="bg-white rounded-lg border p-6 mb-6">

                <h3 className="text-base font-semibold text-gray-900 mb-4">
                    High-Risk Vendors
                </h3>

                {highRiskList.length === 0 ? (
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

                            {highRiskList.map((v, i) => (
                                <tr key={i} className="hover:bg-gray-50">

                                    <td className="py-3 font-medium text-gray-900">
                                        {v.vendor}
                                    </td>

                                    <td className="py-3">
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                                v.riskLevel === "critical"
                                                    ? "bg-red-100 text-red-700"
                                                    : "bg-orange-100 text-orange-700"
                                            }`}
                                        >
                                            {v.riskLevel.charAt(0).toUpperCase() +
                                                v.riskLevel.slice(1)}
                                        </span>
                                    </td>

                                    <td className="py-3 text-gray-600">
                                        {v.reason}
                                    </td>

                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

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