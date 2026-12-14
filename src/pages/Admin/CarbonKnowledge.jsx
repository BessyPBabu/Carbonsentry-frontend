import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import api from "../../services/api";
import content from "../../content/carbonKnowledge";

const BAND_LEVELS = [
  { key: "low_threshold", label: "Low" },
  { key: "medium_threshold", label: "Medium" },
  { key: "high_threshold", label: "High" },
  { key: "critical_threshold", label: "Critical" },
];

const CARD = "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg";
const TH = "px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300";
const TD = "px-4 py-3 align-top text-gray-700 dark:text-gray-300";

const includes = (value, query) => Boolean(value) && value.toLowerCase().includes(query);

function itemMatches(item, query) {
  return [
    item.title,
    item.text,
    ...(item.details ?? []).flatMap((d) => [d.label, d.text]),
    ...(item.bullets ?? []),
    ...(item.cells ?? []),
  ].some((value) => includes(value, query));
}

// A matching section title or intro keeps the whole section; otherwise only matching items.
function filterSections(sections, query) {
  if (!query) return sections;
  return sections.map((section) =>
    includes(section.title, query) || includes(section.intro, query)
      ? section
      : { ...section, items: section.items.filter((item) => itemMatches(item, query)) }
  );
}

function SourceLinks({ sources }) {
  return (
    <ul className="space-y-1">
      {sources.map((source) => (
        <li key={source.url}>
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-[#1a8f70] hover:underline break-words"
          >
            {source.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function ItemCard({ id, item }) {
  return (
    <article id={id} className={`${CARD} p-5 scroll-mt-4`}>
      <h3 className="font-semibold text-gray-900 dark:text-white">{item.title}</h3>

      {item.text && (
        <p className="mt-2 text-sm leading-relaxed text-gray-700 dark:text-gray-300">{item.text}</p>
      )}

      {item.details && (
        <dl className="mt-3 space-y-3 text-sm">
          {item.details.map((detail) => (
            <div key={detail.label}>
              <dt className="font-medium text-gray-900 dark:text-white">{detail.label}</dt>
              <dd className="leading-relaxed text-gray-700 dark:text-gray-300">{detail.text}</dd>
            </div>
          ))}
        </dl>
      )}

      {item.bullets && (
        <ul className="mt-2 list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300 marker:text-[#1a8f70]">
          {item.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      )}

      <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Sources</p>
        <SourceLinks sources={item.sources} />
      </div>
    </article>
  );
}

function ItemTable({ section }) {
  return (
    <div className={`${CARD} overflow-x-auto`}>
      <table className="w-full min-w-[40rem] text-sm" aria-labelledby={`${section.id}-heading`}>
        <thead className="bg-gray-50 dark:bg-gray-700">
          <tr>
            {[...section.columns, "Source"].map((column) => (
              <th key={column} scope="col" className={TH}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
          {section.items.map((item) => (
            <tr key={item.id} id={`${section.id}-${item.id}`} className="scroll-mt-4">
              {section.columns.map((column, i) => (
                <td key={column} className={TD}>{item.cells[i]}</td>
              ))}
              <td className={TD}>
                <SourceLinks sources={item.sources} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RiskBands({ status, rows }) {
  const { title, note, error, empty } = content.riskBands;
  const message = "text-sm text-gray-500 dark:text-gray-400";

  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-gray-900 dark:text-white">{title}</h3>
      <p className={message}>{note}</p>

      {status === "loading" && <p role="status" className={message}>Loading…</p>}
      {status === "error" && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}
      {status === "ready" && rows.length === 0 && <p className={message}>{empty}</p>}

      {status === "ready" && rows.length > 0 && (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full min-w-[32rem] text-sm" aria-label={title}>
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th scope="col" className={TH}>Industry</th>
                {BAND_LEVELS.map((level) => (
                  <th key={level.key} scope="col" className={`${TH} !text-right`}>{level.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="px-4 py-3 text-left font-medium text-gray-900 dark:text-white">
                    {row.industry_name}
                  </th>
                  {BAND_LEVELS.map((level) => (
                    <td key={level.key} className={`${TD} text-right`}>
                      {Number(row[level.key]).toLocaleString()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function CarbonKnowledge() {
  const [search, setSearch] = useState("");
  const [bands, setBands] = useState({ status: "loading", rows: [] });
  const { hash, key } = useLocation();

  useEffect(() => {
    let ignore = false;
    api.get("/ai-validation/thresholds/")
      .then(({ data }) => {
        if (!ignore) {
          setBands({ status: "ready", rows: Array.isArray(data) ? data : data?.results ?? [] });
        }
      })
      .catch(() => {
        if (!ignore) setBands({ status: "error", rows: [] });
      });
    return () => { ignore = true; };
  }, []);

  // The page scrolls inside DashboardLayout's <main>, so scroll the target itself.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.();
  }, [hash, key]);

  const query = search.trim().toLowerCase();
  const thresholdsTitle = content.sections.find((s) => s.id === "thresholds")?.title;
  const bandsTitleMatches =
    includes(content.riskBands.title, query) || includes(thresholdsTitle, query);
  const bandRows = !query || bandsTitleMatches
    ? bands.rows
    : bands.rows.filter((row) => includes(row.industry_name, query));
  const showBands = !query || bandsTitleMatches || bandRows.length > 0;

  const sections = filterSections(content.sections, query).filter(
    (section) => section.items.length > 0 || (section.id === "thresholds" && showBands)
  );
  // An industry name can still match once the risk bands arrive.
  const noResults = sections.length === 0 && bands.status !== "loading";

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-8">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">{content.title}</h1>
        <p className="mt-1 text-gray-600 dark:text-gray-400">{content.subtitle}</p>
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {content.disclaimer} Last reviewed: {content.lastReviewed}
        </p>
      </header>

      <div>
        <label htmlFor="knowledge-search" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          Search
        </label>
        <input
          id="knowledge-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:max-w-md px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1a8f70]"
        />
      </div>

      {sections.length > 0 && (
        <nav aria-label="Table of contents">
          <ul className="flex flex-wrap gap-2">
            {sections.map((section) => (
              <li key={section.id}>
                <Link
                  to={{ hash: section.id }}
                  className={`${CARD} inline-block px-3 py-1.5 text-sm text-[#1a8f70] hover:border-[#1a8f70]`}
                >
                  {section.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {noResults && (
        <p role="status" className="text-sm text-gray-500 dark:text-gray-400">No results</p>
      )}

      {sections.map((section) => (
        <section key={section.id} id={section.id} className="space-y-4 scroll-mt-4">
          <h2 id={`${section.id}-heading`} className="text-xl font-semibold text-gray-900 dark:text-white">
            <Link to={{ hash: section.id }} className="hover:text-[#1a8f70] hover:underline">
              {section.title}
            </Link>
          </h2>

          {section.intro && (
            <p className="text-sm text-gray-600 dark:text-gray-400">{section.intro}</p>
          )}

          {section.items.length > 0 && (section.columns ? (
            <ItemTable section={section} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {section.items.map((item) => (
                <ItemCard key={item.id} id={`${section.id}-${item.id}`} item={item} />
              ))}
            </div>
          ))}

          {section.id === "thresholds" && showBands && (
            <RiskBands status={bands.status} rows={bandRows} />
          )}
        </section>
      ))}
    </div>
  );
}
