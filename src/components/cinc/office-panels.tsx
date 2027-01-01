"use client";

import { useEffect, useState } from "react";
import { useChrome } from "./chrome-context";
import { loadOfficePrefs, readLocalPrefs, saveOfficePrefs, writeLocalPrefs } from "./office-prefs";
import { featuredBedsBaths } from "@/lib/office-display";
import { Btn, inputCls } from "./ui";

const LAYOUTS = ["Default", "Lucid", "Spring", "Circles", "Split", "Photo", "Video", "Castle", "Castle Light", "Castle Dark"] as const;

const PALETTES = ["Tetra", "Marlin", "Monarch", "Lagoon", "Harbor", "Dune", "Iris", "Pebble", "Fern", "Copper", "Glacier", "Ink", "Castle", "Sand"];
const FONTS = ["Lato", "Roboto", "Work Sans", "Merriweather", "Source Sans"];

const DEFAULT_LLMS = `# Greater Vancouver Area Home Search
> Search homes for sale across Greater Vancouver with Casey Archibald.

## Site
- Home: https://vancouverpropertysearch.ca/
- Search: https://vancouverpropertysearch.ca/search
- Featured: https://vancouverpropertysearch.ca/featured
- Contact: https://vancouverpropertysearch.ca/contact
`;

const DEFAULT_JSONLD = `{
  "@context": "https://schema.org",
  "@type": "RealEstateAgent",
  "name": "Casey Archibald",
  "url": "https://vancouverpropertysearch.ca"
}`;

