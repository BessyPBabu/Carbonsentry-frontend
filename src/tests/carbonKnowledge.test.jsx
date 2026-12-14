import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../context/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: vi.fn(),
}));
vi.mock("../context/ThemeContext", () => ({
  ThemeProvider: ({ children }) => children,
  useTheme: () => ({ theme: "light", toggleTheme: () => {} }),
}));
vi.mock("../components/Layout/Header", () => ({ default: () => null }));
vi.mock("../services/api", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock("../pages/Auth/Login", () => ({ default: () => <div>Login Page</div> }));

import App from "../App";
import CarbonKnowledge from "../pages/Admin/CarbonKnowledge";
import content from "../content/carbonKnowledge";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

const ROLES = ["admin", "officer", "viewer"];
const SECTION_IDS = ["regulations", "country-rules", "thresholds", "reduce", "carbon-credits", "glossary"];
const ITEMS = content.sections.flatMap((section) =>
  section.items.map((item) => ({ anchor: `${section.id}-${item.id}`, section, item }))
);
const BANDS_TITLE = content.riskBands.title;

const band = (industry_name, low, medium, high, critical) => ({
  id: `${industry_name}-${low}`,
  industry_name,
  low_threshold: low,
  medium_threshold: medium,
  high_threshold: high,
  critical_threshold: critical,
});
const BANDS = [
  band("Quarrying", "1234.00", "2345.00", "3456.00", "4567.00"),
  band("Aquaculture", "11.00", "22.00", "33.00", "44.00"),
];

const authAs = (role) =>
  useAuth.mockReturnValue({
    isAuthenticated: role !== null,
    loading: false,
    role,
    user: role ? { role, must_change_password: false } : null,
  });

const visit = (path) => {
  window.history.pushState({}, "", path);
  return render(<App />);
};

const renderPage = (entry = "/admin/carbon-knowledge") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <CarbonKnowledge />
    </MemoryRouter>
  );

const renderLoadedPage = async () => {
  const view = renderPage();
  await screen.findByRole("table", { name: BANDS_TITLE });
  return view;
};

const search = (value) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), { target: { value } });

const anchor = (id) => document.getElementById(id);
const visibleAnchors = () => ITEMS.map((i) => i.anchor).filter((id) => anchor(id));
const tocLabels = () =>
  within(screen.getByRole("navigation", { name: "Table of contents" }))
    .getAllByRole("link")
    .map((link) => link.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: BANDS });
});

