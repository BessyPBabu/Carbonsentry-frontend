// Content for the Carbon Knowledge page. Edit this file to update the page.
// Rules:
//  - every item (and table row) needs at least one entry in `sources`
//  - every figure, threshold or date must be backed by one of those sources
//  - if a value is not confirmed, write "TODO: verify" instead of guessing

const src = (label, url) => ({ label, url });

const GHG_CORPORATE = src("GHG Protocol Corporate Standard", "https://ghgprotocol.org/sites/default/files/standards/ghg-protocol-revised.pdf");
const GHG_SCOPE3 = src("GHG Protocol Scope 3 Standard", "https://ghgprotocol.org/corporate-value-chain-scope-3-standard");
const GHG_SCOPE2 = src("GHG Protocol Scope 2 Guidance", "https://ghgprotocol.org/scope-2-guidance");
const GHG_UPDATES = src("GHG Protocol: standard development updates", "https://ghgprotocol.org/blog/ghg-protocol-announces-key-standard-development-updates");
const ISO_1 = src("ISO 14064-1:2018", "https://www.iso.org/standard/66453.html");
const ISO_2 = src("ISO 14064-2:2019", "https://www.iso.org/standard/66454.html");
const ISO_3 = src("ISO 14064-3:2019", "https://www.iso.org/standard/66455.html");
const CSRD = src("Directive (EU) 2026/470", "https://eur-lex.europa.eu/eli/dir/2026/470/oj/eng");
const CBAM = src("European Commission: CBAM definitive regime", "https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism/cbam-definitive-regime_en");
const CBAM_QA = src("European Commission: CBAM questions and answers", "https://taxation-customs.ec.europa.eu/document/download/013fa763-5dce-4726-a204-69fec04d5ce2_en");
const ETS = src("Directive 2003/87/EC (EU ETS), Annex I", "https://eur-lex.europa.eu/eli/dir/2003/87/2024-03-01/eng");
const ETS_2023 = src("Directive (EU) 2023/959", "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A32023L0959");
const BRSR = src("SEBI circular, 10 May 2021", "https://www.sebi.gov.in/legal/circulars/may-2021/business-responsibility-and-sustainability-reporting-by-listed-entities_50096.html");
const BRSR_CORE = src("SEBI circular, 12 July 2023 (BRSR Core)", "https://www.sebi.gov.in/sebi_data/attachdocs/jul-2023/1689166456465.pdf");
const CCTS = src("Bureau of Energy Efficiency: carbon market", "https://beeindia.gov.in/show_content.php?lang=1&level=1&ls_id=189&lid=294");
const NDC = src("UNFCCC NDC Registry", "https://unfccc.int/NDCREG");
const EPA_GUIDE = src("US EPA: GHG management guide for organizations", "https://www.epa.gov/system/files/documents/2022-09/Simplified_Guide_GHG_Management_Organizations.pdf");
const EPA_POWER = src("US EPA: Guide to Purchasing Green Power (archived)", "https://19january2025snapshot.epa.gov/sites/default/files/2018-08/documents/guide-purchasing-green-power-8.pdf");
const EPA_SUPPLY = src("US EPA: supply chain emissions engagement", "https://www.epa.gov/sites/default/files/2018-06/documents/emerging_trends_in_supply_chain_emissions_engagement.pdf");
const EPA_GWP = src("US EPA: Understanding Global Warming Potentials", "https://www.epa.gov/ghgemissions/understanding-global-warming-potentials");
const IPCC = src("IPCC AR6 Synthesis Report, Summary for Policymakers", "https://www.ipcc.ch/report/ar6/syr/summary-for-policymakers/");
const SBTI = src("SBTi Corporate Net-Zero Standard", "https://files.sciencebasedtargets.org/production/files/Net-Zero-Standard.pdf");
const UNFCCC_VCM = src("UNFCCC: Introduction to voluntary carbon markets", "https://unfccc.int/sites/default/files/resource/Session%204_Introduction%20to%20International%20VCMs_APCW.pdf");
const REGISTRIES = src("World Bank: Emissions Trading Registries", "https://documents1.worldbank.org/curated/en/780741476303872666/pdf/109027-WP-PUBLIC-12-10-2016-15-54-42-PMRFCPFRegistriesPosting.pdf");
const VERRA = src("Verra: Verified Carbon Standard", "https://verra.org/programs/verified-carbon-standard/");
const VERRA_REG = src("Verra Registry", "https://registry.verra.org/");
const GOLD = src("Gold Standard", "https://www.goldstandard.org/");
const GOLD_REG = src("Gold Standard Impact Registry", "https://registry.goldstandard.org/");
const ICVCM = src("ICVCM Core Carbon Principles", "https://icvcm.org/core-carbon-principles/");