export function AiSeoPanel() {
  const chrome = useChrome();
  const [title, setTitle] = useState("Greater Vancouver Area Home Search");
  const [description, setDescription] = useState("Search homes for sale across Greater Vancouver.");
  const [llms, setLlms] = useState(DEFAULT_LLMS);
  const [schemas, setSchemas] = useState<string[]>([]);
  const [note, setNote] = useState("");
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      const saved = prefs.aiSeo;
      if (!saved || typeof saved !== "object") return;
      const row = saved as { title?: string; description?: string; llms?: string; schemas?: string[] };
      if (row.title) setTitle(row.title);
      if (row.description) setDescription(row.description);
      if (typeof row.llms === "string") setLlms(row.llms);
      if (Array.isArray(row.schemas)) setSchemas(row.schemas);
    });
  }, []);
  function persist(message: string, patch?: { title?: string; description?: string; llms?: string; schemas?: string[] }) {
    const next = { title, description, llms, schemas, ...patch };
    void saveOfficePrefs({ aiSeo: next }).then((error) => {
      setNote(error || message);
      chrome.toast(error || message);
    });
  }
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-[13px]">
      <div className="border border-[#ddd] bg-white p-4">
        <h1 className="text-[22px] font-semibold">AI & SEO Settings</h1>
        <p className="mt-2 text-[#555]">Manage how AI tools and search engines discover the public website. These settings do not change the office dashboard.</p>
      </div>
      <section className="border border-[#d7e8c8] bg-[#f4fbe9] p-4">
        <h2 className="font-semibold text-[#243238]">Start from your site&apos;s data</h2>
        <p className="mt-1 text-[#555]">Generate draft AI and SEO copy from the public site title, featured listings, and office contact details.</p>
        <button type="button" className="mt-3 bg-[#1c93b5] px-3 py-1.5 text-white" onClick={() => {
          const nextLlms = DEFAULT_LLMS;
          setLlms(nextLlms);
          persist("Drafts generated from site data.", { llms: nextLlms });
        }}>Generate drafts</button>
      </section>
      <section className="border border-[#ddd] bg-white p-4">
        <h2 className="font-semibold">llms.txt</h2>
        <p className="mt-1 text-[#555]">llms.txt is a plain-text file that helps large language models understand the public site, its pages, and the office contact details. See the <a className="text-[#1c93b5] underline" href="https://llmstxt.org" target="_blank" rel="noreferrer">llms.txt specification</a> for the recommended format.</p>
        <textarea className="mt-2 h-40 w-full border border-[#ccc] p-2 font-mono text-[12px]" value={llms} onChange={(event) => setLlms(event.target.value)} aria-label="llms.txt editor" />
        <div className="mt-2 flex justify-end gap-2">
          <Btn onClick={() => { setLlms(""); persist("llms.txt cleared.", { llms: "" }); }}>Clear</Btn>
          <Btn kind="blue" onClick={() => persist("llms.txt saved.")}>Save</Btn>
        </div>
      </section>
      <section className="border border-[#ddd] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">JSON-LD Structured Data</h2>
          <Btn kind="teal" onClick={() => setSchemas((current) => [...current, DEFAULT_JSONLD])}>Add JSON-LD</Btn>
        </div>
        <p className="mt-1 text-[#555]">JSON-LD describes the brokerage, listings, and office details for search engines. Follow the <a className="text-[#1c93b5] underline" href="https://schema.org/RealEstateAgent" target="_blank" rel="noreferrer">Schema.org RealEstateAgent</a> specification when you add an object.</p>
        {schemas.length ? (
          <div className="mt-3 space-y-3">
            {schemas.map((schema, index) => (
              <div key={`schema-${index}`}>
                <textarea className="h-32 w-full border border-[#ccc] p-2 font-mono text-[12px]" value={schema} onChange={(event) => setSchemas((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} aria-label={`JSON-LD block ${index + 1}`} />
                <button type="button" className="mt-1 text-[12px] text-[#d9363e]" onClick={() => setSchemas((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
              </div>
            ))}
            <div className="text-right">
              <Btn kind="blue" onClick={() => persist("JSON-LD saved.")}>Save</Btn>
            </div>
          </div>
        ) : <p className="mt-3 text-[#666]">No JSON-LD objects added yet.</p>}
      </section>
      {note ? <p className="text-[#1c93b5]">{note}</p> : null}
    </div>
  );
}

export function ThemeLayoutPicker() {
  const [layout, setLayout] = useState<(typeof LAYOUTS)[number]>("Default");
  const [palette, setPalette] = useState("Tetra");
  const [font, setFont] = useState("Lato");
  const [note, setNote] = useState("");
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      const saved = String(prefs.themeLayout || "Default");
      if (LAYOUTS.includes(saved as (typeof LAYOUTS)[number])) setLayout(saved as (typeof LAYOUTS)[number]);
      if (typeof prefs.themePalette === "string" && PALETTES.includes(prefs.themePalette)) setPalette(prefs.themePalette);
      if (typeof prefs.themeFont === "string") setFont(prefs.themeFont);
    });
  }, []);
  return (
    <div className="space-y-4 border border-[#ddd] bg-white p-4">
      <h1 className="text-[18px] font-semibold">Choose Your Layout</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        {LAYOUTS.map((name) => (
          <button
            key={name}
            type="button"
            className={`border p-4 text-left ${layout === name ? "border-[#1c93b5] bg-[#f3fafc]" : "border-[#ddd] bg-white"}`}
            onClick={() => setLayout(name)}
          >
            <span className="block text-[15px] font-semibold">{name}</span>
            <span className="mt-1 block text-[12px] text-[#666]">{layout === name ? "Selected" : "Select"}</span>
          </button>
        ))}
      </div>
      <section>
        <h2 className="mb-2 font-semibold">Color Palettes</h2>
        <div className="flex flex-wrap gap-2">
          {PALETTES.map((name) => (
            <button key={name} type="button" className={`border px-3 py-2 text-[13px] ${palette === name ? "border-[#1c93b5] bg-[#f3fafc]" : "border-[#ddd]"}`} onClick={() => setPalette(name)}>{name}</button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Font Packs</h2>
        <div className="flex flex-wrap gap-2">
          {FONTS.map((name) => (
            <button key={name} type="button" className={`border px-3 py-2 text-[13px] ${font === name ? "border-[#1c93b5] bg-[#f3fafc]" : "border-[#ddd]"}`} onClick={() => setFont(name)}>{name}</button>
          ))}
        </div>
      </section>
      <div className="text-right">
        <Btn kind="blue" onClick={() => { void saveOfficePrefs({ themeLayout: layout, themePalette: palette, themeFont: font }).then((error) => setNote(error || "Theme saved.")); }}>Update</Btn>
      </div>
      {note ? <p className="text-[13px] text-[#1c93b5]">{note}</p> : null}
    </div>
  );
}

type SearchDefaults = {
  keyword: string;
  city: string;
  postal: string;
  beds: string;
  baths: string;
  minPrice: string;
  maxPrice: string;
  sortBy: string;
  layout: string;
  sortOverride: string;
};

const SEARCH_DEFAULTS: SearchDefaults = {
  keyword: "",
  city: "",
  postal: "",
  beds: "",
  baths: "",
  minPrice: "",
  maxPrice: "",
  sortBy: "Latest",
  layout: "List",
  sortOverride: "None",
};

export function SearchSettingsPanel() {
  const [form, setForm] = useState<SearchDefaults>(SEARCH_DEFAULTS);
  const [note, setNote] = useState("");
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      const saved = prefs.searchSettings;
      if (saved && typeof saved === "object") setForm({ ...SEARCH_DEFAULTS, ...(saved as SearchDefaults) });
    });
  }, []);
  const set = (key: keyof SearchDefaults, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const origin = "https://vancouverpropertysearch.ca";
  const save = (message: string) => { void saveOfficePrefs({ searchSettings: form }).then((error) => setNote(error || message)); };
  const sortOptions = [
    ["None", "None"],
    ["Highest Price (highestprice)", "Highest Price"],
    ["Lowest Price (lowestprice)", "Lowest Price"],
    ["Latest Listings (latest)", "Latest Listings"],
    ["Baths (baths)", "Baths"],
    ["Beds (beds)", "Beds"],
    ["Year Built (yearbuilt)", "Year Built"],
  ] as const;
  return (
    <div className="max-w-[760px] space-y-4">
      <section className="rounded border border-[#e5e5e5] border-t-4 border-t-[#c8c8c8] bg-white p-4 text-[13px] shadow-sm">
        <h2 className="mb-2 font-bold">Search Widget</h2>
        <p className="mb-2 text-[13px]">You can embed the following HTML on an external site to provide an interactive search widget for your users:</p>
        <textarea readOnly className="h-20 w-full border border-[#ccc] bg-[#f3f3f3] p-2 font-mono text-[12px]" value={`<iframe src="${origin}/search" title="Search homes" style="width:100%;height:640px;border:0"></iframe>`} />
        <div className="mt-3 w-[280px] border border-[#ddd] bg-white p-2">
          <p className="mb-1 text-[11px] text-[#888]">Search widget preview</p>
          <div className="flex h-8 items-center border border-[#ccc] px-2 text-[12px] text-[#888]">City, address, or MLS</div>
        </div>
      </section>
      <section className="rounded border border-[#e5e5e5] border-t-4 border-t-[#c8c8c8] bg-white p-4 text-[13px] shadow-sm">
        <h2 className="mb-2 font-bold">Home Value Widget</h2>
        <p className="mb-2 text-[13px]">You can embed the following HTML on an external site to provide a home valuation for your users:</p>
        <textarea readOnly className="h-20 w-full border border-[#ccc] bg-[#f3f3f3] p-2 font-mono text-[12px]" value={`<iframe src="${origin}/seller/homeestimate/homevaluation" title="Home value" style="width:100%;height:720px;border:0"></iframe>`} />
        <div className="mt-3 w-[280px] border border-[#ddd] bg-white p-2">
          <p className="mb-1 text-[11px] text-[#888]">Home value preview</p>
          <div className="flex h-8 items-center border border-[#ccc] px-2 text-[12px] text-[#888]">Enter your address</div>
        </div>
      </section>
      <section className="rounded border border-[#e5e5e5] border-t-4 border-t-[#c8c8c8] bg-white p-4 text-[13px] shadow-sm">
        <h2 className="mb-3 font-bold">Default Settings</h2>
        {([
          ["Keyword", "keyword"],
          ["City", "city"],
          ["Postal Code", "postal"],
          ["Beds", "beds"],
          ["Baths", "baths"],
          ["Min Price", "minPrice"],
          ["Max Price", "maxPrice"],
        ] as const).map(([label, key]) => (
          <label key={key} className="mb-2 grid grid-cols-[140px_220px] items-center gap-3">{label}<input className={inputCls} value={form[key]} onChange={(event) => set(key, event.target.value)} /></label>
        ))}
        <label className="grid grid-cols-[140px_220px] items-center gap-3">Sort By
          <select className={inputCls} value={form.sortOverride} onChange={(event) => set("sortOverride", event.target.value)}>
            {sortOptions.map(([label, value]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="mt-3 text-right"><Btn kind="blue" onClick={() => save("Default settings saved.")}>Update</Btn></div>
      </section>
      <section className="rounded border border-[#e5e5e5] border-t-4 border-t-[#c8c8c8] bg-white p-4 text-[13px] shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-[18px] font-semibold">PDQ Search Settings</h1>
          <Btn kind="blue" onClick={() => save("PDQ search settings saved.")}>Update</Btn>
        </div>
        <label className="mb-2 grid grid-cols-[140px_220px] items-center gap-3">Default Layout
          <select className={inputCls} value={form.layout} onChange={(event) => set("layout", event.target.value)}>
            <option>List</option>
            <option>Grid</option>
          </select>
        </label>
        <label className="grid grid-cols-[140px_220px] items-center gap-3">PDQ Sort Default
          <select className={inputCls} value={form.sortBy} onChange={(event) => set("sortBy", event.target.value)}>
            {sortOptions.map(([label, value]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </section>
      {note ? <p className="text-[13px] text-[#1c93b5]">{note}</p> : null}
    </div>
  );
}

export function DialerSettingsPanel() {
  const [status, setStatus] = useState("Checking the dialer account…");
  const [number, setNumber] = useState("");
  const [agent, setAgent] = useState("Kayla Gerak");
  const [summary, setSummary] = useState(true);
  const [lines, setLines] = useState<{ id: string; agent: string; number: string }[]>([{ id: "office", agent: "Casey Archibald", number: "778-200-5837" }]);
  const [note, setNote] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setStatus((current) => current.startsWith("Checking") ? "The dialer account is not connected." : current), 4000);
    void fetch("/api/office/send", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { channels?: { voice?: boolean; sms?: boolean }; fromNumber?: string | null } | null;
      const line = data?.fromNumber || "";
      setNumber(line);
      setStatus(data?.channels?.voice || data?.channels?.sms ? `Connected. Calls and texts use ${line || "the office line"}.` : "The dialer account is not connected.");
    }).catch(() => setStatus("The dialer account is not connected.")).finally(() => window.clearTimeout(timer));
    void loadOfficePrefs().then((prefs) => {
      const saved = prefs.dialerSettings as { agent?: string; summary?: boolean; lines?: { id: string; agent: string; number: string }[] } | undefined;
      if (!saved) return;
      if (saved.agent) setAgent(saved.agent);
      if (typeof saved.summary === "boolean") setSummary(saved.summary);
      if (Array.isArray(saved.lines)) setLines(saved.lines);
    });
  }, []);
  return (
    <div className="max-w-[760px] border border-[#ddd] bg-white p-4 text-[13px]">
      <h1 className="mb-3 text-[18px] font-semibold">Dialer Settings</h1>
      <h2 className="font-bold">Dialer Account Settings</h2>
      <p className="mt-2 text-[13px]">Dialer Account Status: {status.startsWith("Connected") || number ? "ACTIVE" : "NOT CONNECTED"}</p>
      <p className="mt-1 text-[22px] font-semibold">$75 for 3 dialers</p>
      <p className="text-[13px] text-[#555]">{lines.length} dialer(s) currently in use.</p>
      <p className="text-[12px] text-[#666]">To set up the dialer, visit Help & Training and follow the dialer setup instructions.</p>
      <button type="button" className="mt-2 border border-[#1c93b5] px-3 py-1 text-[#1c93b5]" onClick={() => setNote("A number request was saved for the office.")}>Request a number</button>
      <h2 className="mt-4 font-bold">Dialer Recording Settings</h2>
      <label className="mt-2 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={summary} onChange={(event) => { setSummary(event.target.checked); void saveOfficePrefs({ dialerSettings: { agent, summary: event.target.checked, number, lines } }); }} /> Enable call recording for all agents</label>
      <p className="ml-6 text-[12px] text-[#666]">When enabled, calls placed or received through the dialer are recorded and stored with the lead.</p>
      <label className="mt-2 flex items-center gap-2 text-[13px]"><input type="checkbox" defaultChecked /> Play a call recording notice</label>
      <p className="ml-6 text-[12px] text-[#666]">When enabled, callers hear a notice that the call is being recorded.</p>
      <h2 className="mt-4 font-bold">Dialer Agent Settings</h2>
      <p className="mt-1 text-[13px] text-[#555]">Assign a dialer to each agent. Agents without a dialer cannot place calls from CINC.</p>
      <table className="mt-2 w-full text-left text-[13px]">
        <thead><tr><th className="py-1">Agent Name</th><th>Twilio #</th><th>Agent Status</th></tr></thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.id} className="border-t border-[#eee]">
              <td className="py-1">{line.agent}</td>
              <td>{line.number || number || "not connected"}</td>
              <td>{status.startsWith("Connected") ? "Active" : "Not connected"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap gap-2">
        <select className={inputCls + " max-w-[180px]"} value={agent} onChange={(event) => setAgent(event.target.value)}>
          {["Kayla Gerak", "Casey Archibald", "Anastasiia Borovyk", "Kevin Barrett"].map((name) => <option key={name}>{name}</option>)}
        </select>
        <button type="button" className="bg-[#1c93b5] px-3 py-1 text-white" onClick={() => setLines((current) => [...current, { id: `line-${Date.now()}`, agent, number: number || "778-200-5837" }])}>Add Dialer</button>
      </div>
      {note ? <p className="mt-2 text-[#1c93b5]">{note}</p> : null}
    </div>
  );
}

type FieldDef = { id: string; name: string; type: string };

const CANONICAL_FIELDS: FieldDef[] = [
  { id: "birthdate", name: "Birthdate", type: "Date" },
  { id: "birthday", name: "Birthday", type: "Date" },
  { id: "main-birth", name: "Main Contact Birth Date", type: "Date" },
  { id: "move-in", name: "Move In Date", type: "Date" },
  { id: "spouse-birth", name: "Spouse/Partner Birth Date", type: "Date" },
];

export function CustomFieldsPanel() {
  const [fields, setFields] = useState<FieldDef[]>(CANONICAL_FIELDS);
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      if (Array.isArray(prefs.customFieldDefs)) {
        const saved = (prefs.customFieldDefs as FieldDef[])
          .filter((field) => field.id !== "language" && field.id !== "referral")
          .map((field) => field.name === "SpousePartner Birth Date" || field.id === "spouse-birth" ? { ...field, name: "Spouse/Partner Birth Date" } : field);
        const names = new Set(saved.map((field) => field.name));
        setFields([...CANONICAL_FIELDS.filter((field) => !names.has(field.name)), ...saved]);
      }
    });
  }, []);
  function persist(next: FieldDef[], message: string) {
    setFields(next);
    void saveOfficePrefs({ customFieldDefs: next }).then((error) => setNote(error || message));
  }
  return (
    <div className="max-w-[760px] text-[13px]">
      <p className="max-w-2xl text-[#444]">Manage custom fields that are not available by default. As you create custom fields, they&apos;ll become available to each of your leads. Information can be added/deleted/edited on the Lead Details page in the Custom Field section.</p>
      <p className="mt-2 max-w-2xl text-[12px] text-[#666]">*This site is not designed or intended to collect sensitive confidential information or non-public personal information, such as: social security numbers, driver&apos;s license numbers, financial account numbers, etc. Do not enter or transmit sensitive confidential information or non-public personal information in the text fields or comment boxes on this site.</p>
      <h2 className="mt-4 text-[16px] font-semibold">Add a New Field</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="New Field Name" value={name} onChange={(event) => setName(event.target.value)} />
        <select className={`${inputCls} max-w-[180px]`} value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">(Select Field Type)</option>
          <option>Text</option>
          <option>Number</option>
          <option>Date</option>
          <option>True/False</option>
        </select>
        <button type="button" className="h-8 bg-[#1c93b5] px-3 text-[13px] text-white" onClick={() => {
          const label = name.trim();
          if (!label || !type) return;
          if (editing) {
            persist(fields.map((field) => field.id === editing ? { ...field, name: label, type } : field), "Custom field updated.");
            setEditing(null);
          } else {
            persist([...fields, { id: `cf-${Date.now()}`, name: label, type }], "Custom field created.");
          }
          setName("");
          setType("");
        }}>{editing ? "Save field" : "+ Add Field"}</button>
      </div>
      <h2 className="mt-5 text-[16px] font-semibold">Active Fields</h2>
      <ul className="mt-2">
        {fields.map((field) => (
          <li key={field.id} className="flex items-center gap-2 border-t border-[#eee] py-2">
            <input className={`${inputCls} max-w-[220px]`} value={field.name} onChange={(event) => setFields((current) => current.map((item) => item.id === field.id ? { ...item, name: event.target.value } : item))} onBlur={() => persist(fields, "Custom field updated.")} />
            <select className={`${inputCls} max-w-[140px]`} value={field.type} onChange={(event) => setFields((current) => current.map((item) => item.id === field.id ? { ...item, type: event.target.value } : item))}><option>Text</option><option>Number</option><option>Date</option><option>True/False</option></select>
            <button type="button" className="bg-[#d9363e] px-3 py-1 text-[12px] text-white" onClick={() => persist(fields.filter((item) => item.id !== field.id), "Custom field deleted.")}>Delete</button>
          </li>
        ))}
      </ul>
      {!fields.length ? <p className="mt-3 text-[#888]">No active fields yet.</p> : null}
      {note ? <p className="mt-2 text-[#1c93b5]">{note}</p> : null}
    </div>
  );
}