describe("carbon knowledge routes", () => {
  it.each(ROLES)("test_route_%s_carbon_knowledge_renders_page", async (role) => {
    authAs(role);

    visit(`/${role}/carbon-knowledge`);

    expect(screen.getByRole("heading", { level: 1, name: content.title })).toBeInTheDocument();
    expect(await screen.findByRole("table", { name: BANDS_TITLE })).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/${role}/carbon-knowledge`);
  });

  it.each(ROLES)("test_route_anonymous_on_%s_carbon_knowledge_goes_to_login", (area) => {
    authAs(null);

    visit(`/${area}/carbon-knowledge`);

    expect(screen.getByText("Login Page")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/login");
    expect(api.get).not.toHaveBeenCalled();
  });

  it.each(ROLES)("test_sidebar_%s_has_carbon_knowledge_link", (role) => {
    authAs(role);
    api.get.mockReturnValue(new Promise(() => {}));

    visit(`/${role}/carbon-knowledge`);

    expect(screen.getByRole("link", { name: "Carbon Knowledge" })).toHaveAttribute(
      "href",
      `/${role}/carbon-knowledge`
    );
  });
});

describe("carbon knowledge content file", () => {
  it("test_content_sections_required_ids_all_present", () => {
    expect(content.sections.map((s) => s.id)).toEqual(expect.arrayContaining(SECTION_IDS));
  });

  it.each(content.sections.map((s) => [s.id, s]))("test_content_section_%s_has_items", (_id, section) => {
    expect(section.items.length).toBeGreaterThan(0);
  });

  it.each(ITEMS.map((i) => [i.anchor, i.item]))(
    "test_content_item_%s_has_labelled_https_sources",
    (_anchor, item) => {
      expect(item.sources?.length ?? 0).toBeGreaterThan(0);
      for (const source of item.sources) {
        expect(source.label?.trim()).toBeTruthy();
        expect(new URL(source.url).protocol).toBe("https:");
      }
      // source URLs are used as React keys
      expect(new Set(item.sources.map((s) => s.url)).size).toBe(item.sources.length);
    }
  );

  it("test_content_ids_across_sections_and_items_are_unique", () => {
    const ids = content.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]);

    expect(ids.filter((id, i) => !id || ids.indexOf(id) !== i)).toEqual([]);
  });

  it("test_content_table_rows_have_one_cell_per_column", () => {
    const wrong = content.sections
      .filter((s) => s.columns)
      .flatMap((s) => s.items.filter((i) => i.cells?.length !== s.columns.length).map((i) => i.id));

    expect(wrong).toEqual([]);
  });
});

describe("carbon knowledge page content", () => {
  it.each(content.sections.map((s) => [s.id, s.title]))(
    "test_page_section_%s_renders_heading_with_anchor_id",
    async (id, title) => {
      await renderLoadedPage();

      expect(within(anchor(id)).getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
    }
  );

  it("test_page_every_item_has_anchor_id", async () => {
    await renderLoadedPage();

    expect(visibleAnchors()).toEqual(ITEMS.map((i) => i.anchor));
  });

  it("test_page_dom_ids_are_unique", async () => {
    const { container } = await renderLoadedPage();

    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);

    expect(ids.length).toBeGreaterThan(ITEMS.length);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it("test_page_every_source_is_rendered_as_external_link", async () => {
    await renderLoadedPage();

    for (const { anchor: id, item } of ITEMS) {
      const links = [...anchor(id).querySelectorAll("a")];
      expect(links.map((a) => [a.textContent, a.getAttribute("href")]), id).toEqual(
        item.sources.map((s) => [s.label, s.url])
      );
      for (const link of links) {
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
    }
  });

  it("test_page_table_of_contents_links_to_each_section_anchor", async () => {
    await renderLoadedPage();

    const nav = screen.getByRole("navigation", { name: "Table of contents" });

    expect(
      within(nav).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href").split("#")[1]])
    ).toEqual(content.sections.map((s) => [s.title, s.id]));
  });

  it("test_page_table_of_contents_click_scrolls_to_section", async () => {
    await renderLoadedPage();
    const scroll = window.HTMLElement.prototype.scrollIntoView;

    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Table of contents" })).getByRole("link", {
        name: "Glossary",
      })
    );

    expect(scroll.mock.contexts).toContain(anchor("glossary"));
  });

  it("test_page_opened_with_item_hash_scrolls_to_item", () => {
    renderPage("/admin/carbon-knowledge#glossary-scope-1");

    expect(window.HTMLElement.prototype.scrollIntoView.mock.contexts).toContain(anchor("glossary-scope-1"));
  });
});

describe("carbon knowledge search", () => {
  it.each([
    ["bullet", "compressed air", "reduce-energy-efficiency"],
    ["paragraph", "a non-profit crediting programme", "carbon-credits-verra"],
    ["detail", "surrender one allowance", "regulations-eu-ets"],
    ["table_cell", "Up to 50 tonnes", "thresholds-cbam-mass"],
    ["padded_uppercase", "  COMPRESSED AIR  ", "reduce-energy-efficiency"],
  ])("test_search_%s_text_shows_only_matching_item", async (_kind, query, expected) => {
    await renderLoadedPage();

    search(query);

    expect(visibleAnchors()).toEqual([expected]);
    expect(tocLabels()).toHaveLength(1);
  });

  it("test_search_section_title_keeps_whole_section", async () => {
    await renderLoadedPage();
    const glossary = content.sections.find((s) => s.id === "glossary");

    search("glossary");

    expect(visibleAnchors()).toEqual(glossary.items.map((i) => `glossary-${i.id}`));
    expect(tocLabels()).toEqual(["Glossary"]);
  });

  it("test_search_section_intro_text_keeps_section", async () => {
    await renderLoadedPage();

    search("do not replace emission reductions");

    expect(tocLabels()).toEqual(["Carbon credits"]);
  });

  it("test_risk_bands_repeated_industry_name_renders_without_key_warning", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    api.get.mockResolvedValue({
      data: [band("Energy", "1", "2", "3", "4"), band("Energy", "5", "6", "7", "8")],
    });

    await renderLoadedPage();

    expect(screen.getAllByRole("rowheader", { name: "Energy" })).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("test_search_thresholds_title_keeps_risk_bands", async () => {
    await renderLoadedPage();

    search("emission thresholds");

    const table = screen.getByRole("table", { name: BANDS_TITLE });
    expect(within(table).getAllByRole("rowheader")).toHaveLength(BANDS.length);
  });

  it("test_search_industry_name_filters_risk_band_rows", async () => {
    await renderLoadedPage();

    search("quarry");

    const table = screen.getByRole("table", { name: BANDS_TITLE });
    expect(within(table).getByRole("rowheader", { name: "Quarrying" })).toBeInTheDocument();
    expect(within(table).queryByRole("rowheader", { name: "Aquaculture" })).not.toBeInTheDocument();
    expect(visibleAnchors()).toEqual([]);
  });

  it("test_search_without_match_shows_no_results_and_no_sections", async () => {
    await renderLoadedPage();

    search("zzqxv");

    expect(screen.getByRole("status")).toHaveTextContent("No results");
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
    expect(screen.queryByRole("navigation", { name: "Table of contents" })).not.toBeInTheDocument();
  });

  it("test_search_without_match_while_bands_loading_waits_before_no_results", async () => {
    let resolve;
    api.get.mockReturnValue(new Promise((r) => { resolve = r; }));
    renderPage();

    search("zzqxv");
    expect(screen.queryByText("No results")).not.toBeInTheDocument();
    resolve({ data: [] });

    expect(await screen.findByText("No results")).toBeInTheDocument();
  });

  it("test_search_cleared_restores_all_items", async () => {
    await renderLoadedPage();
    search("zzqxv");

    search("");

    expect(visibleAnchors()).toEqual(ITEMS.map((i) => i.anchor));
    expect(screen.queryByText("No results")).not.toBeInTheDocument();
  });
});

describe("carbon knowledge risk bands", () => {
  const riskBandsBlock = () => screen.getByRole("heading", { name: BANDS_TITLE }).parentElement;
  const expectNoBandFigures = () => {
    expect(screen.queryByRole("table", { name: BANDS_TITLE })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /industry/i })).not.toBeInTheDocument();
    // "CO2e" in the note is the only digit allowed without API data
    expect(riskBandsBlock().textContent.replaceAll("CO2e", "")).not.toMatch(/\d/);
  };

  it.each([
    ["array", BANDS],
    ["paginated", { count: 2, results: BANDS }],
  ])("test_risk_bands_%s_response_shows_api_rows", async (_shape, data) => {
    api.get.mockResolvedValue({ data });

    await renderLoadedPage();

    const rows = within(screen.getByRole("table", { name: BANDS_TITLE })).getAllByRole("row").slice(1);
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual(
      BANDS.map((b) => [
        b.industry_name,
        ...[b.low_threshold, b.medium_threshold, b.high_threshold, b.critical_threshold].map((v) =>
          Number(v).toLocaleString()
        ),
      ])
    );
    expect(api.get).toHaveBeenCalledWith("/ai-validation/thresholds/");
  });

  it("test_risk_bands_request_pending_shows_loading_without_figures", () => {
    api.get.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expectNoBandFigures();
  });

  it("test_risk_bands_request_failure_shows_error_without_figures", async () => {
    api.get.mockRejectedValue(new Error("boom"));

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(content.riskBands.error);
    expectNoBandFigures();
  });

  it("test_risk_bands_empty_response_shows_empty_message_without_figures", async () => {
    api.get.mockResolvedValue({ data: [] });

    renderPage();

    expect(await screen.findByText(content.riskBands.empty)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expectNoBandFigures();
  });
});
