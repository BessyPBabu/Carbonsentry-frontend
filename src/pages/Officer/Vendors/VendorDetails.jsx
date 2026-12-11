import React, { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../../../services/api";
import { getDocumentBadgeClass } from "../../../services/constants";
import { formatDate } from "../../../utils/formatters";
import { riskExplanation } from "../../../utils/riskReasons";
import { useAuth } from "../../../context/AuthContext";
import { useEmailCampaign } from "../../../hooks/useEmailCampaign";
import AIReviewOutcomes from "../../../components/Vendors/AIReviewOutcomes";
import AuditHistory from "../../../components/Vendors/AuditHistory";
import EditVendorForm from "../../../components/Vendors/EditVendorForm";
import DocumentFilePreview from "../../../components/Vendors/DocumentFilePreview";
import VendorMessages from "../../../components/Vendors/VendorMessages";


const RISK_SCORE_DISPLAY_DIVISOR = 20;

export default function VendorDetails() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const isOfficer = role === "officer";
  const canSeeAudit = isOfficer || role === "admin";
  const { sendEmails, sending } = useEmailCampaign();

  const [vendor,          setVendor]          = useState(null);
  const [documents,       setDocuments]       = useState([]);
  const [riskProfile,     setRiskProfile]     = useState(null);
  const [loading,         setLoading]         = useState(true);
  const [previewDocument, setPreviewDocument] = useState(null);

  const [editing,      setEditing]      = useState(false);
  const [reloadKey,    setReloadKey]    = useState(0);
  const [auditVersion, setAuditVersion] = useState(0);

  useEffect(() => {
    setLoading(true);
    setRiskProfile(null);
    setPreviewDocument(null);
    setEditing(false);
  }, [id]);

  useEffect(() => {
    let ignore = false;

    const fetchVendorDetails = async () => {
      try {
        const [vendorRes, docsRes, riskRes] = await Promise.all([
          api.get(`/vendors/${id}/`),
          api.get(`/vendors/${id}/documents/`),
          // Risk profile gives us CO2 total and numerical risk_score
          api.get(`/ai-validation/risk-profiles/?vendor=${id}`).catch(() => null),
        ]);
        if (ignore) return;

        setVendor(vendorRes.data);
        setDocuments(
          Array.isArray(docsRes.data)
            ? docsRes.data
            : docsRes.data.results || []
        );

        // Risk profile can come back paginated or as a single object
        const rData = riskRes?.data;
        const profile = Array.isArray(rData)
          ? rData[0]
          : rData?.results?.[0] || (rData?.id ? rData : null);
        setRiskProfile(profile || null);
      } catch {
        if (ignore) return;
        toast.error("Failed to load vendor details");
        navigate(-1);
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    fetchVendorDetails();
    return () => { ignore = true; };
  }, [id, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSaved = () => {
    setEditing(false);
    setReloadKey((k) => k + 1);
    setAuditVersion((v) => v + 1);
  };

  const handleEmailVendor = async () => {
    if (await sendEmails([vendor.id])) setAuditVersion((v) => v + 1);
  };

  const STATUS_MAP = {
    pending:  "Pending Upload",
    uploaded: "Uploaded",
    valid:    "Valid",
    invalid:  "Invalid",
    expired:  "Expired",
    flagged:  "Flagged for Review",
  };

  if (loading) {
    return (
      <div className="p-8 flex justify-center text-gray-600 dark:text-gray-400">
        Loading vendor details…
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="p-8 text-center text-gray-600 dark:text-gray-400">
        Vendor not found
      </div>
    );
  }

  const pendingDocs = documents.filter((d) => d.status === "pending");
  const expiredCount = documents.filter((d) => d.status === "expired").length;


  const rawScore     = riskProfile ? parseFloat(riskProfile.risk_score) : null;
  const riskLevel = riskProfile?.risk_level || vendor.risk_level || "unknown";
  const displayScore = rawScore !== null && !isNaN(rawScore)
    ? (rawScore / RISK_SCORE_DISPLAY_DIVISOR).toFixed(1)
    : null;

  // CO2 data from risk profile
  const totalCO2    = riskProfile?.total_co2_emissions
    ? parseFloat(riskProfile.total_co2_emissions).toLocaleString()
    : null;
  const exceedsThreshold = riskProfile?.exceeds_threshold;
  const avgConfidence    = riskProfile?.avg_document_confidence
    ? parseFloat(riskProfile.avg_document_confidence).toFixed(0)
    : null;

  // Prefer the reasons stored with the profile; older profiles have none yet.
  const storedReasons = (riskProfile?.risk_explanation || [])
    .filter((e) => e?.message)
    .map((e) => ({ key: `${e.rule}:${e.message}`, text: e.message }));
  const riskReasons = storedReasons.length
    ? storedReasons
    : riskExplanation(riskProfile, expiredCount).map((line) => ({ key: line, text: line }));

  return (
    <div className="p-8 space-y-6">
      {/* Back + title */}
      <div>
        <button
          onClick={() => navigate(-1)}
          className="text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800
            dark:hover:text-gray-200 mb-2"
        >
          ← Back
        </button>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{vendor.name}</h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          {vendor.industry} • {vendor.country}
        </p>
        {isOfficer && (
          <div className="flex flex-wrap gap-3 mt-4">
            <button
              type="button"
              onClick={() => setEditing(true)}
              disabled={editing}
              className="border dark:border-gray-600 px-4 py-2 rounded-lg text-gray-700 dark:text-gray-300
                disabled:opacity-50"
            >
              Edit vendor
            </button>
            <button
              type="button"
              onClick={handleEmailVendor}
              disabled={sending}
              className="bg-[#1a8f70] hover:bg-[#12654e] text-white px-4 py-2 rounded-lg disabled:opacity-50"
            >
              {sending ? "Sending…" : "Email vendor"}
            </button>
            <Link
              to={`/officer/communication/${vendor.id}`}
              className="border border-[#1a8f70] text-[#1a8f70] px-4 py-2 rounded-lg"
            >
              Open chat
            </Link>
          </div>
        )}
      </div>

      {/* ── Summary cards ───────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <InfoCard
          title="Compliance Status"
          value={vendor.compliance_status?.replace("_", " ")}
          color={
            vendor.compliance_status === "compliant"     ? "green"  :
            vendor.compliance_status === "pending"       ? "yellow" :
            vendor.compliance_status === "non_compliant" ? "red"    : "gray"
          }
        />
        <InfoCard
          title="Risk Level"
          value={
            displayScore
              ? `${riskLevel.charAt(0).toUpperCase() + riskLevel.slice(1)} (${displayScore}/5)`
              : riskLevel
          }
          color={
            riskLevel === "low"      ? "green"  :
            riskLevel === "medium"   ? "yellow" :
            riskLevel === "high"     ? "orange" :
            riskLevel === "critical" ? "red"    : "gray"
          }
        />
        <InfoCard title="Total Documents"  value={documents.length} />
        <InfoCard
          title="Pending Documents"
          value={pendingDocs.length}
          color={pendingDocs.length > 0 ? "yellow" : "gray"}
        />
      </div>

      <section className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-3 text-gray-900 dark:text-white">Why this risk level</h2>
        <ul className="list-disc pl-5 text-sm space-y-1 text-gray-600 dark:text-gray-400">
          {riskReasons.map(({ key, text }) => (
            <li key={key}>{text}</li>
          ))}
        </ul>
      </section>

      {/* ── CO2 Emissions panel ─────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white flex items-center gap-2">
          <span>CO₂ Emissions</span>
          {exceedsThreshold && (
            <span className="text-xs font-medium px-2 py-0.5 bg-red-100 dark:bg-red-900/40
              text-red-700 dark:text-red-300 rounded-full">
              Exceeds Threshold
            </span>
          )}
        </h2>

        {totalCO2 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Total CO2 — prominent */}
            <div className="md:col-span-2 bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Total Reported Emissions</p>
              <p className={`text-3xl font-bold ${
                exceedsThreshold
                  ? "text-red-600 dark:text-red-400"
                  : "text-gray-900 dark:text-white"
              }`}>
                {totalCO2}
                <span className="text-base font-normal text-gray-500 dark:text-gray-400 ml-1">
                  tonnes CO₂e
                </span>
              </p>
              {exceedsThreshold && (
                <p className="text-xs text-red-500 mt-1">Above industry threshold</p>
              )}
            </div>

            {/* Per-document CO2 breakdown */}
            {documents
              .filter(d => d.validation?.metadata?.co2_value)
              .slice(0, 2)
              .map((doc) => {
                const co2  = doc.validation?.metadata?.co2_value;
                const unit = doc.validation?.metadata?.co2_unit || "unit unknown";
                return (
                  <div key={doc.id} className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1 truncate">
                      {doc.document_type}
                    </p>
                    <p className="text-xl font-bold text-gray-900 dark:text-white">
                      {parseFloat(co2).toLocaleString()}
                      <span className="text-sm font-normal text-gray-500 dark:text-gray-400 ml-1">
                        {unit}
                      </span>
                    </p>
                  </div>
                );
              })}

            {/* Avg AI confidence */}
            {avgConfidence && (
              <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-4">
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Avg AI Confidence</p>
                <p className={`text-xl font-bold ${
                  parseFloat(avgConfidence) >= 70 ? "text-green-600 dark:text-green-400" :
                  parseFloat(avgConfidence) >= 50 ? "text-yellow-600 dark:text-yellow-400" :
                                                    "text-red-600 dark:text-red-400"
                }`}>
                  {avgConfidence}%
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-8 text-gray-400 dark:text-gray-500">
            <p className="text-4xl mb-2">📄</p>
            <p className="text-sm">No CO₂ data extracted yet</p>
            <p className="text-xs mt-1">Upload and validate documents to see emissions data</p>
          </div>
        )}
      </div>

      {/* ── Vendor information ──────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">
          Vendor Information
        </h2>
        {isOfficer && editing ? (
          <EditVendorForm
            key={vendor.id}
            vendor={vendor}
            onSaved={handleSaved}
            onCancel={() => setEditing(false)}
          />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DetailRow label="Contact Email" value={vendor.contact_email} />
          <DetailRow label="Country"       value={vendor.country} />
          <DetailRow label="Industry"      value={vendor.industry} />
          <DetailRow label="Last Updated"  value={formatDate(vendor.last_updated)} />
        </div>
        )}
      </div>

      {/* ── Documents table ─────────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">
          Document Status
        </h2>
        {documents.length === 0 ? (
          <div className="text-center text-gray-500 dark:text-gray-400 py-8">
            No documents found for this vendor
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  {["Document Type", "Status", "CO₂ Extracted", "Expiry", "Uploaded", "Uploads", "File"].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-gray-700 dark:text-gray-300">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => {
                  const co2Val  = doc.validation?.metadata?.co2_value               ?? null;
                  const co2Unit = doc.validation?.metadata?.co2_unit                || "unit unknown";
                  const co2Conf = doc.validation?.metadata?.co2_extraction_confidence ?? null;

                  return (
                    <tr key={doc.id}
                      className="border-t dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-4 py-3 font-medium text-gray-900 dark:text-white">
                        {doc.document_type || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium
                          ${getDocumentBadgeClass(doc.status)}`}>
                          {STATUS_MAP[doc.status] || doc.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-900 dark:text-white">
                        {co2Val !== null ? (
                          <span className="flex flex-col">
                            <span className="font-medium">
                              {parseFloat(co2Val).toLocaleString()} {co2Unit}
                            </span>
                            {co2Conf !== null && (
                              <span className={`text-xs ${
                                parseFloat(co2Conf) >= 70 ? "text-green-500" :
                                parseFloat(co2Conf) >= 50 ? "text-yellow-500" :
                                                            "text-red-500"
                              }`}>
                                {parseFloat(co2Conf).toFixed(0)}% confidence
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-xs">
                            {doc.status === "pending" ? "Not uploaded" :
                             doc.status === "uploaded" ? "Processing…"  :
                             doc.status === "valid"    ? "Not found in doc" :
                             "—"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {doc.expiry_date ? formatDate(doc.expiry_date) : "—"}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {doc.uploaded_at ? formatDate(doc.uploaded_at) : "Not uploaded"}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {doc.upload_attempts ?? 0}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {doc.file_url ? (
                          <button
                            onClick={() => setPreviewDocument(doc)}
                            className="text-[#1a8f70] hover:underline font-medium"
                          >
                            View
                          </button>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AIReviewOutcomes key={id} vendorId={id} />

      {isOfficer && <VendorMessages key={`messages-${id}`} vendorId={id} />}

      {canSeeAudit && <AuditHistory key={`${id}-${auditVersion}`} vendorId={id} />}

      {/* ── Preview modal ───────────────────────────────────────────── */}
      {previewDocument && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg max-w-3xl w-full max-h-[90vh] overflow-auto">
            <div className="p-6 border-b dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">Document Details</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setPreviewDocument(null)}
                className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
              >
                ✕
              </button>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-2 gap-4 mb-6">
                <DetailRow label="Document Type" value={previewDocument.document_type} />
                <DetailRow label="Status"        value={STATUS_MAP[previewDocument.status]} />
                <DetailRow label="Uploaded"
                  value={previewDocument.uploaded_at ? formatDate(previewDocument.uploaded_at) : "Not uploaded"} />
                <DetailRow label="Expiry Date"
                  value={previewDocument.expiry_date ? formatDate(previewDocument.expiry_date) : "—"} />
              </div>

              {previewDocument.file_url ? (
                <DocumentFilePreview key={previewDocument.id} document={previewDocument} />
              ) : (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                  No file uploaded yet
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoCard({ title, value, color = "gray" }) {
  const colors = {
    green:  "text-green-600  dark:text-green-400",
    yellow: "text-yellow-600 dark:text-yellow-400",
    orange: "text-orange-600 dark:text-orange-400",
    red:    "text-red-600    dark:text-red-400",
    gray:   "text-gray-900   dark:text-white",
  };
  return (
    <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg p-4">
      <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">{title}</p>
      <p className={`text-2xl font-bold capitalize ${colors[color] || colors.gray}`}>{value}</p>
    </div>
  );
}

function DetailRow({ label, value }) {
  return (
    <div>
      <div className="text-sm text-gray-600 dark:text-gray-400 mb-1">{label}</div>
      <div className="font-medium text-gray-900 dark:text-white">{value || "—"}</div>
    </div>
  );
}