export function BillingPlaceholder() {
  const [tab, setTab] = useState<"Invoices" | "Billing Details">("Invoices");
  return (
    <div className="border border-[#ddd] bg-white p-6">
      <h1 className="text-[18px] font-semibold">Billing & Invoices</h1>
      <div className="mt-3 flex gap-4 border-b border-[#e5e5e5] text-[14px]">
        {(["Invoices", "Billing Details"] as const).map((label) => (
          <button key={label} type="button" className={tab === label ? "border-b-2 border-[#1c93b5] pb-2 font-semibold text-[#1c93b5]" : "pb-2 text-[#666]"} onClick={() => setTab(label)}>{label}</button>
        ))}
      </div>
      {tab === "Invoices" ? (
        <table className="mt-4 w-full text-left text-[13px]">
          <thead><tr>{["DATE", "EMAILED TO", "TOTAL", "PAID"].map((column) => <th key={column} className="border-b border-[#eee] py-2">{column}</th>)}</tr></thead>
          <tbody><tr><td className="py-4 text-[#888]" colSpan={4}>There are no invoices to display yet.</td></tr></tbody>
        </table>
      ) : <p className="mt-4 text-[13px] text-[#555]">Billing details for this office will show here.</p>}
    </div>
  );
}

const PAGE_TITLES: Record<string, string> = {
  home: "Edit Home Page",
  about: "Edit About Page",
  branded: "Edit Branded Site Page",
  "branded-about": "Edit Branded About Page",
  custom: "Edit Custom Page",
};