const regulation = (id, title, what, appliesTo, vendorsReport, sources) => ({
  id,
  title,
  details: [
    { label: "What it is", text: what },
    { label: "Who it applies to", text: appliesTo },
    { label: "What vendors must report", text: vendorsReport },
  ],
  sources,
});

const threshold = (id, regulationName, measure, value, sources) => ({
  id,
  cells: [regulationName, measure, value],
  sources,
});

const carbonKnowledge = {
  title: "Carbon Knowledge",
  subtitle: "Regulations, reporting thresholds, reduction steps, carbon credits and key terms",
  lastReviewed: "2026-12-14",
  disclaimer: "A summary for orientation, not legal advice. Check the linked source before relying on it.",

  // The live table of the organization's own risk bands, shown under the thresholds section.
  riskBands: {
    title: "Your CarbonSentry risk bands",
    note: "Internal settings used by the CarbonSentry risk engine (tonnes CO2e). They are not legal limits.",
    error: "Could not load your organization's risk bands.",
    empty: "No risk bands are saved yet.",
  },

  sections: [
    {
      id: "regulations",
      title: "Regulations and standards",
      items: [
        regulation(
          "ghg-protocol",
          "GHG Protocol (Scope 1, 2, 3)",
          "A voluntary accounting standard for greenhouse gas inventories. Scope 1 is direct emissions from owned or controlled sources, Scope 2 is emissions from purchased energy, and Scope 3 is other value chain emissions in 15 categories. A revision is in progress.",
          "Any organization. Many programmes and customers ask for it.",
          "No legal duty by itself. Under the Corporate Standard, report Scope 1 and Scope 2; Scope 3 is optional there and covered by the separate Scope 3 Standard.",
          [GHG_CORPORATE, GHG_SCOPE3, GHG_SCOPE2, GHG_UPDATES],
        ),
        regulation(
          "iso-14064",
          "ISO 14064",
          "A voluntary standard in parts: 14064-1:2018 (organization inventories), 14064-2:2019 (reduction and removal projects) and 14064-3:2019 (verification and validation). Parts 1 and 2 are marked for revision.",
          "Organizations, project developers and verification bodies that choose it or are asked for it by contract.",
          "Whatever the customer contract requires, typically an organization inventory prepared to 14064-1, sometimes with a verification statement.",
          [ISO_1, ISO_2, ISO_3],
        ),
        regulation(
          "eu-csrd",
          "EU Corporate Sustainability Reporting Directive (CSRD)",
          "EU rules for company sustainability reporting, narrowed by the 2026 Omnibus I Directive. Member States must transpose the changes by 19 March 2027.",
          "EU undertakings and groups with net turnover above EUR 450 million and more than 1,000 employees on average. Separate tests apply to non-EU groups. First financial year under the new scope: TODO: verify.",
          "Vendors outside the scope have no filing duty. In-scope customers may ask for value chain data; vendors with no more than 1,000 employees may refuse requests that go beyond the voluntary standard.",
          [CSRD],
        ),
        regulation(
          "eu-cbam",
          "EU Carbon Border Adjustment Mechanism (CBAM)",
          "A carbon price on certain imports into the EU. The definitive regime applies from 1 January 2026.",
          "EU importers of cement, iron and steel, aluminium, fertilisers, electricity and hydrogen. Importers below a 50 tonne yearly mass threshold are exempt; whether that exemption covers electricity and hydrogen: TODO: verify.",
          "Non-EU producers are asked by their EU importers for the emissions embedded in the goods. The importer files the annual declaration by 30 September, first in 2027 for 2026 imports.",
          [CBAM, CBAM_QA],
        ),
        regulation(
          "eu-ets",
          "EU Emissions Trading System (EU ETS)",
          "A cap-and-trade system in which covered operators surrender one allowance for each tonne of verified emissions.",
          "Activities listed in Annex I, including fuel combustion in installations with total rated thermal input above 20 MW, plus aviation and maritime transport.",
          "Covered operators report verified annual emissions and surrender allowances by 30 September of the following year.",
          [ETS, ETS_2023],
        ),
      ],
    },
    {
      id: "country-rules",
      title: "Country rules for our customers",
      intro: "Placeholder: add the countries our customers operate in. The India entries are a starting point.",
      items: [
        regulation(
          "india-brsr",
          "India: SEBI BRSR and BRSR Core",
          "Sustainability disclosure for listed companies. BRSR Core is a subset of indicators; the 2023 circular requires external assurance of it. Current requirement: TODO: verify.",
          "Top 1,000 listed entities by market capitalization. BRSR Core assurance was phased in from the top 150 (FY 2023-24) to the top 1,000 (FY 2026-27). Later SEBI changes to assurance and value chain rules: TODO: verify.",
          "Listed companies file BRSR in the annual report. Vendors may be asked for BRSR Core data as value chain partners.",
          [BRSR, BRSR_CORE],
        ),
        regulation(
          "india-ccts",
          "India: Carbon Credit Trading Scheme",
          "India's framework for a domestic carbon market with greenhouse gas emission intensity targets.",
          "Obligated entities named in government notifications. Sectors and targets: TODO: verify.",
          "TODO: verify.",
          [CCTS],
        ),
        regulation(
          "other-countries",
          "Other countries (placeholder)",
          "TODO: verify. Add the national rules for each customer country.",
          "TODO: verify.",
          "TODO: verify.",
          [NDC],
        ),
      ],
    },
    {
      id: "thresholds",
      title: "Emission thresholds",
      intro: "Thresholds that decide who must report or surrender. Several are based on company size or goods mass, not on emissions.",
      columns: ["Regulation", "Measure", "Threshold or limit"],
      items: [
        threshold("csrd-eu", "EU CSRD", "EU undertaking or group in scope", "Net turnover above EUR 450 million and more than 1,000 employees", [CSRD]),
        threshold("csrd-third-country-branch", "EU CSRD", "EU subsidiary or branch of a non-EU company", "Net turnover above EUR 200 million; a test on the non-EU parent also applies", [CSRD]),
        threshold("csrd-third-country-group", "EU CSRD", "EU turnover of the non-EU parent", "TODO: verify", [CSRD]),
        threshold("csrd-value-chain", "EU CSRD", "Vendors protected from extra data requests", "No more than 1,000 employees", [CSRD]),
        threshold("cbam-mass", "EU CBAM", "Importer exemption, per calendar year", "Up to 50 tonnes of CBAM goods (whether this applies to electricity and hydrogen: TODO: verify)", [CBAM]),
        threshold("cbam-mass-excluded", "EU CBAM", "Goods not covered by the mass exemption", "TODO: verify", [CBAM]),
        threshold("cbam-holding", "EU CBAM", "Certificates held at each quarter end, from 2027", "At least 50% of embedded emissions imported since 1 January", [CBAM_QA]),
        threshold("ets-combustion", "EU ETS", "Fuel combustion installations", "Total rated thermal input above 20 MW", [ETS]),
        threshold("brsr", "India SEBI BRSR", "Listed entities that must report", "Top 1,000 by market capitalization", [BRSR, BRSR_CORE]),
        threshold("brsr-core", "India SEBI BRSR Core", "Assurance from FY 2026-27", "Top 1,000 by market capitalization (later amendments: TODO: verify)", [BRSR_CORE]),
        threshold("ccts", "India CCTS", "Emission intensity targets", "TODO: verify", [CCTS]),
      ],
    },
    {
      id: "reduce",
      title: "How to reduce carbon emissions",
      intro: "Measure first, then avoid and reduce before buying any credits.",
      items: [
        {
          id: "measure",
          title: "Start with a baseline",
          bullets: ["Build an inventory of Scope 1, 2 and 3", "Choose a base year and set an absolute reduction target", "Find the largest sources and act on them first"],
          sources: [GHG_CORPORATE, EPA_GUIDE],
        },
        {
          id: "energy-efficiency",
          title: "Energy efficiency (Scope 1 and 2)",
          bullets: ["Run an energy audit", "Upgrade lighting, motors, heating and cooling", "Fix compressed air and steam leaks; switch equipment off when idle"],
          sources: [EPA_GUIDE],
        },
        {
          id: "renewable-electricity",
          title: "Renewable electricity (Scope 2)",
          bullets: ["Install on-site generation where practical", "Buy a green tariff or sign a power purchase agreement", "If you use energy certificates, retire them and report market-based and location-based figures"],
          sources: [EPA_POWER, GHG_SCOPE2],
        },
        {
          id: "fleet",
          title: "Fleet and transport (Scope 1 and 3)",
          bullets: ["Track fuel use and distance per vehicle", "Plan routes, maintain vehicles and train drivers", "Replace vehicles with lower-emission or electric models"],
          sources: [EPA_GUIDE],
        },
        {
          id: "supply-chain",
          title: "Supply chain (Scope 3)",
          bullets: ["Ask key vendors for their emissions data", "Include emissions in vendor selection and contracts", "Help vendors set their own targets"],
          sources: [GHG_SCOPE3, EPA_SUPPLY],
        },
        {
          id: "waste",
          title: "Waste (Scope 3)",
          bullets: ["Cut waste at source and reuse first", "Then recycle or compost", "Send to landfill last"],
          sources: [EPA_GUIDE, GHG_SCOPE3],
        },
      ],
    },
    {
      id: "carbon-credits",
      title: "Carbon credits",
      intro: "Warning: carbon credits do not replace emission reductions.",
      items: [
        {
          id: "credits-warning",
          title: "Reduce first: credits are not reductions",
          text: "Under version 1 of the SBTi Corporate Net-Zero Standard, credits do not count towards near-term or long-term reduction targets. Long-term targets generally require cuts of at least 90%, and the remaining emissions are neutralized.",
          sources: [SBTI],
        },
        {
          id: "what-is-a-credit",
          title: "What a carbon credit is",
          text: "A tradable unit, usually one tonne of CO2e reduced or removed, recorded in a registry.",
          sources: [REGISTRIES, UNFCCC_VCM],
        },
        {
          id: "markets",
          title: "Compliance and voluntary markets",
          text: "Compliance markets are created by law, such as the EU ETS. Voluntary markets are run by independent programmes and used to meet pledges. A voluntary credit does not satisfy a legal obligation unless that law says so.",
          sources: [UNFCCC_VCM, ETS],
        },
        {
          id: "buying",
          title: "How buying works",
          bullets: ["Buy from a project developer, a broker, an exchange or a retail platform", "Check the project and serial numbers in the registry", "Retire the credits in your name before making any claim"],
          sources: [REGISTRIES, VERRA_REG, GOLD_REG],
        },
        {
          id: "quality",
          title: "Quality checks",
          bullets: ["Additional: would not have happened without credit revenue", "Permanent, with reversal risk handled", "Independently verified and not counted twice"],
          sources: [ICVCM],
        },
        {
          id: "verra",
          title: "Verra (Verified Carbon Standard)",
          text: "A non-profit crediting programme with a public registry.",
          sources: [VERRA, VERRA_REG],
        },
        {
          id: "gold-standard",
          title: "Gold Standard",
          text: "A crediting standard for climate and sustainable development projects, with a public registry.",
          sources: [GOLD, GOLD_REG],
        },
      ],
    },
    {
      id: "glossary",
      title: "Glossary",
      items: [
        { id: "co2e", title: "CO2e (carbon dioxide equivalent)", text: "A common unit that converts other greenhouse gases to the amount of CO2 with the same warming effect, using global warming potential.", sources: [EPA_GWP] },
        { id: "scope-1", title: "Scope 1", text: "Direct emissions from sources a company owns or controls.", sources: [GHG_CORPORATE] },
        { id: "scope-2", title: "Scope 2", text: "Indirect emissions from the electricity, steam, heat or cooling a company buys.", sources: [GHG_SCOPE2] },
        { id: "scope-3", title: "Scope 3", text: "All other indirect emissions in the value chain, upstream and downstream.", sources: [GHG_SCOPE3] },
        { id: "base-year", title: "Baseline (base) year", text: "The historical year that later emissions are compared against. It is recalculated when structural or method changes are significant.", sources: [GHG_CORPORATE] },
        { id: "offset", title: "Offset", text: "A reduction or removal elsewhere, bought as a credit, used to compensate for emissions.", sources: [UNFCCC_VCM] },
        { id: "net-zero", title: "Net zero", text: "Emissions cut as far as possible with the remainder balanced by removals. In IPCC pathways limiting warming to 1.5°C with no or limited overshoot, global net zero CO2 is reached in the early 2050s.", sources: [IPCC, SBTI] },
        { id: "additionality", title: "Additionality", text: "The reduction would not have happened without the revenue from credits.", sources: [ICVCM] },
        { id: "retirement", title: "Retirement", text: "Permanently removing a credit from circulation so it cannot be sold or claimed again.", sources: [REGISTRIES] },
      ],
    },
  ],
};

export default carbonKnowledge;
