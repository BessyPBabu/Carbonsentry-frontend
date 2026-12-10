import React, { useEffect, useState } from "react";
import api from "../../services/api";
import { fmtNum, list, pctLabel, text } from "../../utils/reportFormatters";

const RISK_LEVELS = ["low", "medium", "high", "critical", "unknown"];

export default function EmissionsOverview() {
  const [overview, setOverview] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.get("/ai-validation/emissions-overview/");
        if (active) setOverview(res && res.data && typeof res.data === "object" ? res.data : {});
      } catch (err) {
        console.error("EmissionsOverview.load:", err);
        if (active) setFailed(true);
      }
    };
    load();
    return () => { active = false; };
  }, []);

  const data = overview || {};
  const riskLevels = data.risk_levels || {};

  return (
    <section aria-labelledby="emissions-overview-heading" className="bg-white rounded-lg border p-6 mb-6">
      <h3 id="emissions-overview-heading" className="text-base font-semibold text-gray-900 mb-4">
        Emissions Overview
      </h3>

      {failed && (
        <p className="text-sm text-gray-500 mb-4">Emissions overview is unavailable right now.</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Tile label="Total emissions (tCO2e)" value={fmtNum(data.total_co2_tonnes)} />
        <Tile label="Verification coverage" value={pctLabel(data.verification_coverage_pct)} />
        <Tile label="Documents expiring (30 days)" value={fmtNum(data.documents_expiring_30d)} />
        <Tile label="Skipped (unknown unit)" value={fmtNum(data.skipped_unknown_unit)} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
        <div>
          <h4 className="font-medium text-gray-900 mb-2">Emissions by industry</h4>
          <ul className="space-y-1">
            {list(data.by_industry).map((row) => (
              <li key={text(row.industry)} className="flex justify-between">
                <span className="text-gray-600">{text(row.industry)}</span>
                <span className="font-semibold text-gray-900">{fmtNum(row.total_co2_tonnes)}</span>
              </li>
            ))}
            {list(data.by_industry).length === 0 && <li className="text-gray-500">—</li>}
          </ul>
        </div>

        <div>
          <h4 className="font-medium text-gray-900 mb-2">Top emitting vendors</h4>
          <ol className="space-y-1">
            {list(data.top_vendors).map((row) => (
              <li key={row.vendor_id} className="flex justify-between">
                <span className="text-gray-600">{text(row.vendor_name)}</span>
                <span className="font-semibold text-gray-900">{fmtNum(row.total_co2_tonnes)}</span>
              </li>
            ))}
            {list(data.top_vendors).length === 0 && <li className="text-gray-500">—</li>}
          </ol>
        </div>

        <div>
          <h4 className="font-medium text-gray-900 mb-2">Vendors by risk level</h4>
          <ul className="space-y-1">
            {RISK_LEVELS.map((level) => (
              <li key={level} className="flex justify-between">
                <span className="text-gray-600 capitalize">{level}</span>
                <span className="font-semibold text-gray-900">{fmtNum(riskLevels[level])}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Tile({ label, value }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-sm text-gray-600 mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );
}