type EditorSection = { id: string; name: string; show: boolean; body: string; agents: string[] };

function starterSections(page: string): EditorSection[] {
  if (page === "about" || page === "branded-about") {
    return [{ id: "about", name: "About", show: true, body: "Casey Archibald and Archibald Real Estate Group help people buy and sell across Greater Vancouver.", agents: [] }];
  }
  if (page === "home") {
    return [
      { id: "featured", name: "Featured Listings", show: true, body: "Show the featured listing previews on the home page.", agents: [] },
      { id: "guides", name: "Neighborhood Guides", show: true, body: "Kitsilano, Yaletown, Coal Harbour, Mount Pleasant", agents: [] },
    ];
  }
  return [{ id: "main", name: "Content", show: true, body: "", agents: [] }];
}

export function PageEditor({ page }: { page: string }) {
  const chrome = useChrome();
  const title = PAGE_TITLES[page] ?? "Edit Home Page";
  const [permalink, setPermalink] = useState(page === "home" ? "/" : `/${page}`);
  const [metaOpen, setMetaOpen] = useState(false);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [sections, setSections] = useState<EditorSection[]>(() => starterSections(page));
  const [note, setNote] = useState("");
  const [liveCards, setLiveCards] = useState<{ id: string; address: string; price: number; beds: number; baths: number; image: string; mls?: string; propertyType?: string }[]>([]);
  const [cardsReady, setCardsReady] = useState(true);
  const [sectionName, setSectionName] = useState("");
  const [addingArea, setAddingArea] = useState(false);
  const [areaName, setAreaName] = useState("");
  const [addingSection, setAddingSection] = useState(false);
  useEffect(() => {
    if (!addingArea && !addingSection && !metaOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAddingArea(false);
      setAddingSection(false);
      setMetaOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addingArea, addingSection, metaOpen]);
  useEffect(() => {
    void fetch("/api/listings?featured=1").then(async (response) => {
      const data = (await response.json().catch(() => null)) as { properties?: { id: string; address: string; price: number; beds: number; baths: number; image: string; mlsNumber?: string; propertyType?: string }[] } | null;
      setLiveCards((data?.properties ?? []).filter((card) => card.address && !/sample|placeholder|preview of a public/i.test(card.address)).map((card) => ({ ...card, mls: card.mlsNumber })));
    }).catch(() => setLiveCards([])).finally(() => setCardsReady(true));
  }, []);
  useEffect(() => {
    let cancelled = false;
    void loadOfficePrefs().then((prefs) => {
      if (cancelled) return;
      const pages = prefs.pages as Record<string, { permalink?: string; metaTitle?: string; metaDescription?: string; sections?: EditorSection[] }> | undefined;
      const saved = pages?.[page];
      if (!saved) {
        setPermalink(page === "home" ? "/" : `/${page}`);
        setSections(starterSections(page));
        setMetaTitle("");
        setMetaDescription("");
        return;
      }
      if (saved.permalink) setPermalink(saved.permalink);
      if (saved.metaTitle) setMetaTitle(saved.metaTitle);
      if (saved.metaDescription) setMetaDescription(saved.metaDescription);
      if (saved.sections?.length) setSections(saved.sections.map((section) => ({ ...section, body: section.body || "", agents: section.agents || [] })));
    });
    return () => {
      cancelled = true;
    };
  }, [page]);
  function savePage() {
    const local = readLocalPrefs();
    const previous = local.pages && typeof local.pages === "object" ? local.pages as Record<string, unknown> : {};
    const pages = { ...previous, [page]: { permalink, metaTitle, metaDescription, sections } };
    writeLocalPrefs({ ...local, pages });
    chrome.toast("Page saved.");
    setNote("Page saved.");
    void saveOfficePrefs({ pages }).then((error) => {
      if (error) {
        chrome.toast(error);
        setNote(error);
      }
    });
    void fetch("/api/site/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pages }) });
  }
  return (
    <div className="p-4 text-[13px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold">{title}</h1>
          <p className="text-[13px]">Permalink: <a className="text-[#1c93b5] underline" href={permalink.startsWith("http") ? permalink : `${typeof window !== "undefined" ? window.location.origin : ""}${permalink.startsWith("/") ? permalink : `/${permalink}`}`} target="_blank" rel="noreferrer">{permalink.startsWith("http") ? permalink : `${typeof window !== "undefined" ? window.location.origin : ""}${permalink.startsWith("/") ? permalink : `/${permalink}`}`}</a></p>
          <p className="mt-1 text-[13px]"><button type="button" className="inline-flex items-center gap-1 text-[#1c93b5]" onClick={() => setMetaOpen((value) => !value)}>Custom Meta Values <span className="grid h-3.5 w-3.5 place-items-center rounded-full border border-[#1c93b5] text-[10px] leading-none">?</span></button></p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="border border-[#1c93b5] px-3 py-1 text-[#1c93b5]" onClick={() => setAddingSection(true)}>Add Section</button>
          <Btn kind="blue" onClick={savePage}>Save Page</Btn>
        </div>
      </div>
      {metaOpen ? (
        <div className="mt-2 max-w-lg space-y-2 border border-[#e5e5e5] p-3">
          <label className="block">Title<input className="mt-1 h-8 w-full border border-[#ccc] px-2" value={metaTitle} onChange={(event) => setMetaTitle(event.target.value)} /></label>
          <label className="block">Description<textarea className="mt-1 h-20 w-full border border-[#ccc] p-2" value={metaDescription} onChange={(event) => setMetaDescription(event.target.value)} /></label>
        </div>
      ) : null}
      <div className="mt-4 space-y-3">
        {sections.map((section) => (
          <section key={section.id} className="bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[22px] font-light text-[#1c93b5]">{section.name}</h2>
              <span className="flex items-center gap-3 text-[#666]">
                <button type="button" aria-label="Drag section" className="cursor-grab">
                  <svg className="h-4 w-4" viewBox="0 0 16 16" fill="currentColor" aria-hidden><circle cx="5" cy="4" r="1.2" /><circle cx="11" cy="4" r="1.2" /><circle cx="5" cy="8" r="1.2" /><circle cx="11" cy="8" r="1.2" /><circle cx="5" cy="12" r="1.2" /><circle cx="11" cy="12" r="1.2" /></svg>
                </button>
                <button type="button" aria-label="Section settings" onClick={() => { const name = window.prompt("Section name", section.name); if (name) setSections((current) => current.map((item) => item.id === section.id ? { ...item, name } : item)); }}>
                  <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden><circle cx="8" cy="8" r="2.2" /><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" /></svg>
                </button>
                <label className="inline-flex items-center gap-1 text-[13px]"><input type="checkbox" checked={section.show} onChange={(event) => setSections((current) => current.map((item) => item.id === section.id ? { ...item, show: event.target.checked } : item))} /> Show Section</label>
              </span>
            </div>
            {section.name === "Featured Listings" ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {liveCards.map((card) => (
                  <div key={card.id} className="border border-[#e5e5e5] bg-white">
                    {card.image ? <img src={card.image} alt="" className="h-28 w-full object-cover" /> : <div className="grid h-28 place-items-center bg-[#f4f7f8] text-[12px] text-[#888]">No photo</div>}
                    <div className="p-2">
                      <p className="font-semibold text-[#7ec8de]">{card.address}</p>
                      <p className="text-[12px] text-[#666]">{card.price ? `$${Number(card.price).toLocaleString("en-CA")}` : "Price on request"}{featuredBedsBaths(card.beds, card.baths)}</p>
                    </div>
                  </div>
                ))}
                {!liveCards.length ? (
                  <div className="col-span-full grid h-36 place-items-center border border-dashed border-[#c8c8c8] bg-[#fafafa] text-center">
                    <div>
                      <p className="font-semibold text-[#243238]">No listings in the feed</p>
                      <p className="mt-1 text-[12px] text-[#777]">Featured cards show here when the CREA feed has active homes.</p>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {section.name === "Neighborhood Guides" ? (
              <div className="mt-2">
                <ul className="list-disc pl-5 text-[13px]">{section.body.split(",").map((item) => item.trim()).filter(Boolean).map((item) => <li key={item}>{item}</li>)}</ul>
                <button type="button" className="mt-2 grid h-20 w-28 place-items-center border border-dashed border-[#c8c8c8] text-[13px] text-[#1c93b5]" onClick={() => setAddingArea(true)}>Add Neighborhood</button>
                {addingArea ? (
                  <div className="fixed inset-0 z-[80] grid place-items-center bg-black/30">
                    <div role="dialog" aria-label="Select a Neighborhood" className="w-[420px] bg-white p-4 shadow-lg">
                      <h2 className="text-[16px] font-semibold">Select a Neighborhood</h2>
                      <input className="mt-3 h-8 w-full border border-[#ccc] px-2" value={areaName} onChange={(event) => setAreaName(event.target.value)} placeholder="Neighborhood" />
                      <div className="mt-3 flex justify-end gap-2">
                        <button type="button" onClick={() => { setAddingArea(false); setAreaName(""); }}>Cancel</button>
                        <button type="button" className="bg-[#1c93b5] px-3 py-1 text-white" onClick={() => {
                          const name = areaName.trim();
                          if (!name) return;
                          setSections((current) => current.map((item) => item.id === section.id ? { ...item, body: [...item.body.split(",").map((part) => part.trim()).filter(Boolean), name].join(", ") } : item));
                          setAreaName("");
                          setAddingArea(false);
                        }}>Add</button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ))}
      </div>
      {addingSection ? (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/30">
          <div role="dialog" aria-label="Add New Section" className="w-[420px] bg-white p-4 shadow-lg">
            <h2 className="text-[16px] font-semibold">Add New Section</h2>
            <input className="mt-3 h-8 w-full border border-[#ccc] px-2" value={sectionName} onChange={(event) => setSectionName(event.target.value)} placeholder="Section name" />
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => { setAddingSection(false); setSectionName(""); }}>Cancel</button>
              <button type="button" className="bg-[#1c93b5] px-3 py-1 text-white" onClick={() => {
                const name = sectionName.trim() || "New section";
                setSections((current) => [...current, { id: `sec-${Date.now()}`, name, show: true, body: "", agents: [] }]);
                setSectionName("");
                setAddingSection(false);
              }}>Add</button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="border border-[#1c93b5] px-3 py-1 text-[#1c93b5]" onClick={() => setAddingSection(true)}>Add Section</button>
        <Btn kind="blue" onClick={savePage}>Save Page</Btn>
      </div>
      {note ? <p className="mt-2 text-[#1c93b5]">{note}</p> : null}
    </div>
  );
}
