"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CRM_AGENT, CRM_LEADS } from "@/lib/cinc-crm";
import { CINC_SAVED_TRACKS } from "@/lib/cinc-track-names";
import { ACTIVITY_FILTER_GROUPS, LABEL_GROUPS, OFFICE_ROSTER, REMINDER_TIMING, clockTimes } from "@/lib/cinc-options";
import { CONTACT_RELATIONS, LEAD_SOURCES, MAPPED_SOURCES, TIMEFRAMES } from "@/lib/cinc-lists";
import type { OfficeSettings } from "@/lib/office-settings";
import { leadVisibleTo } from "@/lib/office-access";
import { accountVerified, leadSide, validEmail } from "@/lib/lead-signals";
import { officeLeadSource } from "@/lib/lead-intake";
import { LEAD_SOURCE_LABEL, useLeads, type Lead } from "@/lib/leads";
import { DialerPanel } from "./dialer-panel";
import { LeadSearches } from "./lead-searches";
import { LabelManager, useLabelCatalog } from "./label-manager";
import { useOfficeSession } from "./office-session";
import { useChrome } from "./chrome-context";
import { hashPath, hashSearch } from "@/lib/office-list";
import { go, href, type LeadTab } from "./route";
import { nowLabel, uid, useCinc, type Assign } from "./store";
import { loadOfficePrefs } from "./office-prefs";
import { Btn, Caret, checkCls, Field, IconClose, IconExpand, IconNext, IconPrev, inputCls, Menu, ModalFrame, useComposer } from "./ui";

const LEAD_COLUMNS = ["Name/Info", "+", "Pipeline", "Registered", "Price/City", "Timeframe", "Last Login", "Last Touch", "Next Reminder", "Activity", "Assigned To"];

type LeadViewSnapshot = { name: string; stage: string; agent: string; type: string; checks: string[]; q: string };

function readLeadViews(): LeadViewSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem("gvhs-lead-views") || "[]") as LeadViewSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const PIPELINES = [
  "New Lead",
  "Attempted Contact",
  "Contacted",
  "Appt Set",
  "Appt Met",
  "Active Client",
  "Pending Client",
  "Past Client",
  "No Stage Set",
];

const TEAM = [
  "Unassigned",
  "Anastasiia Borovyk",
  "Ann-Marie Copping",
  "Casey Archibald",
  "Cassie Kang",
  "Chantel Machnik",
  "Denisse Moran",
  "Doris Stratoberdha",
  "Kayla Gerak",
  "Kevin Barrett",
  "Routing Engine",
];

const LISTING_AGENTS = ["Unassigned", "Casey Archibald", "Routing Engine"];

const CINC_FILTERS = [
  "•P1 - Call Now!",
  "•P2 - Call Again",
  "•P3 - Call Active",
  "F1 - Call Today",
  "F2 - Email Today",
  "F3 - Do Today",
  "Needs Reminder",
];

const CUSTOM_FILTERS = [
  "*3. •P1 - Call New Leads",
  "*4. •P2 - Call New Again",
  "*5. •P3 - Call Active",
  "1. F4- DANGER",
  "2. F1- Follow Up Today",
  "HOT & Ready!!",
  "HOT LEADS",
  "ISA",
  "Kayla - First 12",
  "Kayla - Overdue",
  "Kayla - Remove",
  "POND-",
  "REW",
  "Step 5",
  "Step 6",
];

const FILTER_CHECKS = [
  "Assigned Agent",
  "Contact Validity",
  "Lead Type",
  "RealVerified Lead",
  "Registration Date",
  "Source",
];

const FILTER_ALL = [
  "Assigned Agent",
  "Appointment",
  "AutoTracks",
  "Average Price",
  "Contact Validity",
  "Deal",
  "Email Activity",
  "Etta App",
  "Favorite City",
  "First Time Buyer",
  "House to Sell",
  "Keyword",
  "Last Login Date",
  "Last Touch Date",
  "Lead Engagement",
  "Lead Type",
  "Login Count",
  "Median Price",
  "Next Reminder Date",
  "Prequalified",
  "PROLINC Leads",
  "Property Alerts",
  "Property Inquiries",
  "Property Views",
  "RealVerified Lead",
  "Registration Date",
  "Sign in Alert",
  "Source",
  "Status",
  "Subscription",
  "Terms of Use",
  "Timeframe",
];

const LABEL_COLORS: Record<string, string> = {
  H: "#e36a9a",
  N: "#e39b2b",
  R: "#5b7cfa",
  B: "#2e9e5b",
  S: "#8e5bd6",
};

type Row = {
  id: string;
  origin: "crm" | "site";
  name: string;
  email: string;
  phone: string;
  phoneValid: boolean;
  verified: boolean;
  score: number;
  type: string;
  pipeline: string;
  registered: string;
  source: string;
  price: string;
  city: string;
  timeframe: string;
  lastLogin: string;
  logins: number;
  lastTouch: string;
  touchCount?: number;
  reminderCount?: number;
  nextReminder: string;
  nextReminderId?: string;
  nextReminderTitle?: string;
  registeredAt: number;
  overdue: boolean;
  emailValid: boolean;
  views: number;
  saved: number;
  fav: number;
  inq: number;
  assigned: Assign;
  assignedUserId?: string | null;
  partnerUserId?: string | null;
  trashed?: boolean;
};

function digits(phone: string) {
  return phone.replace(/\D/g, "").length >= 10;
}

function friendlyWhen(at: string) {
  if (!at.includes("T")) return at;
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return at;
  const hour = date.getHours();
  const h12 = hour % 12 || 12;
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()} at ${h12}:${min} ${hour >= 12 ? "PM" : "AM"}`;
}

function ago(iso: string) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} Minute${mins === 1 ? "" : "s"} Ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} Hour${hours === 1 ? "" : "s"} Ago`;
  const days = Math.round(hours / 24);
  return `${days} Day${days === 1 ? "" : "s"} Ago`;
}

function tidyTime(value: string) {
  return value.replace(/\b1 hours\b/g, "1 hour").replace(/\b1 days\b/g, "1 day");
}

function scoreBadge(score: number) {
  if (!score) return 0;
  return score <= 5 ? Math.round(score * 20) : Math.round(score);
}

const CRM_PIPE: Record<string, string> = {
  New: "New Lead",
  Attempted: "Attempted Contact",
  Contacted: "Contacted",
  Showing: "Appt Set",
  Nurture: "Active Client",
  Closed: "Past Client",
};

const SITE_PIPE: Record<string, string> = {
  new: "New Lead",
  contacted: "Contacted",
  showing: "Appt Set",
  nurture: "Active Client",
  closed: "Past Client",
};

function siteRow(lead: Lead): Row {
  return {
    id: lead.id,
    origin: "site",
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    phoneValid: digits(lead.phone),
    emailValid: validEmail(lead.email),
    verified: accountVerified(lead.source),
    score: 0,
    type: leadSide(lead),
    pipeline: SITE_PIPE[lead.status] ?? "New Lead",
    registered: ago(lead.createdAt),
    registeredAt: new Date(lead.createdAt).getTime() || 0,
    source: lead.notes.startsWith("Added by an agent")
      ? "-"
      : [
          officeLeadSource(lead.source, lead.attribution),
          lead.attribution?.device === "mobile" ? "Mobile" : lead.attribution?.device === "desktop" ? "Desktop" : "",
          lead.attribution?.firstTimeBuyer ? "First-time buyer" : "",
          lead.attribution?.preApproved ? "Pre-approved" : "",
        ].filter(Boolean).join(" · ") || "-",
    price: lead.propertyAddress ? "Inquiry" : "n/a",
    city: lead.searchLabel || (lead.propertyAddress ? "Inquiry" : "n/a"),
    timeframe: lead.attribution?.timeframe || "n/a",
    lastLogin: ago(lead.updatedAt || lead.createdAt),
    logins: Math.max(1, lead.activity.filter((item) => /login|sign/i.test(item.title)).length),
    lastTouch: lead.activity[0]?.title || "Registration",
    touchCount: Math.max(1, lead.activity.length),
    reminderCount: lead.tasks.length,
    nextReminder: lead.tasks.find((task) => !task.done)?.due || "n/a",
    nextReminderId: lead.tasks.find((task) => !task.done)?.id,
    nextReminderTitle: lead.tasks.find((task) => !task.done)?.title,
    overdue: false,
    views: lead.viewedProperties?.length || 0,
    saved: lead.savedSearches?.length || 0,
    fav: lead.activity.filter((item) => /favou?rite/i.test(item.title)).length,
    inq: lead.source === "ask_question" || lead.source === "showing_request" ? 1 : 0,
    assigned: {
      agent: lead.assignedTo || CRM_AGENT.name,
      partner: lead.partnerName || "Unassigned",
      listing: lead.listingAgent || "Unassigned",
    },
    assignedUserId: lead.assignedUserId,
    partnerUserId: lead.partnerUserId,
    trashed: Boolean(lead.trashed),
  };
}

function listPrice(value: string): string {
  const amount = Number(String(value).replace(/[^0-9.]/g, ""));
  if (!amount) return "n/a";
  if (amount >= 1_000_000) return `$ ${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 1000) return `$ ${Math.round(amount / 1000)}k`;
  return `$ ${amount}`;
}

function crmRows(): Row[] {
  return CRM_LEADS.map((lead) => ({
    id: lead.id,
    origin: "crm",
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    phoneValid: digits(lead.phone),
    emailValid: validEmail(lead.email),
    verified: Boolean(lead.verified),
    score: lead.rating,
    type: lead.type,
    pipeline: CRM_PIPE[lead.pipeline] ?? "New Lead",
    registered: lead.registeredAgo,
    registeredAt: 0,
    source: lead.source,
    price: lead.price,
    city: lead.city,
    timeframe: lead.timeframe,
    lastLogin: lead.lastLogin,
    logins: lead.logins,
    lastTouch: lead.lastTouch,
    touchCount: lead.views + lead.inq,
    reminderCount: lead.nextReminder && lead.nextReminder !== "n/a" ? 1 : 0,
    nextReminder: lead.nextReminder,
    nextReminderTitle: lead.nextReminder,
    overdue: Boolean(lead.reminderOverdue),
    views: lead.views,
    saved: lead.saved,
    fav: lead.fav,
    inq: lead.inq,
    assigned: {
      agent: lead.assignedTo === "UNASSIGNED" ? "Unassigned" : lead.assignedTo,
      partner: "Unassigned",
      listing: "Unassigned",
    },
  }));
}

function applyNamedFilter(row: Row, name: string, index: number) {
  const text = name.toLowerCase();
  if (text.includes("p1") || text.includes("call now") || text.includes("call new")) return row.pipeline === "New Lead";
  if (text.includes("p2") || text.includes("call again")) return row.pipeline === "Attempted Contact";
  if (text.includes("p3") || text.includes("call active")) return row.pipeline === "Contacted" || row.pipeline === "Active Client";
  if (text.includes("danger") || text.includes("overdue")) return row.overdue;
  if (text.includes("follow up") || text.includes("call today") || text.includes("do today")) return row.overdue || row.nextReminder === "Today";
  if (text.includes("email today")) return Boolean(row.email);
  if (text.includes("needs reminder")) return row.nextReminder !== "n/a";
  if (text.includes("hot")) return row.score >= 4;
  if (text === "isa" || text.includes("rew") || text.includes("referral")) return row.source.toLowerCase().includes("referral") || row.source.toLowerCase().includes("isa");
  if (text.includes("first 12")) return index < 12;
  if (text.includes("remove")) return false;
  if (text.includes("pond")) return row.assigned.agent === "Unassigned";
  if (text.includes("step 5")) return row.type === "Seller";
  if (text.includes("step 6")) return row.type === "Buyer";
  return true;
}

function pipeColor(stage: string) {
  if (stage === "Contacted") return "border-[#2e9e5b] text-[#2e9e5b]";
  if (stage === "Attempted Contact") return "border-[#e39b2b] text-[#c47d12]";
  if (stage === "New Lead") return "border-[#d9363e] text-[#d9363e]";
  if (stage === "Past Client" || stage === "No Stage Set") return "border-[#bbb] text-[#777]";
  return "border-[#1c93b5] text-[#1c93b5]";
}

function LeadSources() {
  const { leads } = useLeads();
  const chrome = useChrome();
  const [settings, setSettings] = useState<OfficeSettings | null>(null);
  const [name, setName] = useState("");
  useEffect(() => {
    void fetch("/api/office/settings", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { settings?: OfficeSettings } | null;
      if (data?.settings) setSettings(data.settings);
    });
  }, []);
  async function persist(next: OfficeSettings, message: string) {
    const response = await fetch("/api/office/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
    if (!response.ok) { chrome.toast("Could not save lead sources."); return; }
    setSettings(next);
    chrome.toast(message);
  }
  if (!settings) return <p className="p-4 text-[13px]">Loading lead sources…</p>;
  const created = [...MAPPED_SOURCES, ...settings.customSources.filter((item) => !MAPPED_SOURCES.includes(item as (typeof MAPPED_SOURCES)[number]))];
  const counts = new Map<string, number>();
  for (const lead of leads) counts.set(lead.source, (counts.get(lead.source) ?? 0) + 1);
  return (
    <div className="p-4 text-[13px]">
      <h1 className="mb-3 text-[16px] font-bold">Edit Lead Sources</h1>
      <form className="mb-4 flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        const value = name.trim();
        if (!value) return;
        void persist({ ...settings, customSources: [...settings.customSources, value] }, "Source created.");
        setName("");
      }}>
        <input className={inputCls} placeholder="Create a Source" value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="bg-[#1c93b5] px-3 text-white">Create</button>
      </form>
      <p className="mb-1 font-semibold">Remove Created Sources</p>
      <ul className="mb-4">
        {created.map((item) => (
          <li key={item} className="flex items-center gap-2 py-1">
            {item}
            {settings.customSources.includes(item) ? <button type="button" className="text-[#d9363e]" aria-label={`Delete ${item}`} onClick={() => void persist({ ...settings, customSources: settings.customSources.filter((source) => source !== item) }, "Source removed.")}>🗑</button> : null}
          </li>
        ))}
      </ul>
      <p className="mb-1 font-semibold">Map Manual Lead Sources</p>
      <table className="w-full bg-white text-left">
        <thead className="bg-[#f6f6f6] text-[11px] uppercase"><tr><th className="px-2 py-1">Source Name</th><th>Number of Leads</th><th>Map To</th><th>Actions</th></tr></thead>
        <tbody>
          {LEAD_SOURCES.filter((item) => item !== "(Select a Source)").map((source) => (
            <tr key={source} className="border-t border-[#eee]">
              <td className="px-2 py-1">{source}</td>
              <td>{leads.filter((lead) => String(LEAD_SOURCE_LABEL[lead.source]) === String(source)).length}</td>
              <td>
                <select className="border border-[#ccc] px-1" value={settings.sourceMap[source] || "--No Mapping--"} onChange={(event) => setSettings({ ...settings, sourceMap: { ...settings.sourceMap, [source]: event.target.value } })}>
                  <option>--No Mapping--</option>
                  {MAPPED_SOURCES.map((item) => <option key={item}>{item}</option>)}
                </select>
              </td>
              <td><button type="button" className="bg-[#1c93b5] px-2 py-1 text-white" onClick={() => void persist(settings, "Mapping updated.")}>Update</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LeadConsent({ onClose, onYes }: { onClose: () => void; onYes: () => void }) {
  return (
    <ModalFrame title="Lead Consent Confirmation" onClose={onClose} width="max-w-[640px]">
      <p className="text-[14px] leading-6 text-[#333]">Manual leads must have provided consent to be contacted by the office. The agent must retain a record of that consent before this lead is added.</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="h-9 min-w-[88px] bg-[#333] px-4 text-[13px] text-white" onClick={onClose}>No</button>
        <button type="button" className="h-9 min-w-[88px] bg-[#1c93b5] px-4 text-[13px] text-white" onClick={onYes}>Yes</button>
      </div>
    </ModalFrame>
  );
}

function ExportLeadsModal({ count, email: initialEmail, onClose, onSave }: { count: number; email?: string; onClose: () => void; onSave: (email: string) => void }) {
  const [email, setEmail] = useState(initialEmail || "");
  return (
    <ModalFrame title="Export Leads" onClose={onClose}>
      <Field label="Send to email"><input className={inputCls} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="office@example.com" /></Field>
      <p className="text-[13px] text-[#555]">{count} total lead{count === 1 ? "" : "s"} to be exported.</p>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => onSave(email.trim())}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function LeadImport({ onClose }: { onClose: () => void }) {
  const { add } = useLeads();
  const chrome = useChrome();
  const [rows, setRows] = useState<{ name: string; email: string; at: string }[]>([]);
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="text-[18px] font-semibold">Lead Imports</h1>
        <button type="button" className="bg-[#1c93b5] px-3 py-1 text-[13px] text-white" onClick={() => chrome.openModal(
          <ModalFrame title="New Import" onClose={chrome.closeModal}>
            <p className="mb-2 text-[13px] text-[#555]">Upload a CSV with name, email, and phone columns. Nothing is emailed.</p>
            <input type="file" accept=".csv,text/csv" onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
              const body = lines[0]?.toLowerCase().includes("email") ? lines.slice(1) : lines;
              const added: { name: string; email: string; at: string }[] = [];
              for (const line of body) {
                const [name, email, phone] = line.split(",").map((part) => part.trim().replace(/^"|"$/g, ""));
                if (!name || !email) continue;
                add({ name, email, phone: phone || "", source: "general", notes: "Imported from a CSV" });
                added.push({ name, email, at: nowLabel() });
              }
              setRows((current) => [...added, ...current]);
              chrome.closeModal();
              chrome.toast(added.length ? `Imported ${added.length} lead${added.length === 1 ? "" : "s"}.` : "That file had no name and email rows.");
            }} />
            <div className="mt-3 text-right"><Btn onClick={chrome.closeModal}>Cancel</Btn></div>
          </ModalFrame>
        )}>New Import +</button>
      </div>
      <button type="button" className="mb-3 text-[13px] text-[#1c93b5]" onClick={onClose}>Back</button>
      <table className="w-full bg-white text-left text-[13px]">
        <thead className="bg-[#f6f6f6] text-[11px] uppercase"><tr>{["Started By", "File Name", "Start Date", "Progress", "Errors", "Actions", "Label"].map((column) => <th key={column} className="px-3 py-2">{column}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((row) => (
            <tr key={`${row.email}-${row.at}`} className="border-t border-[#eee]"><td className="px-3 py-2">Office</td><td>{row.name}</td><td>{row.at}</td><td>Complete</td><td>0</td><td>—</td><td>—</td></tr>
          )) : <tr><td className="px-3 py-6 text-[#888]" colSpan={7}>No imports yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function LeadsView({
  mode,
  leadId,
  tab,
}: {
  mode: "list" | "export" | "history" | "sources" | "import" | "labels";
  leadId?: string;
  tab: LeadTab;
}) {
  const { leads, add, appendActivity } = useLeads();
  const office = useOfficeSession();
  const { state, update } = useCinc();
  useEffect(() => {
    const ids = leads.filter((lead) => lead.trashed).map((lead) => lead.id);
    if (!ids.length) return;
    update((current) => {
      const next = [...new Set([...current.trashed, ...ids])];
      if (next.length === current.trashed.length) return current;
      return { ...current, trashed: next };
    });
  }, [leads, update]);
  const chrome = useChrome();
  const composer = useComposer();
  const [selected, setSelected] = useState<string[]>([]);
  const [cincFilter, setCincFilter] = useState("None");
  const [customFilter, setCustomFilter] = useState("None");
  const [customQuery, setCustomQuery] = useState("");
  const [view, setView] = useState<"Roomy" | "Default" | "Compact">("Default");
  const [onlyMine, setOnlyMine] = useState(false);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState("Registered");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [sortMode, setSortMode] = useState<"value" | "count" | "recent">("value");
  const [leadColumns, setLeadColumns] = useState(LEAD_COLUMNS);
  const [listHydrated, setListHydrated] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [checks, setChecks] = useState<string[]>([]);
  const [drawerAgent, setDrawerAgent] = useState("Any");
  const [drawerType, setDrawerType] = useState("Any");
  const [drawerSource, setDrawerSource] = useState("Any");
  const [drawerValid, setDrawerValid] = useState("Any");
  const [drawerStage, setDrawerStage] = useState("Any");
  const [drawerVerified, setDrawerVerified] = useState("Any");
  const [includeLabels, setIncludeLabels] = useState("");
  const [excludeLabels, setExcludeLabels] = useState("");
  const [mustLabels, setMustLabels] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [lastTab, setLastTab] = useState<LeadTab>("activity");
  useEffect(() => {
    const saved = sessionStorage.getItem("gvhs-lead-tab");
    if (saved === "activity" || saved === "info" || saved === "plans" || saved === "appointments" || saved === "conversations" || saved === "plips") {
      setLastTab(saved);
    }
  }, []);
  useEffect(() => {
    if (!leadId) return;
    sessionStorage.setItem("gvhs-lead-tab", tab);
    setLastTab(tab);
  }, [leadId, tab]);
  const openTab = leadId ? tab : lastTab;
  useEffect(() => {
    const params = new URLSearchParams(hashSearch(window.location.hash));
    const sort = params.get("sort");
    if (sort) setSortKey(sort);
    if (params.get("dir") === "asc") setSortDir(1);
    if (params.get("dir") === "desc") setSortDir(-1);
    const mode = params.get("mode");
    if (mode === "count" || mode === "recent") setSortMode(mode);
    const pageNum = Number(params.get("page"));
    if (pageNum > 0) setPage(pageNum - 1);
    const size = Number(params.get("size"));
    if ([5, 10, 25, 50, 100].includes(size)) setPageSize(size);
    const stage = params.get("f.pipeline");
    if (stage) setDrawerStage(stage);
    const agent = params.get("f.agent");
    if (agent) { setChecks((current) => current.includes("Assigned Agent") ? current : [...current, "Assigned Agent"]); setDrawerAgent(agent); }
    const type = params.get("f.type");
    if (type) { setChecks((current) => current.includes("Lead Type") ? current : [...current, "Lead Type"]); setDrawerType(type); }
    const cols = params.get("cols");
    if (cols) setLeadColumns(cols.split(",").filter((id) => LEAD_COLUMNS.includes(id)));
    const q = params.get("q");
    if (q) chrome.setLeadSearch(q);
    setListHydrated(true);
  }, [chrome.setLeadSearch]);
  useEffect(() => {
    if (!listHydrated) return;
    const path = hashPath(window.location.hash || "#leads");
    if (!path.startsWith("leads")) return;
    const params = new URLSearchParams();
    if (chrome.leadSearch) params.set("q", chrome.leadSearch);
    params.set("sort", sortKey);
    params.set("dir", sortDir === 1 ? "asc" : "desc");
    if (sortMode !== "value") params.set("mode", sortMode);
    if (page > 0) params.set("page", String(page + 1));
    if (pageSize !== 25) params.set("size", String(pageSize));
    if (drawerStage !== "Any") params.set("f.pipeline", drawerStage);
    if (checks.includes("Assigned Agent") && drawerAgent !== "Any") params.set("f.agent", drawerAgent);
    if (checks.includes("Lead Type") && drawerType !== "Any") params.set("f.type", drawerType);
    if (leadColumns.join(",") !== LEAD_COLUMNS.join(",")) params.set("cols", leadColumns.join(","));
    const next = `#${path}?${params.toString()}`;
    if (window.location.hash !== next) window.location.hash = next;
  }, [listHydrated, chrome.leadSearch, sortKey, sortDir, sortMode, page, pageSize, drawerStage, drawerAgent, drawerType, checks, leadColumns]);

  function applySavedFilter(label: string) {
    setCustomFilter(label);
    setPage(0);
    const saved = readLeadViews().find((view) => view.name === label);
    if (!saved) return;
    setDrawerStage(saved.stage);
    setDrawerAgent(saved.agent);
    setDrawerType(saved.type);
    setChecks(saved.checks);
    chrome.setLeadSearch(saved.q);
  }

  function saveLeadView(name: string) {
    const next = [...readLeadViews().filter((view) => view.name !== name), { name, stage: drawerStage, agent: drawerAgent, type: drawerType, checks, q: chrome.leadSearch }];
    localStorage.setItem("gvhs-lead-views", JSON.stringify(next));
    update((current) => ({ ...current, customFilters: current.customFilters.includes(name) ? current.customFilters : [...current.customFilters, name] }));
    setCustomFilter(name);
    chrome.toast("Filter saved.");
  }

  const assignChoices = useMemo(() => {
    const people = office.roster;
    if (!people.length) return { agents: TEAM, partners: TEAM, listing: LISTING_AGENTS };
    const names = (roles: string[]) => ["Unassigned", ...people.filter((user) => roles.includes(user.role)).map((user) => user.name)];
    return {
      agents: [...names(["admin", "broker", "agent", "isa"]), "Routing Engine"],
      partners: names(["lender"]).length > 1 ? names(["lender"]) : ["Unassigned", ...people.map((user) => user.name)],
      listing: names(["admin", "broker", "agent"]),
    };
  }, [office.roster]);

  function saveAssign(id: string, assign: Assign) {
    if (!office.canReassign) {
      chrome.toast("Your role cannot reassign leads.");
      return;
    }
    void fetch("/api/leads/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, agent: assign.agent, partner: assign.partner, listing: assign.listing }),
    }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { agent?: string; routed?: boolean; message?: string } | null;
      if (!response.ok) {
        chrome.toast(data?.message || "That lead was not reassigned.");
        return;
      }
      const next = data?.routed && data.agent ? { ...assign, agent: data.agent } : assign;
      update((current) => ({
        ...current,
        assigned: { ...current.assigned, [id]: next },
        notes: data?.routed ? { ...current.notes, [id]: [...(current.notes[id] ?? []), { id: uid("note"), body: `Routing engine assigned this lead to ${data.agent}.`, at: nowLabel() }] } : current.notes,
        mail: data?.routed ? [{ id: uid("mail"), folder: "inbox" as const, kind: "email" as const, from: "Routing", to: CRM_AGENT.name, subject: `Lead routed to ${data.agent}`, body: `The routing rules assigned this lead to ${data.agent}.`, at: nowLabel(), unread: true }, ...current.mail] : current.mail,
      }));
      chrome.toast(data?.routed ? `Lead routed to ${data.agent}.` : "Assignment saved.");
    });
  }

  const rows = useMemo(() => {
    const merged = [...leads.map(siteRow), ...crmRows()].map((row) => ({
      ...row,
      pipeline: state.pipeline[row.id] ?? row.pipeline,
      score: state.stars[row.id] ?? row.score,
      type: state.leadType[row.id] ?? row.type,
      assigned: state.assigned[row.id] ?? row.assigned,
    }));
    if (!office.ready || !office.user) return [];
    if (office.seesAll) return merged;
    return merged.filter((row) =>
      leadVisibleTo(office.user!, {
        assignedTo: row.assigned.agent,
        assignedUserId: state.assigned[row.id] ? null : row.assignedUserId,
        partnerName: row.assigned.partner,
        partnerUserId: state.assigned[row.id] ? null : row.partnerUserId,
      })
    );
  }, [leads, state.pipeline, state.leadType, state.assigned, state.stars, office.ready, office.user, office.seesAll]);

  const filtered = rows.filter((row, index) => {
    const trashed = state.trashed.includes(row.id) || Boolean(row.trashed);
    if (showTrash ? !trashed : trashed) return false;
    if (onlyMine && office.user && row.assigned.agent !== office.user.name) return false;
    const q = chrome.leadSearch.trim().toLowerCase();
    if (q && !`${row.name} ${row.email} ${row.phone} ${row.city}`.toLowerCase().includes(q)) return false;
    if (cincFilter !== "None" && !applyNamedFilter(row, cincFilter, index)) return false;
    if (customFilter !== "None" && !applyNamedFilter(row, customFilter, index)) return false;
    if (checks.includes("Assigned Agent") && drawerAgent !== "Any" && row.assigned.agent !== drawerAgent) return false;
    if (checks.includes("Lead Type") && drawerType !== "Any" && row.type !== drawerType) return false;
    if (checks.includes("Source") && drawerSource !== "Any" && row.source !== drawerSource) return false;
    if (checks.includes("Contact Validity") && drawerValid === "Valid" && !row.phoneValid) return false;
    if (checks.includes("Contact Validity") && drawerValid === "Invalid" && row.phoneValid) return false;
    if (checks.includes("RealVerified Lead") && drawerVerified === "Verified" && !row.verified) return false;
    if (drawerStage !== "Any" && row.pipeline !== drawerStage) return false;
    const labels = state.labels[row.id] ?? [];
    if (includeLabels && !labels.includes(includeLabels)) return false;
    if (excludeLabels && labels.includes(excludeLabels)) return false;
    if (mustLabels && !mustLabels.split(",").every((part) => labels.includes(part.trim()))) return false;
    return true;
  });
  const sorted = [...filtered].sort((a, b) => {
    const dir = sortDir;
    const cmp = (left: number | string, right: number | string) =>
      typeof left === "number" && typeof right === "number" ? (left - right) * dir : String(left).localeCompare(String(right)) * dir;
    switch (sortKey) {
      case "Name/Info":
        return cmp(a.score, b.score) || a.name.localeCompare(b.name);
      case "Pipeline":
        return cmp(a.pipeline, b.pipeline);
      case "Registered":
        return cmp(a.registeredAt, b.registeredAt);
      case "Price/City":
        return cmp(a.city, b.city);
      case "Timeframe":
        return cmp(a.timeframe, b.timeframe);
      case "Last Login":
        if (sortMode === "count") return cmp(a.logins, b.logins);
        return cmp(a.registeredAt, b.registeredAt);
      case "Last Touch":
        if (sortMode === "count") return cmp(a.touchCount || 0, b.touchCount || 0);
        return cmp(a.lastTouch, b.lastTouch);
      case "Next Reminder":
        if (sortMode === "count") return cmp(a.reminderCount || 0, b.reminderCount || 0);
        return cmp(a.nextReminder === "n/a" ? "zzz" : a.nextReminder, b.nextReminder === "n/a" ? "zzz" : b.nextReminder);
      case "Activity":
        return cmp(a.views + a.saved + a.fav + a.inq, b.views + b.saved + b.fav + b.inq);
      case "Assigned To":
        return cmp(a.assigned.agent, b.assigned.agent);
      default:
        return b.registeredAt - a.registeredAt;
    }
  });

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const slice = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const dirty = cincFilter !== "None" || customFilter !== "None" || checks.length > 0 || drawerStage !== "Any" || Boolean(chrome.leadSearch);
  const open = rows.find((row) => row.id === leadId);

  function downloadLeads(email: string) {
    if (office.ready && !office.canExport) {
      chrome.toast("Your permissions do not include exporting leads.");
      return;
    }
    const header = ["Name", "Email", "Phone", "Pipeline", "Source", "City"];
    const lines = [header.join(","), ...filtered.map((row) => [row.name, row.email, row.phone, row.pipeline, row.source, row.city].join(","))];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "leads.csv";
    link.click();
    URL.revokeObjectURL(url);
    chrome.toast(email ? `Export saved for ${email}.` : "Exported the current lead list.");
    go(href.leads);
  }

  function clearFilters() {
    setCincFilter("None");
    setCustomFilter("None");
    setChecks([]);
    setDrawerStage("Any");
    setDrawerAgent("Any");
    setDrawerType("Any");
    setDrawerSource("Any");
    setDrawerValid("Any");
    setIncludeLabels("");
    setExcludeLabels("");
    setMustLabels("");
    chrome.setLeadSearch("");
  }

  function setPipeline(id: string, stage: string) {
    update((current) => ({ ...current, pipeline: { ...current.pipeline, [id]: stage } }));
  }

  function trash(ids: string[]) {
    if (!office.canDelete) {
      chrome.toast("Your permissions do not include deleting leads.");
      return;
    }
    if (!window.confirm(`Trash ${ids.length} lead${ids.length === 1 ? "" : "s"}?`)) return;
    update((current) => ({ ...current, trashed: [...new Set([...current.trashed, ...ids])] }));
    setSelected([]);
    chrome.toast(`Trashed ${ids.length} lead${ids.length === 1 ? "" : "s"}.`);
  }

  function untrash(ids: string[]) {
    update((current) => ({ ...current, trashed: current.trashed.filter((id) => !ids.includes(id)) }));
    setSelected([]);
    chrome.toast("Restored the selected leads.");
  }

  function log(row: Row, kind: "call" | "text" | "email" | "note", title: string, body?: string, noteKind?: "Call" | "General", pinned?: boolean) {
    if (row.origin === "site" && kind !== "note") {
      appendActivity(row.id, { kind, title, body: visibleActivity(body) });
    }
    if (kind === "note") {
      update((current) => ({
        ...current,
        notes: { ...current.notes, [row.id]: [...(current.notes[row.id] ?? []), { id: uid("note"), body: noteText(body || title), at: nowLabel(), kind: noteKind, pinned: Boolean(pinned), by: office.user?.name || "QA Audit" }] },
      }));
    }
    if (kind === "call" || kind === "text" || kind === "email") {
      update((current) => ({
        ...current,
        calls: [{ id: uid("call"), leadId: row.id, name: row.name, at: nowLabel(), kind, body: body || title }, ...current.calls],
      }));
    }
  }

  async function callLead(row: Row) {
    if (!office.canDial) { chrome.toast("Your permissions do not include calling."); return; }
    const response = await fetch("/api/office/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "voice", to: row.phone, body: `Call ${row.name}` }),
    });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) {
      chrome.toast(data?.message || "Calling is not connected.");
      return;
    }
    log(row, "call", "Call placed", `Twilio is calling ${row.phone}.`);
    chrome.toast(`Twilio is calling ${row.phone}.`);
  }

  function openReminder(row: Row) {
    if (row.origin === "site" && row.nextReminderId) {
      chrome.openModal(
        <ReminderModal
          leadId={row.id}
          reminderId={row.nextReminderId}
          initialTitle={row.nextReminderTitle || "Call"}
          initialDue={row.nextReminder === "n/a" ? "" : row.nextReminder}
          onClose={chrome.closeModal}
        />,
      );
      return;
    }
    chrome.openModal(
      <ModalFrame title="Next reminder" onClose={chrome.closeModal}>
        <p className="text-[14px] font-semibold">{row.nextReminderTitle || "No reminder"}</p>
        <p className="mt-2 text-[13px] text-[#555]">{row.nextReminder === "n/a" ? "This lead has no upcoming reminder." : `Due ${row.nextReminder}`}</p>
        {row.origin === "site" ? (
          <div className="mt-3 text-right">
            <Btn kind="teal" onClick={() => chrome.openModal(<ReminderModal leadId={row.id} onClose={chrome.closeModal} />)}>Add reminder</Btn>
          </div>
        ) : null}
      </ModalFrame>,
    );
  }

  async function sendLead(channel: "email" | "sms", row: Row, value: { to: string; body: string; subject?: string; cc?: string; bcc?: string; attachments?: string[] }) {
    if (channel === "email" && !office.canSendEmail) { chrome.toast("Your permissions do not include email."); return; }
    if (channel === "sms" && !office.canSendText) { chrome.toast("Your permissions do not include text."); return; }
    const response = await fetch("/api/office/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, to: value.to, subject: value.subject, body: value.body }),
    });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    const extra = [value.cc && `Cc ${value.cc}`, value.bcc && `Bcc ${value.bcc}`, value.attachments?.length ? `Attachments: ${value.attachments.join(", ")}` : ""].filter(Boolean).join(" · ");
    const kind = channel === "email" ? "email" : "text";
    if (!response.ok) {
      chrome.toast(data?.message || "That message was not sent. The provider is not connected.");
      return false;
    }
    log(row, kind, channel === "email" ? "Email sent" : "Text sent", [value.body, extra].filter(Boolean).join("\n"));
    chrome.toast(channel === "email" ? "Email sent." : "Text sent.");
    return true;
  }

  function mass(action: string) {
    const chosen = rows.filter((row) => selected.includes(row.id));
    if (!chosen.length && action !== "Untrash Selected Leads") {
      chrome.toast("Select at least one lead first.");
      return;
    }
    if (action === "Send Email to Selected") {
      composer.email(chosen.map((row) => row.email).join(", "), async (sent, value) => {
        if (!sent) {
          chosen.forEach((row) => log(row, "email", "Email draft", value.body));
          chrome.toast("Draft saved.");
          return true;
        }
        const response = await fetch("/api/office/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: "email", to: value.to, subject: value.subject, body: value.body }) });
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        if (!response.ok) { chrome.toast(data?.message || "Email is not connected."); return false; }
        chosen.forEach((row) => log(row, "email", "Email sent", value.body));
        chrome.toast("Email sent.");
        return true;
      });
    } else if (action === "Send Text to Selected") {
      composer.text(chosen.map((row) => row.phone).join(", "), async (value) => {
        const response = await fetch("/api/office/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: "sms", to: value.to, body: value.body }) });
        const data = (await response.json().catch(() => null)) as { message?: string } | null;
        if (!response.ok) { chrome.toast(data?.message || "Texting is not connected."); return false; }
        chosen.forEach((row) => log(row, "text", "Text sent", value.body));
        chrome.toast("Text sent.");
        return true;
      });
    } else if (action === "Apply Label to Selected" || action === "Remove Label from Selected") {
      const removing = action.startsWith("Remove");
      chrome.openModal(
        <LabelModal
          title={action}
          onClose={chrome.closeModal}
          onSave={(label) => {
            update((current) => {
              const labels = { ...current.labels };
              for (const id of selected) {
                const next = new Set(labels[id] ?? []);
                if (removing) next.delete(label);
                else next.add(label.slice(0, 1).toUpperCase());
                labels[id] = [...next];
              }
              return { ...current, labels };
            });
            chrome.closeModal();
            chrome.toast(removing ? "Label removed." : "Label applied.");
          }}
        />,
      );
    } else if (action === "Add Selected to Pipeline") {
      chrome.openModal(
        <ChoiceModal
          title="Add Selected to Pipeline"
          options={PIPELINES}
          onClose={chrome.closeModal}
          onSave={(stage) => {
            selected.forEach((id) => setPipeline(id, stage));
            chrome.closeModal();
            chrome.toast(`Pipeline set to ${stage}.`);
          }}
        />,
      );
    } else if (action === "Set Property Alert Frequency") {
      chrome.openModal(
        <ChoiceModal
          title="Property Alert Frequency"
          options={["Off", "Instant", "Daily", "Weekly", "Monthly"]}
          onClose={chrome.closeModal}
          onSave={(freq) => {
            update((current) => {
              const alertFreq = { ...current.alertFreq };
              selected.forEach((id) => {
                alertFreq[id] = freq;
              });
              return { ...current, alertFreq };
            });
            chrome.closeModal();
            chrome.toast(`Alerts set to ${freq}.`);
          }}
        />,
      );
    } else if (action === "Toggle Sign-In Alert") {
      update((current) => {
        const signInAlert = { ...current.signInAlert };
        selected.forEach((id) => {
          signInAlert[id] = !signInAlert[id];
        });
        return { ...current, signInAlert };
      });
      chrome.toast("Sign-in alert toggled.");
    } else if (action === "Reassign Agents") {
      chrome.openModal(
        <ReassignModal
          agents={assignChoices.agents}
          partners={assignChoices.partners}
          listing={assignChoices.listing}
          onClose={chrome.closeModal}
          onSave={(assign) => {
            selected.forEach((id) => saveAssign(id, assign));
            chrome.closeModal();
            chrome.toast("Agents reassigned.");
          }}
        />,
      );
    } else if (action === "Trash Selected Leads") trash(selected);
    else if (action === "Untrash Selected Leads") untrash(selected.length ? selected : state.trashed);
  }

  const rowPad = view === "Compact" ? "[&>td]:py-1" : view === "Roomy" ? "[&>td]:py-4" : "[&>td]:py-2";

  if (mode === "import") {
    return <LeadImport onClose={() => { go(href.leads); }} />;
  }

  if (mode === "history") {
    return (
      <div className="grid min-h-[50vh] place-items-start bg-black/30 p-8">
        <div className="w-full max-w-3xl bg-white shadow-lg">
          <div className="flex items-center justify-between bg-[#24384a] px-4 py-3 text-white">
            <h2 className="text-[16px] font-semibold">Dialer Campaign History</h2>
            <a href={href.leads} className="text-[20px] text-white" aria-label="Close">×</a>
          </div>
          <div className="p-4">
          <label className="mb-3 block text-[13px]">Agent
            <select className="mt-1 h-8 w-full border border-[#ccc] px-2"><option>All agents</option><option>Casey Archibald</option><option>Kayla Gerak</option></select>
          </label>
          <p className="text-[13px] text-[#666]">Choose an agent to review that dialer campaign history.</p>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "sources") return <LeadSources />;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!office.ready ? <p className="bg-white px-3 py-2 text-[13px] text-[#666]">Checking your access…</p> : null}
      {mode === "export" ? (
        <ExportLeadsModal count={filtered.length} email={office.user?.email} onClose={() => { go(href.leads); }} onSave={downloadLeads} />
      ) : null}
      {mode === "labels" ? <LabelManager onClose={() => { go(href.leads); }} onChange={() => undefined} /> : null}
      <div className="flex min-h-[41px] flex-wrap items-center gap-2 rounded border border-[#e5e5e5] border-t-4 border-t-[#cfcfcf] bg-white px-3 py-2 shadow-sm">
        <span className="inline-flex h-[22px] items-center rounded-[2px] border border-[#ccc] bg-white">
          <input
            className={checkCls}
            type="checkbox"
            checked={slice.length > 0 && slice.every((row) => selected.includes(row.id))}
            onChange={(event) => setSelected(event.target.checked ? slice.map((row) => row.id) : [])}
          />
          <Menu label={<span className="px-1 text-[9px]"><svg className="h-2.5 w-2.5" viewBox="0 0 10 6" aria-hidden><path d="M0 0h10L5 6z" fill="currentColor" /></svg></span>} items={[
            { label: "All on page", onClick: () => setSelected(slice.map((row) => row.id)) },
            { label: "None", onClick: () => setSelected([]) },
          ]} />
        </span>
        <Menu
          label={<span className="inline-flex h-[30px] items-center overflow-hidden rounded border border-[#d9d9d9] bg-white text-[14px] text-[#329bb9] shadow-sm"><span className="px-3">Mass Actions</span><span className="grid h-full w-7 place-items-center border-l border-[#d9d9d9]"><svg className="h-2.5 w-2.5" viewBox="0 0 10 6" aria-hidden><path d="M0 0h10L5 6z" fill="currentColor" /></svg></span></span>}
          items={[
            "Send Email to Selected",
            "Send Text to Selected",
            "Apply Label to Selected",
            "Remove Label from Selected",
            "Add Selected to Pipeline",
            "Set Property Alert Frequency",
            "Toggle Sign-In Alert",
            "Reassign Agents",
            "Trash Selected Leads",
            "Untrash Selected Leads",
          ].map((label) => ({ label, danger: label.startsWith("Trash"), onClick: () => mass(label) }))}
        />
        {(
          <>
            <button type="button" className="h-[22px] rounded-[2px] border border-[#ccc] bg-white px-2 text-[12px] text-[#999] disabled:opacity-50" disabled={!dirty} onClick={clearFilters}>Clear All</button>
            <button type="button" title="Refresh" className="grid h-[22px] w-[22px] place-items-center rounded-full bg-[#1c93b5] text-[12px] text-white" onClick={() => { setPage(0); chrome.toast("Lead list refreshed."); }}><svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M13.2 8A5.2 5.2 0 1 1 11.6 4.3" /><path d="M13.2 2.6v3.2H10" /></svg></button>
            <Menu
              label={<span className="inline-flex h-[22px] w-[150px] items-center justify-between rounded-[2px] border border-[#ccc] bg-white px-2 text-[12px]">CINC Filter: {cincFilter} <Caret /></span>}
              footer="Clear"
              onFooter={() => { setCincFilter("None"); setPage(0); }}
              items={CINC_FILTERS.map((label) => ({ label, onClick: () => { setCincFilter(label); setPage(0); } }))}
            />
            <Menu
              label={<span className="inline-flex h-[22px] w-[170px] items-center justify-between rounded-[2px] border border-[#ccc] bg-white px-2 text-[12px]">Custom Filter: {customFilter} <Caret /></span>}
              footer="Clear"
              onFooter={() => { setCustomFilter("None"); setCustomQuery(""); setPage(0); }}
              items={[...CUSTOM_FILTERS, ...state.customFilters.filter((name) => !/^QA\b|POND$/i.test(name))].filter((option) => option.toLowerCase().includes(customQuery.toLowerCase())).map((label) => ({
                label,
                onClick: () => applySavedFilter(label),
              }))}
            />
            <button type="button" title="Save custom filters" disabled={!dirty} className="grid h-[22px] w-[22px] place-items-center rounded-[2px] border border-[#ccc] bg-white text-[#888] disabled:opacity-40" onClick={() => chrome.openModal(
              <NamePrompt title="Save custom filters" label="Filter name" onClose={chrome.closeModal} onSave={(name) => { saveLeadView(name); chrome.closeModal(); chrome.toast("Filter saved."); }} />
            )}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M3 2h8l3 3v9H3V2zm2 1v4h6V3H5zm1 7h4v3H6v-3z" /></svg>
            </button>
            <button type="button" title="Filters" className="grid h-[22px] w-[22px] place-items-center rounded-[2px] border border-[#ccc] bg-white" onClick={() => setDrawer(true)}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2 3h12l-4.5 5.2V13l-3 1.5V8.2z" /></svg>
            </button>
            <button type="button" title="Print" className="ml-auto grid h-[22px] w-[22px] place-items-center rounded-[2px] border border-[#ccc] bg-white" onClick={() => window.print()}>
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M4 6V2h8v4M4 11H3a1 1 0 0 1-1-1V7h12v3a1 1 0 0 1-1 1h-1M4 10h8v4H4z" /></svg>
            </button>
            <Menu
              header="View Style"
              header2="View Type"
              splitAt={3}
              label={<span className="inline-flex h-[22px] items-center gap-1 rounded-[2px] border border-[#ccc] bg-white px-2 text-[12px]">VIEW: {view} <Caret /></span>}
              items={[
                ...(["Roomy", "Default", "Compact"] as const).map((label) => ({ label: `${view === label ? "●" : "○"} ${label}`, onClick: () => setView(label) })),
                { label: `${onlyMine ? "☑" : "☐"} Only My Leads`, onClick: () => { setOnlyMine((value) => !value); setPage(0); } },
              ]}
            />
            <Menu
              header="Page Size"
              label={<span className="inline-flex h-[22px] items-center gap-1 rounded-[2px] border border-[#ccc] bg-white px-2 text-[12px]">{pageSize} <Caret /></span>}
              items={[5, 10, 25, 50, 100].map((size) => ({ label: String(size), onClick: () => { setPageSize(size); setPage(0); } }))}
            />
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="text-[13px] font-bold">
              {filtered.length ? `${(safePage * pageSize + 1).toLocaleString("en-US")} - ${Math.min(filtered.length, (safePage + 1) * pageSize).toLocaleString("en-US")} of ${filtered.length.toLocaleString("en-US")}` : "0 of 0"}
            </span>
            <button type="button" aria-label="Previous page" className="inline-flex h-7 w-7 items-center justify-center border border-[#ccc] bg-white disabled:opacity-30" disabled={safePage === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><IconPrev /></button>
            <button type="button" aria-label="Next page" className="inline-flex h-7 w-7 items-center justify-center border border-[#ccc] bg-white text-[#1c93b5] disabled:opacity-30" disabled={safePage >= pages - 1} onClick={() => setPage((value) => value + 1)}><IconNext /></button>
            </span>
          </>
        )}
      </div>
      <div className="mt-2 flex items-center justify-end rounded border border-[#e5e5e5] bg-white px-3 py-2 shadow-sm">
        <button type="button" className="inline-flex h-8 items-center rounded bg-[#329bb9] px-3 text-[13px] text-white" onClick={() => chrome.openModal(<LeadConsent onClose={chrome.closeModal} onYes={() => chrome.openModal(<AddLeadModal onClose={chrome.closeModal} onSave={(input) => {
          const digits = input.phone.replace(/\D/g, "");
          const existing = leads.find((lead) => lead.email.trim().toLowerCase() === input.email.trim().toLowerCase() || (digits.length >= 10 && lead.phone.replace(/\D/g, "") === digits));
          if (existing && existing.name.trim().toLowerCase() !== input.name.trim().toLowerCase()) {
            chrome.toast("A lead with that phone or email already exists. Open that lead instead of replacing their name.");
            return;
          }
          const created = add({ ...input, source: "general", notes: "Added by an agent" });
          update((current) => ({ ...current, info: { ...current.info, [created.id]: { ...(current.info[created.id] ?? {}), first: input.first, last: input.last, email: input.email, cell: input.phone } } }));
          chrome.closeModal();
          chrome.toast("Lead added.");
        }} />)} />)}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden><circle cx="6" cy="5" r="2" /><path d="M2 13c.5-2 2-3 4-3s3.5 1 4 3" /><path d="M12 4v4M10 6h4" stroke="white" strokeWidth="1.2" /></svg>
          Add New Lead
        </button>
      </div>

      <div className="relative mt-2 flex min-h-0 flex-1 max-md:block max-md:max-w-full max-md:overflow-x-hidden">
        <div className={`min-w-0 flex-1 overflow-auto ${open ? "max-md:hidden" : ""}`}>
            <div className="space-y-2 md:hidden">
              {slice.map((row) => (
                <a key={row.id} href={href.lead(row.id, "activity")} className="block rounded border border-[#e5e5e5] bg-white p-3 text-[14px]">
                  <p className="font-bold text-[#1c93b5]">{row.name}</p>
                  <p className="mt-1">{row.phone}</p>
                  <p className="break-all text-[13px] text-[#1c93b5]">{row.email}</p>
                  <p className="mt-1 text-[12px] text-[#666]">{row.city && row.city !== "—" ? row.city : "No city"} · {row.pipeline}</p>
                </a>
              ))}
              {!slice.length ? <p className="bg-white px-4 py-10 text-center text-[13px] text-[#888]">No leads match these filters.</p> : null}
            </div>
            <table className="hidden w-full min-w-[1280px] border-collapse bg-white text-left text-[14px] md:table">
              <thead className="sticky top-0 z-10 bg-white text-center text-[11px] font-bold tracking-wide text-[#3d5160] uppercase">
                <tr className="grid min-h-[40px]" style={{ gridTemplateColumns: `36px minmax(260px, 1.7fr) repeat(${Math.max(leadColumns.length - 1, 1)}, minmax(90px, 1fr))` }}>
                  <th className="border-b border-[#e5e5e5]" />
                  {leadColumns.map((col) => (
                    <th key={col} className={`border-b border-[#e5e5e5] px-1 text-left text-[11px] font-bold leading-tight text-[#3d5160] ${col === "Name/Info" ? "min-w-[180px]" : ""}`}>
                      {col === "+" ? <span>+</span> : <button type="button" className="font-bold uppercase" onClick={() => { if (sortKey === col && sortMode === "value") setSortDir((dir) => (dir === 1 ? -1 : 1)); else { setSortKey(col); setSortMode("value"); setSortDir(1); } }}>{col}{sortKey === col && sortMode === "value" ? (sortDir === 1 ? " ↑" : " ↓") : ""}</button>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slice.map((row, index) => (
                  <tr key={row.id} className={`group grid border-b border-[#e5e5e5] align-top hover:bg-[#f3f3f3] ${view === "Compact" ? "min-h-[48px]" : view === "Roomy" ? "min-h-[120px]" : "min-h-[78px]"} ${index % 2 ? "bg-[#f7f7f7]" : "bg-white"} ${rowPad}`} style={{ gridTemplateColumns: `36px minmax(260px, 1.7fr) repeat(${Math.max(leadColumns.length - 1, 1)}, minmax(90px, 1fr))` }}>
                    <td className="px-2" style={{ order: 0 }}>
                      <input className={checkCls} type="checkbox" checked={selected.includes(row.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id))} />
                    </td>
                    {leadColumns.includes("Name/Info") ? <td className="px-2" style={{ order: leadColumns.indexOf("Name/Info") + 1 }}>
                      <div className="flex items-center gap-1">
                        <a href={href.lead(row.id, "activity")} className="text-[13px] font-bold text-[#1c93b5]">{row.name}</a>
                        <span title={row.verified ? "Verified" : "Locked"} className={row.verified ? "text-[#2f6fed]" : "text-[#888]"}><ValidityIcon ok={row.verified} /></span>
                      </div>
                      <div className="text-[12px]">
                        {row.phone} <span className={row.phoneValid ? "text-[#2e9e5b]" : "text-[#c9a227]"}><ValidityIcon ok={row.phoneValid} /></span>
                        <Menu
                          label={<span className="ml-1 text-[10px] text-[#888]"><svg className="h-2.5 w-2.5" viewBox="0 0 10 6" aria-hidden><path d="M0 0h10L5 6z" fill="currentColor" /></svg></span>}
                          items={[
                            { label: "Call Lead", onClick: () => void callLead(row) },
                            { label: "Text Lead", onClick: () => composer.text(row.phone, (value) => sendLead("sms", row, value), row.name, !row.phoneValid) },
                          ]}
                        />
                      </div>
                      <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => composer.email(row.email, (sent, value) => { if (!sent) { log(row, "email", "Draft", value.body); chrome.toast("Draft saved."); return true; } return sendLead("email", row, value); })}>
                        {row.email} <span className={row.emailValid ? "text-[#2e9e5b]" : "text-[#c9a227]"}><ValidityIcon ok={row.emailValid} /></span>
                      </button>
                      <p className="mt-1 flex flex-wrap items-center gap-1">
                        <span className="inline-flex items-center gap-1 rounded bg-[#eef3f6] px-1.5 py-0.5 text-[12px] text-[#243238]" aria-label={`Score ${scoreBadge(row.score)}`}><svg className="h-3 w-3 text-[#e39b2b]" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d="M8 1.6 9.8 6h4.4l-3.5 2.6 1.3 4.3L8 10.4 4 12.9l1.3-4.3L1.8 6h4.4z" /></svg> {scoreBadge(row.score)}</span>
                        <span className={`rounded px-1 text-[12px] ${row.type === "Seller" ? "bg-[#e5f6ea] text-[#2e9e5b]" : "bg-[#eee] text-[#666]"}`}>{row.type}</span>
                      </p>
                    </td> : null}
                    {leadColumns.includes("+") ? <td className="px-1 text-center" style={{ order: leadColumns.indexOf("+") + 1 }}>
                      <button type="button" className="text-[16px] text-[#1c93b5]" aria-label={`Add a label for ${row.name}`} onClick={() => chrome.openModal(
                        <ApplyLabels
                          selected={state.labels[row.id] ?? []}
                          onClose={chrome.closeModal}
                          onApply={(labels) => { update((current) => ({ ...current, labels: { ...current.labels, [row.id]: labels } })); chrome.closeModal(); }}
                        />
                      )}>+</button>
                    </td> : null}
                    {leadColumns.includes("Labels") ? <td className="px-1" style={{ order: leadColumns.indexOf("Labels") + 1 }}>
                      <div className="flex flex-col items-center gap-1">
                        {(state.labels[row.id] ?? []).map((label) => (
                          <span key={label} title={label} className="grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] text-white" style={{ background: LABEL_COLORS[label] ?? "#888" }}>{label.slice(0, 1)}</span>
                        ))}
                        <button type="button" className="text-[11px] text-[#1c93b5]" onClick={() => chrome.openModal(
                          <ApplyLabels
                            selected={state.labels[row.id] ?? []}
                            onClose={chrome.closeModal}
                            onApply={(labels) => { update((current) => ({ ...current, labels: { ...current.labels, [row.id]: labels } })); chrome.closeModal(); }}
                          />
                        )}>+</button>
                      </div>
                    </td> : null}
                    {leadColumns.includes("Pipeline") ? <td className="px-2" style={{ order: leadColumns.indexOf("Pipeline") + 1 }}>
                      <Menu
                        label={<span title={row.pipeline} className={`inline-flex max-w-[120px] items-center truncate rounded px-1 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${pipeColor(row.pipeline)}`}>{row.pipeline === "Attempted Contact" ? "ATTEMPTED" : row.pipeline}</span>}
                        items={PIPELINES.map((stage) => ({ label: stage, onClick: () => setPipeline(row.id, stage) }))}
                      />
                      <div className="mt-1">
                        <Menu
                          label={<span className="inline-flex items-center gap-1 text-[11px] text-[#1c93b5]">Quick Actions <Caret /></span>}
                          items={[
                            { label: "+ Add Note", onClick: () => chrome.openModal(<NoteModal onClose={chrome.closeModal} onSave={(body, _pinned, noteKind) => { log(row, "note", "Note added", body, noteKind); chrome.closeModal(); }} />) },
                            { label: "+ New Reminder", onClick: () => chrome.openModal(<ReminderModal leadId={row.id} onClose={chrome.closeModal} />) },
                            { label: "→ Send Text", onClick: () => composer.text(row.phone, (value) => sendLead("sms", row, value), row.name, !row.phoneValid) },
                            { label: "→ Send Email", onClick: () => composer.email(row.email, (sent, value) => sent ? sendLead("email", row, value) : (log(row, "email", "Draft", value.body), true)) },
                            { label: "Trash this Lead", danger: true, onClick: () => trash([row.id]) },
                            { label: "Merge lead", onClick: () => chrome.openModal(
                              <ChoiceModal
                                title={`Merge into ${row.name}`}
                                options={CRM_LEADS.filter((lead) => lead.id !== row.id).slice(0, 12).map((lead) => lead.name)}
                                onClose={chrome.closeModal}
                                onSave={(name) => {
                                  log(row, "note", "Leads merged", `Merged ${name} into ${row.name}. The other record stays in the sample list.`);
                                  chrome.closeModal();
                                  chrome.toast(`Merged ${name} into ${row.name}.`);
                                }}
                              />,
                            ) },
                          ]}
                        />
                      </div>
                    </td> : null}
                    {leadColumns.includes("Registered") ? <td className="px-2 text-[12px]" style={{ order: leadColumns.indexOf("Registered") + 1 }}><span className="font-bold">{tidyTime(row.registered)}</span><br />{row.source}</td> : null}
                    {leadColumns.includes("Price/City") ? <td className="px-2 text-[12px]" style={{ order: leadColumns.indexOf("Price/City") + 1 }}>{listPrice(row.price)}<br /><span className="inline-flex items-center gap-1" title="City"><MiniIcon kind="home" />{row.city && row.city !== "—" && row.city !== "-" ? row.city : "n/a"}</span></td> : null}
                    {leadColumns.includes("Timeframe") ? <td className="px-2 text-[12px]" style={{ order: leadColumns.indexOf("Timeframe") + 1 }}>{row.timeframe}</td> : null}
                    {leadColumns.includes("Last Login") ? <td className="px-2 text-[12px]" style={{ order: leadColumns.indexOf("Last Login") + 1 }}>{row.logins === 0 ? "-" : <><span className="font-bold">{tidyTime(row.lastLogin)}</span><br />{row.logins} Total</>}</td> : null}
                    {leadColumns.includes("Last Touch") ? <td className="px-2 text-[12px] leading-5" style={{ order: leadColumns.indexOf("Last Touch") + 1 }}>
                      <span className="font-bold">{row.lastTouch === "—" || row.lastTouch === "-" ? "-" : tidyTime(row.lastTouch)}</span>
                      <span className="mt-0.5 flex flex-col gap-0.5">
                        <span className="inline-flex items-center gap-1 text-[#2e9e5b]" title="Phone"><MiniIcon kind="phone" />{row.touchCount || 0}</span>
                        <span className="inline-flex items-center gap-1 text-[#1c93b5]" title="Text"><MiniIcon kind="text" />{row.touchCount || 0}</span>
                        <span className="inline-flex items-center gap-1 text-[#e39b2b]" title="Email"><MiniIcon kind="mail" />{row.touchCount || 0}</span>
                      </span>
                    </td> : null}
                    {leadColumns.includes("Next Reminder") ? <td className={`px-2 text-[12px] ${row.overdue ? "text-[#d9363e]" : ""}`} style={{ order: leadColumns.indexOf("Next Reminder") + 1 }}>
                      <button type="button" className="text-left text-[#1c93b5] underline" onClick={() => openReminder(row)}>{row.nextReminder}</button>
                    </td> : null}
                    {leadColumns.includes("Activity") ? <td className="px-2 text-[12px] leading-5" style={{ order: leadColumns.indexOf("Activity") + 1 }}>
                      <span className="flex flex-col gap-0.5">
                        <span className="inline-flex items-center gap-1 text-[#2e9e5b]" title="Views"><MiniIcon kind="eye" />{row.views}</span>
                        <span className="inline-flex items-center gap-1 text-[#e39b2b]" title="Saved"><MiniIcon kind="search" />{row.saved}</span>
                        <span className="inline-flex items-center gap-1 text-[#d9363e]" title="Favourites"><MiniIcon kind="heart" />{row.fav}</span>
                        <span className="inline-flex items-center gap-1 text-[#1c93b5]" title="Inquiries"><MiniIcon kind="mail" />{row.inq}</span>
                      </span>
                    </td> : null}
                    {leadColumns.includes("Assigned To") ? <td className="px-2 text-[13px] leading-6" style={{ order: leadColumns.indexOf("Assigned To") + 1 }}>
                      {(["agent", "partner", "listing"] as const).map((slot) => (
                        <div key={slot} className="block">
                        <Menu
                          label={<span className={`inline-flex items-center gap-1 text-[12px] text-[#329bb9] ${slot === "agent" ? "font-bold" : ""}`}>{row.assigned[slot]} <Caret /></span>}
                          items={(slot === "agent" ? assignChoices.agents : slot === "partner" ? assignChoices.partners : assignChoices.listing).map((name) => ({
                            label: name,
                            onClick: () => saveAssign(row.id, { ...row.assigned, [slot]: name }),
                          }))}
                        />
                        </div>
                      ))}
                    </td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          {!slice.length ? <p className="bg-white px-4 py-10 text-center text-[13px] text-[#888]">No leads match these filters.</p> : null}
        </div>
        {open ? (
          <LeadDetail
            row={open}
            tab={tab}
            rows={filtered}
            expanded={expanded}
            onExpand={() => setExpanded((value) => !value)}
            onLog={log}
            onPipeline={setPipeline}
            assignChoices={assignChoices}
            onAssign={saveAssign}
          />
        ) : null}
      </div>
      {drawer ? (
        <FilterDrawer
          showAll={showAll}
          setShowAll={setShowAll}
          filterQuery={filterQuery}
          setFilterQuery={setFilterQuery}
          checks={checks}
          setChecks={setChecks}
          count={filtered.length}
          onClose={() => setDrawer(false)}
          onClear={clearFilters}
          dirty={dirty}
          onSave={() => chrome.openModal(
            <NamePrompt title="Save filter" label="Filter name" onClose={chrome.closeModal} onSave={(name) => { saveLeadView(name); chrome.closeModal(); chrome.toast("Filter saved."); }} />
          )}
          stage={drawerStage}
          setStage={setDrawerStage}
          agent={drawerAgent}
          setAgent={setDrawerAgent}
          type={drawerType}
          setType={setDrawerType}
          source={drawerSource}
          setSource={setDrawerSource}
          valid={drawerValid}
          setValid={setDrawerValid}
          verified={drawerVerified}
          setVerified={setDrawerVerified}
          includeLabels={includeLabels}
          excludeLabels={excludeLabels}
          mustLabels={mustLabels}
          setInclude={setIncludeLabels}
          setExclude={setExcludeLabels}
          setMust={setMustLabels}
        />
      ) : null}
    </div>
  );
}

function MiniIcon({ kind }: { kind: "eye" | "phone" | "text" | "mail" | "heart" | "home" | "search" | "clip" }) {
  const props = { viewBox: "0 0 16 16", className: "inline h-3.5 w-3.5", fill: "none", stroke: "currentColor", strokeWidth: 1.4, "aria-hidden": true } as const;
  if (kind === "eye") return <svg {...props}><path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4z" /><circle cx="8" cy="8" r="1.5" /></svg>;
  if (kind === "phone") return <svg {...props}><path d="M3.2 2.8h2l1 2.2-1.2 1a6.5 6.5 0 0 0 3 3l1-1.2 2.2 1v2a1 1 0 0 1-1 1A8 8 0 0 1 2.2 3.8a1 1 0 0 1 1-1z" /></svg>;
  if (kind === "text") return <svg {...props}><path d="M2.5 3h11v7.5H6.2L3.5 13V3z" /></svg>;
  if (kind === "mail") return <svg {...props}><path d="M2 4h12v8H2zM2 5l6 4 6-4" /></svg>;
  if (kind === "heart") return <svg {...props}><path d="M8 13s-4.5-2.7-5.5-5.2C1.6 6 2.6 4 4.6 4c1.2 0 2 .6 2.4 1.4C7.4 4.6 8.2 4 9.4 4c2 0 3 2 2.1 3.8C12.5 10.3 8 13 8 13z" /></svg>;
  if (kind === "home") return <svg {...props}><path d="M2.5 7.2 8 3l5.5 4.2V13h-3.4V9.2H5.9V13H2.5z" /></svg>;
  if (kind === "search") return <svg {...props}><circle cx="7" cy="7" r="3.2" /><path d="M9.4 9.4 13 13" /></svg>;
  return <svg {...props}><path d="M5 2.5h5l2 2V13H5zM10 2.8V5h2" /></svg>;
}

function ValidityIcon({ ok }: { ok: boolean }) {
  if (ok) return <svg viewBox="0 0 16 16" className="inline h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M3 8.5 6.2 12 13 4" /></svg>;
  return <svg viewBox="0 0 16 16" className="inline h-3.5 w-3.5 text-[#2e9e5b]" fill="none" stroke="currentColor" strokeWidth="1.6" aria-label="Needs a check"><circle cx="8" cy="8" r="6" /><path d="M5 8.2 7.1 10.4 11.2 5.8" /></svg>;
}

function RailIcon({ name }: { name: string }) {
  const props = { viewBox: "0 0 16 16", className: "h-5 w-5", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": true } as const;
  if (name === "Call") return <svg {...props}><path d="M3.5 3h2l1 2.2-1.2 1a7 7 0 0 0 3.5 3.5l1-1.2L12.5 10v2a1 1 0 0 1-1 1A8.5 8.5 0 0 1 3 4.5a1 1 0 0 1 .5-1.5z" /></svg>;
  if (name === "Dialer") return <svg {...props}><rect x="4" y="2" width="8" height="12" rx="1.5" /><path d="M7 12h2" /></svg>;
  if (name === "Text") return <svg {...props}><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" /></svg>;
  if (name === "Email") return <svg {...props}><path d="M2 4h12v8H2zM2 5l6 4 6-4" /></svg>;
  if (name === "Etta") return <svg {...props}><path d="M8 2.2 9.4 6H13l-2.9 2.1L11.2 12 8 9.8 4.8 12l1.1-3.9L3 6h3.6z" /></svg>;
  return <svg {...props}><circle cx="4" cy="8" r="1" fill="currentColor" /><circle cx="8" cy="8" r="1" fill="currentColor" /><circle cx="12" cy="8" r="1" fill="currentColor" /></svg>;
}

function LeadDetail({
  row,
  tab,
  rows,
  expanded,
  onExpand,
  onLog,
  onPipeline,
  assignChoices,
  onAssign,
}: {
  row: Row;
  tab: LeadTab;
  rows: Row[];
  expanded: boolean;
  onExpand: () => void;
  onLog: (row: Row, kind: "call" | "text" | "email" | "note", title: string, body?: string, noteKind?: "Call" | "General", pinned?: boolean) => void;
  onPipeline: (id: string, stage: string) => void;
  assignChoices: { agents: string[]; partners: string[]; listing: string[] };
  onAssign: (id: string, assign: Assign) => void;
}) {
  const chrome = useChrome();
  const composer = useComposer();
  const office = useOfficeSession();
  const { state, update, ready } = useCinc();
  const { leads } = useLeads();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      go(href.leadsReturn);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [dialerConnected, setDialerConnected] = useState(false);
  useEffect(() => {
    void fetch("/api/office/send", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { channels?: { voice?: boolean } } | null;
      setDialerConnected(Boolean(data?.channels?.voice));
    }).catch(() => setDialerConnected(false));
  }, []);
  async function sendLead(channel: "email" | "sms", value: { to: string; body: string; subject?: string; cc?: string; bcc?: string; attachments?: string[] }) {
    if (channel === "email" && !office.canSendEmail) { chrome.toast("Your permissions do not include email."); return; }
    if (channel === "sms" && !office.canSendText) { chrome.toast("Your permissions do not include text."); return; }
    const response = await fetch("/api/office/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel, to: value.to, subject: value.subject, body: value.body }) });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    const extra = [value.cc && `Cc ${value.cc}`, value.bcc && `Bcc ${value.bcc}`, value.attachments?.length ? `Attachments: ${value.attachments.join(", ")}` : ""].filter(Boolean).join(" · ");
    const kind = channel === "email" ? "email" : "text";
    if (!response.ok) {
      chrome.toast(data?.message || "That message was not sent. The provider is not connected.");
      return false;
    }
    onLog(row, kind, channel === "email" ? "Email sent" : "Text sent", [value.body, extra].filter(Boolean).join("\n"));
    chrome.toast(channel === "email" ? "Email sent." : "Text sent.");
    return true;
  }
  const index = rows.findIndex((item) => item.id === row.id);
  const prev = rows[index - 1];
  const next = rows[index + 1];
  const site = leads.find((lead) => lead.id === row.id);
  const crm = CRM_LEADS.find((lead) => lead.id === row.id);
  const notes = [...(state.notes[row.id] ?? []), ...(site?.activity.filter((item) => item.kind === "note").map((item) => ({ id: item.id, body: item.body || item.title, at: item.at, kind: undefined, pinned: false, by: office.user?.name || "QA Audit" })) ?? [])];
  const deals = state.deals.filter((deal) => deal.client === row.name);
  const reminders = state.reminders.filter((item) => item.leadId === row.id);
  const appts = state.appointments.filter((item) => item.leadId === row.id);
  const tabs: { id: LeadTab; label: string }[] = [
    { id: "activity", label: "Activity" },
    { id: "info", label: "Info" },
    { id: "plans", label: "Reminders+Plans" },
    { id: "appointments", label: "Appointments" },
    { id: "conversations", label: "Conversations" },
    { id: "plips", label: "AutoTracks" },
  ];

  const calls = state.calls.filter((call) => call.leadId === row.id && call.kind === "call").length;
  const texts = state.calls.filter((call) => call.leadId === row.id && call.kind === "text").length;
  const emails = state.calls.filter((call) => call.leadId === row.id && call.kind === "email").length;
  const verify = state.verify[row.id] ?? (row.verified ? "verified" : "locked");
  const [activityChecks, setActivityChecks] = useState<string[]>(["Assigned Agent", "Notes"]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [subsOpen, setSubsOpen] = useState(false);
  const [trackMenu, setTrackMenu] = useState<string | null>(null);
  function setTrackStatus(leadId: string, trackId: string, status: "active" | "paused" | "stopped") {
    update((current) => {
      const existing = current.leadTracks[leadId] ?? [{ id: "sample-follow", name: "Follow Up Reminders", cancelled: true, status: "stopped" as const }];
      const leadTracks = { ...current.leadTracks, [leadId]: existing.map((item) => item.id === trackId ? { ...item, status, cancelled: status === "stopped" } : item) };
      void fetch(`/api/office/lead-fields/${encodeURIComponent(leadId)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: { trackStatus: JSON.stringify(leadTracks[leadId]) } }) });
      return { ...current, leadTracks };
    });
    chrome.toast(status === "active" ? "AutoTrack resumed for this lead." : status === "paused" ? "AutoTrack paused for this lead." : "AutoTrack stopped for this lead.");
  }
  const rail = [
    ["Call", "☎", () => chrome.openModal(
      <DialerPanel title={`Call ${row.name}`} name={row.name} phone={row.phone} onClose={chrome.closeModal} onLog={(outcome, notes) => { onLog(row, "call", `Call: ${outcome}`, notes || outcome); chrome.closeModal(); chrome.toast(`${outcome} logged for ${row.phone}.`); }} />,
    )],
    ["Dialer", "▦", () => { if (!office.canDial || !dialerConnected) { chrome.toast(dialerConnected ? "Your permissions do not include the dialer." : "The dialer is not connected."); return; } chrome.openModal(
      <DialerPanel title="Dialer" name={row.name} phone={row.phone} onClose={chrome.closeModal} onLog={(outcome, notes) => { onLog(row, "call", `Dialer: ${outcome}`, notes || outcome); chrome.closeModal(); chrome.toast(`${outcome} logged.`); }} />,
    ); }],
    ["Text", "💬", () => composer.text(row.phone, (value) => sendLead("sms", value), row.name, !row.phoneValid)],
    ["Email", "✉", () => composer.email(row.email, (sent, value) => { if (!sent) { onLog(row, "email", "Draft", value.body); chrome.toast("Draft saved."); return true; } return sendLead("email", value); })],
    ["Etta", "✦", () => chrome.openModal(
      <ModalFrame title="Etta" onClose={chrome.closeModal}>
        <p className="text-[13px]">Suggested for {row.name}: follow up on {row.city} and ask about {row.timeframe}.</p>
        <div className="mt-3 flex justify-end gap-2">
          <Btn onClick={() => { onLog(row, "note", "Etta note", `Etta suggested a follow-up for ${row.name}.`); chrome.closeModal(); chrome.toast("Etta note saved."); }}>Save note</Btn>
          <Btn kind="teal" onClick={() => { onLog(row, "text", "Etta text", `Hi ${row.name.split(" ")[0]}, just checking in on your search.`); chrome.closeModal(); go(href.lead(row.id, "conversations")); chrome.toast("Etta text added to the thread."); }}>Send text</Btn>
        </div>
      </ModalFrame>,
    )],
  ] as const;
  return (
    <div className={`${expanded ? "relative flex min-w-0 flex-1" : `fixed right-0 bottom-0 z-40 flex w-3/4 ${office.impersonating ? "top-[100px]" : "top-[60px]"}`} max-md:static max-md:left-0 max-md:z-auto max-md:flex max-md:h-auto max-md:w-full max-md:max-w-full max-md:translate-x-0 max-md:flex-col max-md:overflow-x-hidden bg-[#f5f5f5] shadow-lg`}>
      {!expanded ? (
        <div className="z-20 flex w-[72px] shrink-0 flex-col items-center gap-2 bg-[#f5f5f5] pt-3 max-md:h-auto max-md:w-full max-md:flex-row max-md:overflow-x-auto max-md:px-2">
          {rail.map(([label, , action]) => (
            <button key={label} type="button" title={label === "Email" ? "Email Lead" : label === "Text" ? "Text Lead" : label} className={`grid place-items-center ${label === "Dialer" ? "text-[#999]" : "text-[#1c93b5]"}`} onClick={action}>
              <span className={`grid h-11 w-11 place-items-center rounded-full text-white ${label === "Dialer" ? "bg-[#bdbdbd]" : "bg-[#329bb9]"}`}><RailIcon name={label} /></span>
              <span className="text-[12px] leading-tight">{label}</span>
            </button>
          ))}
          <Menu
            label={<span className="grid place-items-center text-[#1c93b5]"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#329bb9] text-white"><RailIcon name="More" /></span><span className="text-[12px]">More</span></span>}
            items={[
              { label: "Add Reminder", onClick: () => chrome.openModal(<ReminderModal leadId={row.id} onClose={chrome.closeModal} />) },
              { label: "Add Appointment", onClick: () => chrome.openModal(<ApptModal leadId={row.id} onClose={chrome.closeModal} />) },
              { label: "Add AutoTrack", onClick: () => chrome.openModal(
                <ChoiceModal
                  title="Add AutoTrack"
                  options={[...CINC_SAVED_TRACKS]}
                  onClose={chrome.closeModal}
                  onSave={(name) => {
                    update((current) => ({
                      ...current,
                      leadTracks: { ...current.leadTracks, [row.id]: [...(current.leadTracks[row.id] ?? []), { id: uid("lt"), name }] },
                    }));
                    chrome.closeModal();
                    go(href.lead(row.id, "plips"));
                    chrome.toast(`${name} added to ${row.name}.`);
                  }}
                />,
              ) },
              { label: "Refer Lead to PROLINC", onClick: () => chrome.openModal(<ModalFrame title="Refer Lead to PROLINC" onClose={chrome.closeModal}><p className="text-[13px]">Send {row.name} to a PROLINC partner. The referral is saved on this lead.</p><div className="mt-3 text-right"><Btn kind="teal" onClick={() => { onLog(row, "note", "PROLINC referral", `Referred ${row.name}.`); chrome.closeModal(); chrome.toast("Referral saved."); }}>Refer</Btn></div></ModalFrame>) },
              { label: "SkySlope Forms", onClick: () => chrome.openModal(<SkySlopeModal leadName={row.name} onClose={chrome.closeModal} onOpen={(packet) => { onLog(row, "note", "SkySlope", `${packet} opened for ${row.name}.`); chrome.closeModal(); chrome.toast(`${packet} opened.`); }} />) },
            ]}
          />
        </div>
      ) : null}
      {!expanded ? (
        <aside className="w-[320px] shrink-0 overflow-auto rounded border border-[#e5e5e5] border-t-4 border-t-[#cfcfcf] bg-white shadow-md max-md:w-full max-md:max-w-full">
          <div className="flex items-center justify-between border-b border-[#eee] px-2 py-2 text-[18px] text-[#888]">
            <button type="button" aria-label="Back to leads" className="inline-flex h-10 items-center px-2 text-[#666]" onClick={() => go(href.leadsReturn)}><span className="text-[14px] font-semibold text-[#1c93b5] md:hidden">Back</span><span className="max-md:hidden"><IconClose /></span></button>
            <button type="button" onClick={onExpand} aria-label="Expand" className="px-1 text-[16px]"><IconExpand /></button>
            <button type="button" aria-label="Previous lead" className={prev ? "px-1 text-[#1c93b5]" : "px-1 opacity-30"} disabled={!prev} onClick={() => prev && go(href.lead(prev.id, tab))}><IconPrev className="h-4 w-4" /></button>
            <button type="button" aria-label="Next lead" className={next ? "px-1 text-[#1c93b5]" : "px-1 opacity-30"} disabled={!next} onClick={() => next && go(href.lead(next.id, tab))}><IconNext className="h-4 w-4" /></button>
          </div>
          <div className="px-3 py-3 text-left">
            <div className="flex items-start gap-3">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#2d3e4c] text-[16px] font-bold text-white">{row.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span>
            <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[20px] font-semibold">
              {row.name}
              <span className="inline-flex h-4 w-4 text-[#2f6fed]" title={verify}>{verify === "locked" ? <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="4" y="7" width="8" height="6" rx="1" /><path d="M6 7V5a2 2 0 0 1 4 0v2" /></svg> : <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5 6.2 12 13 4" /></svg>}</span>
              <Menu
                label={<span className="text-[12px] text-[#888]"><Caret /></span>}
                items={[
                  { label: "Verified & unlocked", onClick: () => update((current) => ({ ...current, verify: { ...current.verify, [row.id]: "verified" } })) },
                  { label: "Unverified & unlocked", onClick: () => update((current) => ({ ...current, verify: { ...current.verify, [row.id]: "unlocked" } })) },
                  { label: "Unverified & locked", onClick: () => update((current) => ({ ...current, verify: { ...current.verify, [row.id]: "locked" } })) },
                ]}
              />
            </div>
            <div className="text-[15px]">
              {row.phone} <span className="inline-flex align-middle text-[#2e9e5b]"><ValidityIcon ok /></span>
              <Menu
                label={<span className="ml-1 text-[12px] text-[#888]"><Caret /></span>}
                items={[
                  { label: "Call Lead", onClick: () => { void fetch("/api/office/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: "voice", to: row.phone, body: `Call ${row.name}` }) }).then(async (response) => { const data = (await response.json().catch(() => null)) as { message?: string } | null; if (!response.ok) { chrome.toast(data?.message || "Calling is not connected."); return; } onLog(row, "call", "Call placed", `Twilio is calling ${row.phone}.`); chrome.toast(`Twilio is calling ${row.phone}.`); }); } },
                  { label: "Text Lead", onClick: () => composer.text(row.phone, (value) => sendLead("sms", value), row.name, !row.phoneValid) },
                  { label: "Copy number", onClick: () => { navigator.clipboard?.writeText(row.phone); chrome.toast("Phone copied."); } },
                ]}
              />
            </div>
            <p className="text-[15px]">{row.email} <span className="inline-flex align-middle text-[#2e9e5b]"><ValidityIcon ok /></span></p>
            </div>
            </div>
            <div className="mt-2 flex flex-wrap items-start gap-3 text-left text-[11px]">
              <div className="flex flex-wrap gap-2">
              {["Buyer", "Seller", "Partial", "Recruit"].map((type) => (
                <label key={type} className="inline-flex items-center gap-1">
                  <input type="checkbox" className="size-3" checked={row.type === type} onChange={() => update((current) => ({ ...current, leadType: { ...current.leadType, [row.id]: type } }))} />
                  {type}
                </label>
              ))}
              </div>
              <div className="min-w-[140px] flex-1"><LeadSearches leadId={row.id} leadEmail={row.email} /></div>
            </div>
            <p className="mt-3 flex justify-center gap-4 text-[13px] text-[#555]">
              <span className="inline-flex items-center gap-1" title="Views"><MiniIcon kind="eye" />{row.views}</span><span className="inline-flex items-center gap-1" title="Saved"><MiniIcon kind="search" />{row.saved}</span><span className="inline-flex items-center gap-1" title="Favourites"><MiniIcon kind="heart" />{row.fav}</span><span className="inline-flex items-center gap-1" title="Inquiries"><MiniIcon kind="mail" />{row.inq}</span><span className="inline-flex items-center gap-1" title="Files"><MiniIcon kind="clip" />0</span>
            </p>
            <div className="mt-2">
              <Menu
                className="w-full"
                label={<span className="flex w-full items-center justify-between bg-[#e39b2b] px-2 py-1.5 text-[13px] text-white">{row.pipeline} ({new Intl.DateTimeFormat("en-US", { timeZone: "America/Vancouver", month: "2-digit", day: "2-digit", year: "2-digit" }).format(new Date(row.registeredAt || Date.now()))}) <Caret className="text-white" /></span>}
                items={PIPELINES.map((stage) => ({ label: stage, onClick: () => onPipeline(row.id, stage) }))}
              />
            </div>
            <button type="button" title="Add or remove labels" className="mt-2 rounded border border-dashed border-[#bbb] px-2 py-0.5 text-[11px]" onClick={() => chrome.openModal(
              <ApplyLabels
                selected={state.labels[row.id] ?? []}
                onClose={chrome.closeModal}
                onApply={(labels) => { update((current) => ({ ...current, labels: { ...current.labels, [row.id]: labels } })); chrome.closeModal(); chrome.toast("Labels applied."); }}
              />
            )}>+ Label</button>
            <div className="mt-1 flex flex-wrap justify-center gap-1">
              {(state.labels[row.id] ?? []).map((label) => (
                <span key={label} className="inline-flex items-center gap-1 rounded-full bg-[#1c93b5] px-2 py-0.5 text-[10px] text-white">
                  {label}
                  <button type="button" aria-label={`Remove ${label}`} className="text-[12px] leading-none" onClick={() => update((current) => ({ ...current, labels: { ...current.labels, [row.id]: (current.labels[row.id] ?? []).filter((item) => item !== label) } }))}>×</button>
                </span>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-left text-[12px] font-semibold">
              <span>Active Deals</span>
              <button type="button" className="font-normal text-[#1c93b5]" onClick={() => chrome.openModal(<LeadDealModal client={row.name} onClose={chrome.closeModal} />)}>+ Add Deal</button>
            </div>
            {deals.length ? deals.map((deal) => <p key={deal.id} className="text-left text-[12px]">{deal.address}</p>) : <p className="text-left text-[11px] text-[#888]">Track the revenue opportunities associated with this lead.</p>}
            <p className="mt-1 text-left text-[11px] text-[#888]">Recently added deals? Try to refresh.</p>
            <div className="mt-3 bg-[#d7eef3] px-2 py-1 text-left text-[12px] font-bold">Communication</div>
            <div className="grid grid-cols-2 bg-[#e7f4f8] text-center text-[12px]">
              <div className="border border-[#d5e8ee] p-2"><p className="text-[14px]">{tidyTime(row.lastTouch)}</p><p>Last Touch</p></div>
              <div className="border border-[#d5e8ee] p-2"><p className="text-[14px]">{tidyTime(row.lastLogin)}</p><p>Last Login</p></div>
            </div>
            <div className="grid grid-cols-4 bg-[#e7f4f8] text-center text-[11px]">
              {([["Calls", String(calls), "phone"], ["Texts", String(texts), "text"], ["Alerts", String(state.alertFreq[row.id] ? 1 : 0), "search"], ["Emails", String(emails), "mail"]] as const).map(([label, value, icon]) => (
                <div key={label} className="border border-[#d5e8ee] p-2"><p className="text-[14px]">{value}</p><p>{label}</p></div>
              ))}
            </div>
            <div className="mt-2 bg-[#d7eef3] px-2 py-1 text-left text-[12px] font-bold">Email Information</div>
            <div className="grid grid-cols-3 bg-[#e7f4f8] text-center text-[11px]">
              <p className="border border-[#d5e8ee] p-2">0%<br />Email Clicks</p><p className="border border-[#d5e8ee] p-2">0%<br />Email Opens</p><p className="border border-[#d5e8ee] p-2">0%<br />Alert Opens</p>
            </div>
            <div className="grid grid-cols-2 bg-[#e7f4f8] text-left text-[11px]">
              <p className="border border-[#d5e8ee] p-2">Peak Email Usage<br /><b>—</b></p><p className="border border-[#d5e8ee] p-2">Common Device<br /><b>—</b></p>
            </div>
            <p className="mt-3 text-left text-[14px] text-[#666]">Registered {tidyTime(row.registered)} ago from {row.source}</p>
          </div>
        </aside>
      ) : null}
      <section className="min-w-0 w-full max-w-full flex-1 overflow-auto bg-[#f4fbfd] p-3 max-md:overflow-x-hidden">
        {expanded ? (
          <div className="mb-2 flex items-center gap-4 border border-[#eee] bg-white px-2 py-1 text-[18px] text-[#888]">
            <button type="button" aria-label="Close" className="px-1 text-[#666]" onClick={() => go(href.leadsReturn)}><IconClose /></button>
            <button type="button" onClick={onExpand} aria-label="Collapse" className="px-1 text-[16px]"><IconExpand /></button>
            <button type="button" aria-label="Previous lead" className={prev ? "px-1 text-[#1c93b5]" : "px-1 opacity-30"} disabled={!prev} onClick={() => prev && go(href.lead(prev.id, tab))}><IconPrev className="h-4 w-4" /></button>
            <button type="button" aria-label="Next lead" className={next ? "px-1 text-[#1c93b5]" : "px-1 opacity-30"} disabled={!next} onClick={() => next && go(href.lead(next.id, tab))}><IconNext className="h-4 w-4" /></button>
          </div>
        ) : null}
        <NoteComposer onSave={(body, pinned, noteKind) => { onLog(row, "note", "Note added", body, noteKind, pinned); chrome.toast(pinned ? "Note pinned." : "Note added."); }} />
        <div className="mb-3 grid grid-cols-6 border-b border-[#e5e5e5] bg-white">
          {tabs.map((item) => (
            <a key={item.id} href={href.lead(row.id, item.id)} className={`py-2 text-center text-[13px] ${tab === item.id ? "border-b-2 border-[#329bb9] font-semibold text-[#329bb9]" : "text-[#666]"}`}>
              {item.label}
            </a>
          ))}
        </div>
        {tab === "activity" ? (
          <div>
            <div className="relative mb-2 flex items-center gap-3">
              <button type="button" className="text-[12px] font-bold" onClick={() => setFiltersOpen((value) => !value)}>Filters</button>
              <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => setSubsOpen((value) => !value)}>Subscriptions</button>
              {subsOpen ? (
                <div className="absolute top-full left-24 z-20 w-72 border border-[#ddd] bg-white p-3 text-[13px] shadow">
                  <p className="mb-2 font-semibold">Select the communications the lead is opted into.</p>
                  {([
                    ["email", "Email"],
                    ["text", "Text"],
                    ["alerts", "My Alerts"],
                  ] as const).map(([key, label]) => {
                    const subs = state.leadSubs[row.id] ?? { email: true, text: true, alerts: true, favorite: true, ai: true, property: true, signIn: false };
                    const setSub = (field: keyof typeof subs, value: boolean) => update((current) => ({
                      ...current,
                      leadSubs: { ...current.leadSubs, [row.id]: { ...subs, [field]: value } },
                    }));
                    return (
                      <div key={key} className="mb-2">
                        <label className="flex items-center gap-2 font-semibold">
                          <input type="checkbox" checked={subs[key]} onChange={(event) => setSub(key, event.target.checked)} /> {label}
                        </label>
                        {key === "alerts" && subs.alerts ? (
                          <div className="mt-1 ml-5 space-y-1 text-[12px]">
                            {([
                              ["favorite", "Favorite Updates"],
                              ["ai", "Artificial Intelligence (AI)"],
                              ["property", "Property Alerts"],
                              ["signIn", "Send Sign-In Alerts"],
                            ] as const).map(([field, name]) => (
                              <label key={field} className="flex items-center gap-2">
                                <input type="checkbox" checked={subs[field]} onChange={(event) => setSub(field, event.target.checked)} /> {name}
                              </label>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {filtersOpen ? (
                <div className="absolute top-full left-0 z-20 mt-1 max-h-[560px] w-72 overflow-auto border border-[#ddd] bg-white p-2 text-[12px] shadow">
                  <div className="mb-1 flex justify-between">
                    <button type="button" onClick={() => setActivityChecks(ACTIVITY_FILTER_GROUPS.flatMap((group) => group.items))}>Select All</button>
                    <button type="button" onClick={() => setActivityChecks(["Assigned Agent", "Notes"])}>Reset</button>
                    <button type="button" onClick={() => setFiltersOpen(false)}>X</button>
                  </div>
                  {ACTIVITY_FILTER_GROUPS.map((group) => (
                    <div key={group.name} className="mb-2">
                      <p className="font-bold">{group.name}</p>
                      {group.items.map((item) => (
                        <label key={item} className="block"><input type="checkbox" checked={activityChecks.includes(item)} onChange={() => setActivityChecks((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])} /> {item}</label>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            {activityChecks.includes("Notes") && notes.find((note) => note.pinned) ? (
              <article className="mb-3 rounded-md border border-[#d5e8ee] bg-[#e7f6fb] p-4 text-[15px] shadow-md">
                <p className="text-[15px] font-semibold">Pinned note</p>
                <p className="text-[11px] text-[#888]">{friendlyWhen(notes.find((note) => note.pinned)!.at)} by {notes.find((note) => note.pinned)?.by || office.user?.name || "QA Audit"}</p>
                <p className="mt-2 bg-[#f3f3f3] p-2 text-[13px]">{noteText(notes.find((note) => note.pinned)!.body)}</p>
                <div className="mt-2 flex justify-end gap-3"><button type="button" className="text-[12px] text-[#d9363e]" onClick={() => { const pinned = notes.find((note) => note.pinned); if (!pinned) return; update((current) => ({ ...current, notes: { ...current.notes, [row.id]: (current.notes[row.id] ?? []).filter((note) => note.id !== pinned.id) } })); chrome.toast("Note deleted."); }}>Delete</button><button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => { const pinned = notes.find((note) => note.pinned); if (!pinned) return; chrome.openModal(<NoteModal initial={pinned.body} onClose={chrome.closeModal} onSave={(body) => { update((current) => ({ ...current, notes: { ...current.notes, [row.id]: current.notes[row.id].map((note) => note.id === pinned.id ? { ...note, body } : note) } })); chrome.closeModal(); chrome.toast("Note updated."); }} />); }}>Edit Note</button></div>
              </article>
            ) : null}
            <p className="my-2 border-t border-dotted border-[#ccc] pt-2 text-[11px] font-semibold text-[#888]">Most Recent</p>
            <div>
            {activityChecks.includes("Notes") ? notes.filter((note) => !note.pinned).map((note) => (
              <article key={note.id} className="mb-3 flex w-full gap-3 border border-[#e5e5e5] bg-white p-4 text-[14px] shadow-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#d9d9d9] text-[#666]" aria-hidden><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M4 2h8v12H4zM6 5h4M6 8h4" /></svg></span>
                <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">Note added</p>
                <p className="text-[11px] text-[#888]">{friendlyWhen(note.at)} by {note.by || office.user?.name || "QA Audit"}</p>
                <p className="mt-1 text-[13px]">{visibleActivity(noteText(note.body))}</p>
                <div className="mt-2 flex justify-end gap-3">
                  <button type="button" className="text-[12px] text-[#d9363e]" onClick={() => update((current) => ({ ...current, notes: { ...current.notes, [row.id]: (current.notes[row.id] ?? []).filter((item) => item.id !== note.id) } }))}>Delete</button>
                  <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => chrome.openModal(<NoteModal initial={note.body} onClose={chrome.closeModal} onSave={(body) => { update((current) => ({ ...current, notes: { ...current.notes, [row.id]: (current.notes[row.id] ?? []).map((item) => item.id === note.id ? { ...item, body } : item) } })); chrome.closeModal(); chrome.toast("Note updated."); }} />)}>Edit Note</button>
                </div>
                </div>
              </article>
            )) : null}
            {state.calls.filter((call) => {
              if (call.leadId !== row.id) return false;
              if (call.kind === "email") return activityChecks.includes("Emails");
              if (call.kind === "text") return activityChecks.includes("Text Conversations");
              return activityChecks.includes("Calls");
            }).map((call) => (
              <article key={call.id} className="mb-2 flex w-full gap-3 border border-[#e5e5e5] bg-white p-3 shadow-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#d9d9d9] text-[#666]" aria-hidden><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 3h10v8H6l-3 2z" /></svg></span>
                <div>
                <p className="text-[15px] font-semibold">{call.body || call.kind}</p>
                <p className="text-[11px] text-[#999]">{friendlyWhen(call.at)} by {office.user?.name || "QA Audit"}</p>
                </div>
              </article>
            ))}
            {activityChecks.some((item) => ["Assigned Agent", "Pipeline", "Label", "Appointments", "Reminders", "Lead Info Updates"].includes(item)) ? (crm?.activity ?? site?.activity ?? []).map((item) => (
              <article key={item.id} className="mb-2 flex w-full gap-3 border border-[#e5e5e5] bg-white p-3 shadow-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#d9d9d9] text-[#666]" aria-hidden><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><circle cx="8" cy="6" r="2.2" /><path d="M3.5 13c.6-2 2.2-3 4.5-3s3.9 1 4.5 3" /></svg></span>
                <div>
                <p className="text-[15px] font-semibold">{item.title}</p>
                {"body" in item && item.body ? <p className="text-[12px]">{visibleActivity(item.body)}</p> : null}
                <p className="text-[11px] text-[#999]">{friendlyWhen(item.at)}{"actor" in item && item.actor ? ` by ${item.actor}` : ""}</p>
                </div>
              </article>
            )) : null}
            </div>
          </div>
        ) : null}
        {tab === "info" ? <InfoTab row={row} assignChoices={assignChoices} onAssign={onAssign} onTrash={() => { update((current) => ({ ...current, trashed: [...new Set([...current.trashed, row.id])] })); go(href.leadsReturn); chrome.toast("Lead moved to trash."); }} /> : null}
        {tab === "plans" ? (
          <div>
            <div className="mb-2 flex items-center justify-between border-b border-[#ddd] pb-1">
              <h3 className="font-bold">Reminders</h3>
              <button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<ReminderModal leadId={row.id} onClose={chrome.closeModal} />)}>⊕ Add a Reminder</button>
            </div>
            {!ready ? <p className="text-[13px] text-[#888]">Loading reminders…</p> : reminders.filter((item) => item.day !== "PLAN").length ? reminders.filter((item) => item.day !== "PLAN").map((item) => (
              <article key={item.id} className={`mb-2 flex border border-[#eee] border-l-4 bg-white p-3 shadow-sm ${item.done ? "border-l-[#2e9e5b] opacity-80" : "border-l-[#e39b2b]"}`}>
                <div className="flex-1">
                  <p className="text-[12px] text-[#1c93b5]">{row.name}</p>
                  <p className="text-[11px] text-[#888]">Assigned to {item.notify || office.user?.name || "QA Audit"} (Created by {item.createdBy || office.user?.name || "QA Audit"})</p>
                  <p className="text-[11px] text-[#888]">Notifying {item.notify || office.user?.name || "QA Audit"} @ {item.due}</p>
                  <p className={`text-[13px] ${item.done ? "text-[#888] line-through" : ""}`}>{noteText(item.title).replace(/ \([^)]+\)$/, "")}</p>
                  {item.done ? <p className="mt-1 text-[12px] font-semibold text-[#2e9e5b]">Completed</p> : null}
                  <label className="mt-1 flex items-center gap-2 text-[12px]">
                    <input type="checkbox" checked={item.done} onChange={() => { update((current) => ({ ...current, reminders: current.reminders.map((reminder) => reminder.id === item.id ? { ...reminder, done: !reminder.done } : reminder) })); chrome.toast(item.done ? "Reminder reopened." : "Reminder completed."); }} />
                    Mark as Completed
                  </label>
                </div>
                <div className="flex flex-col gap-2">
                  <button type="button" className="border border-[#d9363e] px-2 py-1 text-[11px] text-[#d9363e]" onClick={() => chrome.openModal(<ModalFrame title="Delete this reminder?" onClose={chrome.closeModal}><p className="text-[13px]">This reminder will be removed.</p><div className="mt-3 flex justify-end gap-2"><Btn onClick={chrome.closeModal}>Cancel</Btn><Btn kind="teal" onClick={() => { update((current) => ({ ...current, reminders: current.reminders.filter((reminder) => reminder.id !== item.id) })); chrome.closeModal(); }}>Delete</Btn></div></ModalFrame>)}>DELETE</button>
                  <button type="button" className="bg-[#1c93b5] px-2 py-1 text-[11px] text-white" onClick={() => chrome.openModal(<ReminderModal leadId={row.id} reminderId={item.id} initialTitle={item.title} initialDue={item.due} onClose={chrome.closeModal} />)}>EDIT</button>
                </div>
              </article>
            )) : <p className="text-[13px]">No reminders.</p>}
            <div className="mt-4 mb-2 flex items-center justify-between border-b border-[#ddd] pb-1">
              <h3 className="font-bold">Plans</h3>
              <button type="button" className="text-[#1c93b5]" onClick={() => {
                update((current) => ({ ...current, reminders: [...current.reminders, { id: uid("plan"), leadId: row.id, title: "New Buyer Welcome", due: "Today", done: false, day: "PLAN" }] }));
                chrome.toast("Plan started for this lead.");
              }}>⊕ Start Plan</button>
            </div>
            {reminders.filter((item) => item.day === "PLAN").length ? reminders.filter((item) => item.day === "PLAN").map((item) => <p key={item.id} className="bg-white p-2 text-[13px]">{item.title}</p>) : <p className="text-[13px]">No plans assigned.</p>}
          </div>
        ) : null}
        {tab === "appointments" ? (
          <div>
            <div className="mb-2 flex justify-between border-b border-[#ddd] pb-1"><h3 className="font-bold">Appointments</h3><button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<ApptModal leadId={row.id} onClose={chrome.closeModal} />)}>⊕ Add Appointment</button></div>
            {appts.filter((item) => !item.request).length ? appts.filter((item) => !item.request).map((item) => (
              <article key={item.id} className="mb-2 flex items-start justify-between bg-white p-2">
                <div>
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-[12px] text-[#666]">{item.when}{item.end ? ` – ${item.end}` : ""}{item.location ? ` · ${item.location}` : ""}{item.agent ? ` · ${item.agent}` : ""}</p>
                  {item.isPrivate ? <p className="text-[11px] text-[#888]">Private</p> : null}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => chrome.openModal(<ApptModal leadId={row.id} appointment={item} onClose={chrome.closeModal} />)}>Edit</button>
                  <button type="button" className="text-[12px] text-[#d9363e]" onClick={() => { if (window.confirm("Delete this appointment?")) update((current) => ({ ...current, appointments: current.appointments.filter((appt) => appt.id !== item.id) })); }}>Delete</button>
                </div>
              </article>
            )) : <p className="text-[13px]">No Appointments.</p>}
            <div className="mt-4 mb-2 flex justify-between border-b border-[#ddd] pb-1"><h3 className="font-bold">Appointment Requests</h3><button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<ApptModal leadId={row.id} request onClose={chrome.closeModal} />)}>⊕ Add Appointment Request</button></div>
            {appts.filter((item) => item.request).map((item) => <p key={item.id} className="mb-1 bg-white p-2">{item.title}</p>)}
          </div>
        ) : null}
        {tab === "conversations" ? <Conversation row={row} onLog={onLog} /> : null}
        {tab === "plips" ? (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="rounded-full bg-[#1c93b5] px-2 py-0.5 text-[12px] text-white">AutoTracks</span>
              <button type="button" className="grid h-7 w-7 place-items-center rounded-full bg-[#1c93b5] text-white" onClick={() => chrome.openModal(
                <ChoiceModal
                  title="Add AutoTrack"
                  options={[...CINC_SAVED_TRACKS]}
                  onClose={chrome.closeModal}
                  onSave={(name) => {
                    update((current) => ({ ...current, leadTracks: { ...current.leadTracks, [row.id]: [...(current.leadTracks[row.id] ?? [{ id: "sample-follow", name: "Follow Up Reminders", cancelled: true }]), { id: uid("lt"), name }] } }));
                    chrome.closeModal();
                    chrome.toast(`${name} added.`);
                  }}
                />,
              )}>+</button>
            </div>
            {(state.leadTracks[row.id] ?? []).map((track) => {
              const paused = track.status === "paused";
              return (
              <article key={track.id} className="relative mb-3 border border-[#e5e5e5] bg-white p-3 shadow-sm">
                <span className={`absolute top-0 right-10 px-2 py-1 text-[10px] text-white ${paused ? "bg-[#e39b2b]" : "bg-[#2e9e5b]"}`}>{paused ? "PAUSED" : "ACTIVE"}</span>
                <button type="button" className="absolute top-1 right-2 px-1 text-[16px]" aria-label="Track menu" onClick={() => setTrackMenu(trackMenu === track.id ? null : track.id)}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="currentColor" aria-hidden><circle cx="8" cy="3.2" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="8" cy="12.8" r="1.3" /></svg></button>
                {trackMenu === track.id ? (
                  <div className="absolute top-7 right-2 z-10 border border-[#ddd] bg-white text-[13px] shadow">
                    <button type="button" className="block w-full px-3 py-1 text-left hover:bg-[#f6f6f6]" onClick={() => { setTrackStatus(row.id, track.id, paused ? "active" : "paused"); setTrackMenu(null); }}>{paused ? "Resume" : "Pause"}</button>
                    <button type="button" className="block w-full px-3 py-1 text-left hover:bg-[#f6f6f6]" onClick={() => { update((current) => ({ ...current, leadTracks: { ...current.leadTracks, [row.id]: (current.leadTracks[row.id] ?? []).filter((item) => item.id !== track.id) } })); setTrackMenu(null); chrome.toast("AutoTrack deleted for this lead."); }}>Delete</button>
                  </div>
                ) : null}
                <p className="pr-16 font-bold">{track.name}</p>
                <p className="text-[12px] text-[#888]">General | Assigned to this lead</p>
                <p className="mt-2 text-[12px]">0 of 6 steps completed</p>
                <div className="mt-2 flex justify-end"><button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => chrome.openModal(<ChoiceModal title="Edit AutoTrack" options={[...CINC_SAVED_TRACKS]} onClose={chrome.closeModal} onSave={(name) => { update((current) => ({ ...current, leadTracks: { ...current.leadTracks, [row.id]: (current.leadTracks[row.id] ?? []).map((item) => item.id === track.id ? { ...item, name } : item) } })); chrome.closeModal(); chrome.toast("AutoTrack updated."); }} />)}>Edit</button></div>
                <ol className="mt-3 space-y-2 border-l border-[#d7eef3] pl-3 text-[12px] text-[#444]">
                  <li><span className="font-semibold">Day 1</span> · Email — Welcome note</li>
                  <li><span className="font-semibold">Day 2</span> · Call reminder — First call</li>
                  <li><span className="font-semibold">Day 3</span> · Email — Listing ideas</li>
                  <li><span className="font-semibold">Day 5</span> · Call reminder — Check in</li>
                  <li><span className="font-semibold">Day 7</span> · Email — Next steps</li>
                  <li><span className="font-semibold">Day 10</span> · Call reminder — Follow up</li>
                </ol>
              </article>
              );
            })}
            {(state.leadTracks[row.id] ?? []).length ? null : <p className="text-[13px] text-[#666]">No AutoTracks are assigned to this lead.</p>}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function LeadCustomFields({ leadId }: { leadId: string }) {
  const [defs, setDefs] = useState<{ id: string; name: string; type: string }[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      if (Array.isArray(prefs.customFieldDefs)) setDefs((prefs.customFieldDefs as { id: string; name: string; type: string }[]).map((field) => field.name === "SpousePartner Birth Date" || field.id === "spouse-birth" ? { ...field, name: "Spouse/Partner Birth Date" } : field));
    });
    void fetch(`/api/office/lead-fields/${encodeURIComponent(leadId)}`, { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { fields?: Record<string, string> } | null;
      if (data?.fields) setValues(data.fields);
    });
  }, [leadId]);
  if (!defs.length) return null;
  return (
    <div className="mt-3">
      <p className="mb-2 border-b border-[#ddd] pb-1 font-semibold">Custom Fields</p>
      {defs.map((field) => (
        <label key={field.id} className="mb-2 block">
          <span className="text-[10px] font-bold tracking-wide text-[#888] uppercase">{field.name === "SpousePartner Birth Date" ? "Spouse/Partner Birth Date" : field.name}</span>
          <input className={inputCls} value={values[field.id] || ""} onChange={(event) => {
            const next = { ...values, [field.id]: event.target.value };
            setValues(next);
            void fetch(`/api/office/lead-fields/${encodeURIComponent(leadId)}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ fields: { [field.id]: event.target.value } }),
            });
          }} />
        </label>
      ))}
    </div>
  );
}

function CustomFieldValues({ leadId, editing }: { leadId: string; editing: boolean }) {
  const [defs, setDefs] = useState<{ id: string; name: string; type: string }[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      const seeded = [
        { id: "birthdate", name: "Birthdate", type: "Date" },
        { id: "birthday", name: "Birthday", type: "Date" },
        { id: "main-birth", name: "Main Contact Birth Date", type: "Date" },
        { id: "move-in", name: "Move In Date", type: "Date" },
        { id: "spouse-birth", name: "Spouse/Partner Birth Date", type: "Date" },
      ];
      const saved = Array.isArray(prefs.customFieldDefs) ? prefs.customFieldDefs as { id: string; name: string; type: string }[] : seeded;
      setDefs(saved);
    });
    void fetch(`/api/office/lead-fields/${encodeURIComponent(leadId)}`, { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { fields?: Record<string, string> } | null;
      const custom = data?.fields?.customFields;
      if (!custom) return;
      try { setValues(JSON.parse(custom) as Record<string, string>); } catch { /* ignore malformed saved values */ }
    });
  }, [leadId]);
  if (!defs.length) return null;
  function save(next: Record<string, string>) {
    setValues(next);
    void fetch(`/api/office/lead-fields/${encodeURIComponent(leadId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { customFields: JSON.stringify(next) } }),
    });
  }
  return (
    <div className="mt-3">
      <p className="mb-2 border-b border-[#ddd] pb-1 text-[12px] font-semibold">Custom Fields</p>
      {defs.map((field) => (
        <label key={field.id} className="mb-2 block text-[12px]">
          {field.name}
          {editing ? (
            field.type === "True/False" ? (
              <select className={inputCls} value={values[field.id] || ""} onChange={(event) => save({ ...values, [field.id]: event.target.value })}>
                <option value="">-</option>
                <option>True</option>
                <option>False</option>
              </select>
            ) : (
              <input className={inputCls} type={field.type === "Date" ? "date" : field.type === "Number" ? "number" : "text"} value={values[field.id] || ""} onChange={(event) => save({ ...values, [field.id]: event.target.value })} />
            )
          ) : <p className="text-[13px]">{values[field.id] || "-"}</p>}
        </label>
      ))}
    </div>
  );
}

function InfoTab({
  row,
  assignChoices,
  onAssign,
  onTrash,
}: {
  row: Row;
  assignChoices: { agents: string[]; partners: string[]; listing: string[] };
  onAssign: (id: string, assign: Assign) => void;
  onTrash: () => void;
}) {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [edit, setEdit] = useState(false);
  const saved = state.info[row.id] ?? {};
  const [form, setForm] = useState({
    first: saved.first || row.name.split(" ")[0] || "",
    last: saved.last || row.name.split(" ").slice(1).join(" "),
    email: saved.email || row.email,
    email2: saved.email2 || "",
    cell: saved.cell || row.phone,
    home: saved.home || "",
    work: saved.work || "",
    address: saved.address || "",
    city: saved.city || row.city,
    state: saved.state || "BC",
    zip: saved.zip || "",
    timezone: saved.timezone || "America/Vancouver",
    recruit: saved.recruit || (row.type === "Recruit" ? "Yes" : "No"),
    sold: saved.sold || "",
    timeframe: TIMEFRAMES.includes(saved.timeframe as (typeof TIMEFRAMES)[number]) ? saved.timeframe : "Not specified",
    source: saved.source || "(Select a Source)",
    relation: saved.relation || "Not specified",
  });
  useEffect(() => {
    void fetch(`/api/office/lead-fields/${encodeURIComponent(row.id)}`, { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { fields?: Record<string, string> } | null;
      if (!data?.fields) return;
      setForm((current) => ({ ...current, ...data.fields }));
    });
  }, [row.id]);
  const fields: [string, keyof typeof form][] = [
    ["First Name", "first"], ["Last Name", "last"], ["Email", "email"], ["Secondary Contact Email (EMAIL CC)", "email2"],
    ["Cell Phone", "cell"], ["Home Phone", "home"], ["Work Phone", "work"], ["Address", "address"],
    ["City", "city"], ["State", "state"], ["ZIP", "zip"], ["Timezone", "timezone"],
    ["Recruit Lead", "recruit"], ["Sold Price", "sold"],
  ];
  return (
    <div className="border border-[#e5e5e5] bg-white p-3 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-[#1c93b5]">Details</h3>
        <Btn kind="teal" onClick={() => {
          if (edit) {
            update((current) => ({ ...current, info: { ...current.info, [row.id]: form } }));
            void fetch(`/api/office/lead-fields/${encodeURIComponent(row.id)}`, {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ fields: form }),
            }).then(async (response) => {
              const data = (await response.json().catch(() => null)) as { message?: string } | null;
              chrome.toast(response.ok ? "Lead info saved." : data?.message || "Lead info was not saved.");
            });
          }
          setEdit((value) => !value);
        }}>{edit ? "Save" : "Edit"}</Btn>
      </div>
      <div className="space-y-4 text-[12px]">
        <div>
          <p className="mb-2 border-b border-[#ddd] pb-1 text-[12px] font-semibold">Details</p>
          <div className="grid gap-x-6 md:grid-cols-2">
          {fields.map(([label, key]) => (
            <div key={key} className="mb-2">
              <p className="text-[10px] font-bold tracking-wide text-[#888] uppercase">{label}</p>
              {edit ? <input className={inputCls} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /> : <p className="text-[13px]">{key === "timezone" ? (form.timezone === "America/Vancouver" || form.timezone === "America/Edmonton" ? form.timezone === "America/Edmonton" ? "MST" : "PST" : "-") : (form[key] || "-")}</p>}
            </div>
          ))}
          </div>
          <button type="button" className="mt-2 inline-flex items-center gap-1 bg-[#eee] px-2 py-1 text-[12px] text-[#555]" onClick={onTrash}><svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M3 4h10M6 4V3h4v1M5 4l.6 9h4.8L11 4" /></svg> Trash</button>
        </div>
        <div>
          <p className="mb-2 border-b border-[#ddd] pb-1 font-semibold">Assignment</p>
          {(["agent", "partner", "listing"] as const).map((slot) => (
            <div key={slot} className="mb-1">
              <p className="text-[10px] font-bold tracking-wide text-[#888] uppercase">{slot === "agent" ? "AGENT ASSIGNED" : slot === "partner" ? "PARTNER ASSIGNED" : "LISTING AGENT ASSIGNED"}</p>
              <Menu
                label={<span className="inline-flex h-7 items-center rounded border border-[#ccc] bg-white px-2 text-[12px] text-[#1c93b5]">{row.assigned[slot] || "-"}</span>}
                items={(slot === "listing" ? assignChoices.listing : slot === "partner" ? assignChoices.partners : assignChoices.agents).map((name) => ({
                  label: name,
                  onClick: () => onAssign(row.id, { ...row.assigned, [slot]: name }),
                }))}
              />
            </div>
          ))}
        </div>
        <div>
          <p className="mb-2 border-b border-[#ddd] pb-1 font-semibold">User Data</p>
          {([
            ["Timeframe to Buy", "timeframe", TIMEFRAMES],
            ["Secondary contact relation", "relation", CONTACT_RELATIONS],
            ["Source", "source", LEAD_SOURCES],
          ] as const).map(([label, key, options]) => (
            <div key={key} className="mb-1">
              <p className="text-[10px] font-bold tracking-wide text-[#888] uppercase">{label}</p>
              {edit ? (
                <select className={inputCls} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })}>
                  {options.map((item) => <option key={item}>{item}</option>)}
                </select>
              ) : <p>{form[key] || "Not specified"}</p>}
            </div>
          ))}
          {[
            ["Registered", row.registered || "-"],
            ["Inquiry Count", String(row.inq)],
            ["Last Login", row.lastLogin || "-"],
            ["Login Count", String(row.logins)],
            ["Last Touch", row.lastTouch || "-"],
            ["DISC Profile", "-"],
            ["Favorite City", row.city || "-"],
            ["Pre-Qualified", "Not specified"],
            ["Source Page", row.source || "-"],
            ["House to Sell", "No · View/Edit"],
            ["Timeframe to Sell", "Not specified"],
            ["First Time Buyer", "Not specified"],
            ["IP Address", "-"],
          ].map(([label, value]) => (
            <div key={label} className="mb-1">
              <p className="text-[10px] font-bold tracking-wide text-[#888] uppercase">{label}</p>
              <p>{value}</p>
            </div>
          ))}
        </div>
        <div>
          <p className="mt-3 border-b border-[#ddd] pb-1 text-[12px] font-semibold">Secondary Contact</p>
          <p className="mt-1 text-[12px]">{form.email2 || "No secondary contact."}</p>
          <div className="mt-1 flex gap-2">
            <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => setEdit(true)}>Edit</button>
            <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => setForm({ ...form, email2: "" })}>Clear</button>
          </div>
        </div>
        <LeadCustomFields leadId={row.id} />
        <p className="mt-2 text-[11px] text-[#888]">*This site is not designed or intended to collect sensitive confidential customer information or non-public personal information, such as: social security numbers, driver&apos;s license numbers, financial account numbers, etc. Do not enter or transmit sensitive confidential customer information or non-public personal information in the text fields or comment boxes on this site.</p>
      </div>
    </div>
  );
}

function Conversation({
  row,
  onLog,
}: {
  row: Row;
  onLog: (row: Row, kind: "call" | "text" | "email" | "note", title: string, body?: string, noteKind?: "Call" | "General", pinned?: boolean) => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [muted, setMuted] = useState(false);
  const [more, setMore] = useState(false);
  const chrome = useChrome();
  const { state } = useCinc();
  const texts = state.calls.filter((call) => call.leadId === row.id && call.kind === "text");
  return (
    <div>
      <button type="button" className="rounded-full bg-[#1c93b5] px-3 py-1 text-[12px] text-white" onClick={() => box.current?.focus()}>Text</button>
      <div className="mt-2 border border-[#e5e5e5] bg-white p-3 shadow-sm">
        <textarea ref={box} className="h-16 w-full border border-[#eee] px-2 py-2 text-[13px] outline-none focus:border-[#1c93b5]" placeholder="Enter message" maxLength={320} value={body} onChange={(event) => setBody(event.target.value)} />
        <div className="mt-2 flex items-center gap-2 bg-[#f6f6f6] p-2">
          <span className="text-[12px] text-[#888]">{body.length}/320</span>
          <button type="button" className="ml-auto bg-[#1c93b5] px-3 py-1 text-[12px] text-white" onClick={() => {
            if (!body.trim()) return;
            if (muted) { chrome.toast("This conversation is muted."); return; }
            onLog(row, "text", "Text sent", body.trim());
            setBody("");
            chrome.toast("Reply sent.");
          }}>Reply</button>
          <button type="button" className={`px-3 py-1 text-[12px] ${muted ? "bg-[#1c93b5] text-white" : "bg-[#ddd] text-[#555]"}`} onClick={() => { setMuted((value) => !value); chrome.toast(muted ? "Unmuted." : "Muted."); }}>Mute</button>
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[#999]">Images shown below were sent directly by a lead via SMS/MMS. These images have not been reviewed by CINC and may contain inappropriate content. <button type="button" className="text-[#1c93b5]" onClick={() => setMore((value) => !value)}>{more ? "See less" : "See more"}</button></p>
      {more ? <p className="text-[11px] text-[#888]">Review picture messages before forwarding them. CINC does not scan SMS/MMS images.</p> : null}
      {texts.length ? texts.map((text) => (
        <article key={text.id} className="mt-2 border border-[#eee] bg-white p-3">
          <p className="text-[12px] text-[#888]">{text.at.replace(", ", " at ")}</p>
          <p className="mt-2 text-[13px]">{text.body || "Text"}</p>
        </article>
      )) : (
        <div className="mt-3 border border-[#eee] bg-white py-10 text-center">
          <svg viewBox="0 0 120 90" className="mx-auto h-24 w-32 text-[#b7e0ea]">
            <ellipse cx="60" cy="48" rx="36" ry="18" fill="currentColor" />
            <circle cx="46" cy="36" r="14" fill="#8fd0c8" />
            <circle cx="70" cy="34" r="16" fill="#7ec8e0" />
            <rect x="40" y="52" width="40" height="22" rx="8" fill="#6bb7a8" />
            <circle cx="52" cy="40" r="2" fill="#243238" />
            <circle cx="64" cy="40" r="2" fill="#243238" />
          </svg>
          <p className="mt-2 text-[16px] text-[#888]">It&apos;s quiet in here.</p>
        </div>
      )}
    </div>
  );
}

function FilterDrawer(props: {
  showAll: boolean;
  setShowAll: (value: boolean) => void;
  filterQuery: string;
  setFilterQuery: (value: string) => void;
  checks: string[];
  setChecks: (value: string[]) => void;
  count: number;
  onClose: () => void;
  onClear: () => void;
  onSave: () => void;
  dirty: boolean;
  stage: string;
  setStage: (value: string) => void;
  agent: string;
  setAgent: (value: string) => void;
  type: string;
  setType: (value: string) => void;
  source: string;
  setSource: (value: string) => void;
  valid: string;
  setValid: (value: string) => void;
  verified: string;
  setVerified: (value: string) => void;
  includeLabels: string;
  excludeLabels: string;
  mustLabels: string;
  setInclude: (value: string) => void;
  setExclude: (value: string) => void;
  setMust: (value: string) => void;
}) {
  const list = (props.showAll ? FILTER_ALL : FILTER_CHECKS).filter((item) => item.toLowerCase().includes(props.filterQuery.toLowerCase()));
  const toggle = (item: string) => props.setChecks(props.checks.includes(item) ? props.checks.filter((check) => check !== item) : [...props.checks, item]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);
  return (
    <div className="fixed inset-0 z-50 bg-black/20" onMouseDown={props.onClose}>
      <aside className="absolute top-0 right-0 flex h-full w-[352px] flex-col bg-white shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#eee] px-4 py-3">
          <h2 className="text-[16px] font-semibold">Lead Criteria</h2>
          <button type="button" className="inline-flex items-center gap-1 text-[13px] text-[#555]" onClick={props.onClose}>Hide <span aria-hidden>›</span></button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-4 py-3 text-[13px]">
          <div className="mb-2 flex items-center justify-between">
            <p className="font-semibold">Filters</p>
            {props.showAll ? <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => props.setShowAll(false)}>Collapse</button> : null}
          </div>
          {props.showAll ? <input className={`${inputCls} mb-2`} placeholder="Search filters…" value={props.filterQuery} onChange={(event) => props.setFilterQuery(event.target.value)} /> : null}
          {list.map((item) => (
            <label key={item} className="flex items-center gap-2 py-1.5 text-[13px]">
              <input type="checkbox" checked={props.checks.includes(item)} onChange={() => toggle(item)} />
              {item}
            </label>
          ))}
          <button type="button" className="mt-1 text-[#1c93b5]" onClick={() => props.setShowAll(!props.showAll)}>{props.showAll ? "Show Fewer" : "+ Show All"}</button>
          {props.checks.includes("Assigned Agent") ? <select className={`${inputCls} mt-2`} value={props.agent} onChange={(event) => props.setAgent(event.target.value)}><option>Any</option>{TEAM.map((name) => <option key={name}>{name}</option>)}</select> : null}
          {props.checks.includes("Lead Type") ? <select className={`${inputCls} mt-2`} value={props.type} onChange={(event) => props.setType(event.target.value)}><option>Any</option><option>Buyer</option><option>Seller</option><option>Partial</option><option>Recruit</option></select> : null}
          {props.checks.includes("Source") ? <select className={`${inputCls} mt-2`} value={props.source} onChange={(event) => props.setSource(event.target.value)}><option>Any</option>{LEAD_SOURCES.filter((item) => item !== "(Select a Source)").map((item) => <option key={item}>{item}</option>)}</select> : null}
          {props.checks.includes("Contact Validity") ? <select className={`${inputCls} mt-2`} value={props.valid} onChange={(event) => props.setValid(event.target.value)}><option>Any</option><option>Valid</option><option>Invalid</option></select> : null}
          {props.checks.includes("RealVerified Lead") ? <select className={`${inputCls} mt-2`} value={props.verified} onChange={(event) => props.setVerified(event.target.value)}><option>Any</option><option>Verified</option></select> : null}
          <p className="mt-3 font-semibold">Pipeline Stage</p>
          <select className={`${inputCls} mt-1`} value={props.stage} onChange={(event) => props.setStage(event.target.value)}>
            <option>Any</option>
            {PIPELINES.map((stage) => <option key={stage}>{stage}</option>)}
          </select>
          <p className="mt-4 font-semibold">Include Any With These Labels</p>
          <input className={`${inputCls} mt-1`} placeholder="Select labels" value={props.includeLabels} onChange={(event) => props.setInclude(event.target.value.toUpperCase().slice(0, 1))} />
          <p className="mt-3 font-semibold">Exclude Any With These Labels</p>
          <input className={`${inputCls} mt-1`} placeholder="Select labels" value={props.excludeLabels} onChange={(event) => props.setExclude(event.target.value.toUpperCase().slice(0, 1))} />
          <p className="mt-3 font-semibold">Must Have Each of These Labels</p>
          <input className={`${inputCls} mt-1`} placeholder="Select labels" value={props.mustLabels} onChange={(event) => props.setMust(event.target.value.toUpperCase())} />
          <a href={`${"/dashboard/spa"}#leads/labels`} className="mt-3 inline-block text-[#1c93b5]">Manage Labels</a>
        </div>
        <div className="border-t border-[#eee] p-3">
          <button type="button" className="mb-2 h-9 w-full bg-[#1c93b5] text-[13px] text-white" onClick={props.onClose}>Show {props.count} Results</button>
          <div className="flex gap-2">
            <button type="button" disabled={!props.dirty} className="inline-flex h-8 flex-1 items-center justify-center gap-1 bg-[#ececec] text-[13px] text-[#444] disabled:opacity-50" onClick={props.onSave}>
              <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d="M3 2h8l3 3v9H3V2zm2 1v4h6V3H5zm1 7h4v3H6v-3z" /></svg>
              Save
            </button>
            <button type="button" className="inline-flex h-8 flex-1 items-center justify-center gap-1 bg-[#ececec] text-[13px] text-[#444]" onClick={props.onClear}>
              <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M4 4l8 8M12 4l-8 8" /></svg>
              Clear All
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

function AddLeadModal({ onClose, onSave }: { onClose: () => void; onSave: (input: { name: string; email: string; phone: string; first: string; last: string }) => void }) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [type, setType] = useState("Buyer");
  const [area, setArea] = useState("Vancouver");
  const [propertyType, setPropertyType] = useState("Condo");
  const [error, setError] = useState("");
  const prices = propertyType === "House" ? ["Under $1.2M", "$1.2M–$2M", "$2M–$3.5M", "$3.5M+"] : propertyType === "Townhouse" ? ["Under $800k", "$800k–$1.2M", "$1.2M–$2M", "$2M+"] : ["Under $600k", "$600k–$900k", "$900k–$1.5M", "$1.5M+"];
  const neighbourhoods = area === "Vancouver" ? ["Downtown", "Kitsilano", "Mount Pleasant", "Dunbar"] : area === "Burnaby" ? ["Metrotown", "Brentwood", "The Heights"] : ["City centre", "Waterfront", "Family neighbourhood"];
  return (
    <ModalFrame title="Add New Lead" onClose={onClose}>
      {error ? <p role="alert" className="mb-3 bg-[#fde7ec] px-2 py-2 text-[13px] text-[#c62828]">{error}</p> : null}
      <Field label="First name"><input className={inputCls} value={first} onChange={(event) => setFirst(event.target.value)} /></Field>
      <Field label="Last name"><input className={inputCls} value={last} onChange={(event) => setLast(event.target.value)} /></Field>
      <Field label="Email"><input className={inputCls} value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
      <Field label="Cell phone"><input className={inputCls} value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
      <Field label="Lead type"><select className={inputCls} value={type} onChange={(event) => setType(event.target.value)}><option>Buyer</option><option>Seller</option><option>Both</option></select></Field>
      <Field label="Area"><select className={inputCls} value={area} onChange={(event) => setArea(event.target.value)}><option>Vancouver</option><option>Burnaby</option><option>Surrey</option><option>Richmond</option></select></Field>
      <Field label="Neighbourhood"><select className={inputCls}>{neighbourhoods.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Property type"><select className={inputCls} value={propertyType} onChange={(event) => setPropertyType(event.target.value)}><option>Condo</option><option>Townhouse</option><option>House</option></select></Field>
      <Field label="Price"><select className={inputCls}>{prices.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => {
          if (!first.trim() || !last.trim()) { setError("Enter a first and last name."); return; }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid email."); return; }
          if (phone.trim() && phone.replace(/\D/g, "").length < 10) { setError("Enter a 10-digit cell phone, or leave it blank."); return; }
          onSave({ name: `${first.trim()} ${last.trim()}`, email: email.trim(), phone, first: first.trim(), last: last.trim() });
        }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function visibleActivity(body?: string) {
  return (body || "")
    .replace(/(?:^|[·\n]\s*)Landing:\s*[^·\n]*/g, "")
    .replace(/(?:^|[·\n]\s*)Referrer:\s*[^·\n]*/g, "")
    .replace(/\s*·\s*·\s*/g, " · ")
    .replace(/^\s*·\s*|\s*·\s*$/g, "")
    .trim();
}

function noteText(body: string, people: string[] = []) {
  const clean = body.replace(/^(?:Call|General|Email|Other):\s+/, "").trim();
  return people.length ? `${clean} (notify ${people.join(", ")})` : clean;
}

function NoteModal({ onClose, onSave, initial = "" }: { onClose: () => void; onSave: (body: string, pinned?: boolean, noteKind?: "Call" | "General") => void; initial?: string }) {
  const [body, setBody] = useState(noteText(initial));
  const [kind, setKind] = useState("Call");
  const [pinned, setPinned] = useState(false);
  return (
    <ModalFrame title="Add a note" onClose={onClose}>
      <textarea className="h-24 w-full border border-[#ccc] p-2 text-[13px]" placeholder="Add a note..." value={body} onChange={(event) => setBody(event.target.value)} />
      <div className="mt-2 text-[13px]">
        <label className="mr-3"><input type="radio" checked={kind === "Call"} onChange={() => setKind("Call")} /> Call</label>
        <label className="mr-3"><input type="radio" checked={kind === "General"} onChange={() => setKind("General")} /> General</label>
        <label><input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} /> Pin</label>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={() => setBody("")}>Clear</Btn>
        <Btn kind="teal" disabled={!body.trim()} onClick={() => onSave(noteText(body), pinned, kind === "General" ? "General" : "Call")}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function NoteComposer({ onSave }: { onSave: (body: string, pinned?: boolean, noteKind?: "Call" | "General") => void }) {
  const [body, setBody] = useState("");
  const [kind, setKind] = useState("Call");
  const [pinned, setPinned] = useState(false);
  const [people, setPeople] = useState<string[]>([]);
  return (
    <div className="mb-2 border border-[#d5d5d5] bg-white p-2 text-[12px]">
      <textarea className="h-20 w-full border border-[#ccc] p-2" placeholder="Add a note..." value={body} onChange={(event) => setBody(event.target.value)} />
      <label className="mr-3"><input type="radio" checked={kind === "Call"} onChange={() => setKind("Call")} /> Call</label>
      <label className="mr-3"><input type="radio" checked={kind === "General"} onChange={() => setKind("General")} /> General</label>
      <label><input type="checkbox" checked={pinned} onChange={(event) => setPinned(event.target.checked)} /> Pin</label>
      <p className="mt-2 font-semibold">Select people to notify</p>
      <p className="text-[11px] text-[#888]">Agents</p>
      <div className="max-h-24 overflow-auto">
        {OFFICE_ROSTER.map((name) => (
          <label key={name} className="mr-2 block"><input type="checkbox" checked={people.includes(name)} onChange={() => setPeople((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name])} /> {name}</label>
        ))}
      </div>
      <p className="text-[11px] text-[#888]">Listing Agents: Casey Archibald · Partner</p>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => { setBody(""); setPinned(false); setPeople([]); setKind("Call"); }}>Clear</button>
        <button type="button" disabled={!body.trim()} className="text-[#1c93b5] disabled:opacity-40" onClick={() => { onSave(noteText(body, people), pinned, kind === "General" ? "General" : "Call"); setBody(""); }}>Save & Next</button>
        <button type="button" disabled={!body.trim()} className="text-[#1c93b5] disabled:opacity-40" onClick={() => { onSave(noteText(body, people), pinned, kind === "General" ? "General" : "Call"); setBody(""); }}>Save</button>
      </div>
    </div>
  );
}

const AUTOTRACK_LABELS = new Set(["Follow Up Reminders", "LinkedIn Spanish", "Market Reports", "Monthly", "Pause Autotrack", "REMOVE", "Spanish Lead", "Weekly"]);

function ApplyLabels({ selected, onClose, onApply }: { selected: string[]; onClose: () => void; onApply: (labels: string[]) => void }) {
  const chrome = useChrome();
  const catalog = useLabelCatalog();
  const [picked, setPicked] = useState(selected);
  const [group, setGroup] = useState(LABEL_GROUPS[0]?.name ?? "");
  const [query, setQuery] = useState("");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const groups = [...new Set(catalog.rows.map((row) => row.category))];
  const labels = catalog.rows.filter((row) => row.category === group && row.name.toLowerCase().includes(query.toLowerCase()) && (!selectedOnly || picked.includes(row.name)));
  return (
    <ModalFrame title="Apply Labels" onClose={onClose} wide>
      <div className="grid grid-cols-[180px_1fr] gap-3 text-[13px]">
        <div>
          <p className="font-bold">Groups</p>
          <p className="text-[11px] text-[#888]">Name A–Z</p>
          <label className="text-[12px]"><input type="checkbox" checked={selectedOnly} onChange={(event) => setSelectedOnly(event.target.checked)} /> Selected only ({picked.length})</label>
          {(groups.length ? groups : LABEL_GROUPS.map((item) => item.name)).map((item) => {
            const count = catalog.rows.filter((row) => row.category === item).length;
            return <button key={item} type="button" className={`mt-1 block w-full px-2 py-1 text-left ${group === item ? "bg-[#1c93b5] text-white" : ""}`} onClick={() => setGroup(item)}>{item} ({count} labels)</button>;
          })}
        </div>
        <div>
          <input className={inputCls} placeholder="Search labels" value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="mt-2 grid max-h-64 grid-cols-3 gap-2 overflow-auto">
            {labels.map((row) => (
              <button key={`${row.category}-${row.name}`} type="button" className={`border px-2 py-2 text-left text-[12px] ${picked.includes(row.name) ? "border-[#1c93b5] bg-[#e7f4f8]" : "border-[#eee]"}`} onClick={() => setPicked((current) => current.includes(row.name) ? current.filter((item) => item !== row.name) : [...current, row.name])}>
                <span className="mr-1 inline-block h-2 w-2 rounded-full bg-[#1c93b5]" />
                {row.name}{AUTOTRACK_LABELS.has(row.name) ? " *" : ""}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-3 flex justify-between text-[13px]">
        <button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<LabelManager onClose={chrome.closeModal} onChange={() => undefined} />)}>Manage labels</button>
        <div className="flex gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind="teal" onClick={() => onApply(picked)}>Apply</Btn>
        </div>
      </div>
    </ModalFrame>
  );
}

function LabelModal({ title, onClose, onSave }: { title: string; onClose: () => void; onSave: (label: string) => void }) {
  const [label, setLabel] = useState("");
  return (
    <ModalFrame title={title} onClose={onClose}>
      <Field label="Label"><input className={inputCls} value={label} onChange={(event) => setLabel(event.target.value)} /></Field>
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn kind="teal" onClick={() => label.trim() && onSave(label.trim())}>Save</Btn></div>
    </ModalFrame>
  );
}

function ChoiceModal({ title, options, onClose, onSave }: { title: string; options: string[]; onClose: () => void; onSave: (value: string) => void }) {
  const [value, setValue] = useState(options[0]);
  return (
    <ModalFrame title={title} onClose={onClose}>
      <select className={inputCls} value={value} onChange={(event) => setValue(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select>
      <div className="mt-3 flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn kind="teal" onClick={() => onSave(value)}>Save</Btn></div>
    </ModalFrame>
  );
}

function ReassignModal({
  agents,
  partners,
  listing,
  onClose,
  onSave,
}: {
  agents: string[];
  partners: string[];
  listing: string[];
  onClose: () => void;
  onSave: (assign: Assign) => void;
}) {
  const [assign, setAssign] = useState<Assign>({
    agent: agents.find((name) => name !== "Unassigned") || "Unassigned",
    partner: "Unassigned",
    listing: "Unassigned",
  });
  return (
    <ModalFrame title="Reassign Agents" onClose={onClose}>
      <Field label="Agent"><select className={inputCls} value={assign.agent} onChange={(event) => setAssign({ ...assign, agent: event.target.value })}>{agents.map((name) => <option key={name}>{name}</option>)}</select></Field>
      <Field label="Partner"><select className={inputCls} value={assign.partner} onChange={(event) => setAssign({ ...assign, partner: event.target.value })}>{partners.map((name) => <option key={name}>{name}</option>)}</select></Field>
      <Field label="Listing agent"><select className={inputCls} value={assign.listing} onChange={(event) => setAssign({ ...assign, listing: event.target.value })}>{listing.map((name) => <option key={name}>{name}</option>)}</select></Field>
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Cancel</Btn><Btn kind="teal" onClick={() => onSave(assign)}>Save</Btn></div>
    </ModalFrame>
  );
}

function LeadDealModal({ client, onClose }: { client: string; onClose: () => void }) {
  const { update } = useCinc();
  const chrome = useChrome();
  const [form, setForm] = useState({ address: "", price: "", potential: "" });
  return (
    <ModalFrame title="Add Deal" onClose={onClose}>
      <Field label="Client"><input className={inputCls} value={client} readOnly /></Field>
      <Field label="Address"><input className={inputCls} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
      <Field label="Price"><input className={inputCls} value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></Field>
      <Field label="Potential"><input className={inputCls} value={form.potential} onChange={(event) => setForm({ ...form, potential: event.target.value })} /></Field>
      <div className="flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => {
          update((current) => ({
            ...current,
            deals: [...current.deals, { id: uid("deal"), board: "purchases", stage: "showing", status: "Active", createdAt: Date.now(), client, address: form.address || "Address pending", price: form.price || "—", potential: form.potential || "—" }],
          }));
          chrome.toast("Deal added for this lead.");
          onClose();
        }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function NamePrompt({ title, label, onClose, onSave }: { title: string; label: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <ModalFrame title={title} onClose={onClose}>
      <Field label={label}><input className={inputCls} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => { if (name.trim()) onSave(name.trim()); }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function SkySlopeModal({ leadName, onClose, onOpen }: { leadName: string; onClose: () => void; onOpen: (packet: string) => void }) {
  const packets = ["Buyer Representation Agreement", "Listing Agreement", "Disclosure Statement", "Offer to Purchase"];
  return (
    <ModalFrame title="SkySlope Forms" onClose={onClose}>
      <p className="mb-2 text-[13px]">Choose a SkySlope packet for {leadName}.</p>
      <ul className="text-[13px]">
        {packets.map((packet) => (
          <li key={packet} className="flex items-center justify-between border-t border-[#eee] py-2">
            <span>{packet}</span>
            <button type="button" className="text-[#1c93b5]" onClick={() => onOpen(packet)}>Open</button>
          </li>
        ))}
      </ul>
      <div className="mt-3 text-right"><Btn onClick={onClose}>Close</Btn></div>
    </ModalFrame>
  );
}

function upcomingQuarter() {
  const now = new Date();
  const minutes = now.getMinutes();
  const add = minutes % 15 === 0 ? 15 : 15 - (minutes % 15);
  now.setMinutes(minutes + add, 0, 0);
  const hour = now.getHours();
  return { time: `${hour % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`, meridiem: hour >= 12 ? "PM" : "AM" };
}

function ReminderModal({ leadId, onClose, reminderId, initialTitle = "Call", initialDue = "" }: { leadId: string; onClose: () => void; reminderId?: string; initialTitle?: string; initialDue?: string }) {
  const { update } = useCinc();
  const chrome = useChrome();
  const office = useOfficeSession();
  const { leads } = useLeads();
  const lead = leads.find((item) => item.id === leadId);
  const parsed = initialTitle.match(/^(Call|Email|Other): (.*?)(?: — (.*))? \(([^,]+), ([^)]+)\)$/);
  const quarter = upcomingQuarter();
  const [kind, setKind] = useState(parsed?.[1] || "Call");
  const [name, setName] = useState(parsed?.[2] || (reminderId ? "" : initialTitle || "Call"));
  const [details, setDetails] = useState(parsed?.[3] || "");
  const dueParts = initialDue.match(/^(\d{4}-\d{2}-\d{2})(?: (\d{1,2}:\d{2}) (AM|PM)| Anytime)?/);
  const [date, setDate] = useState(dueParts?.[1] || new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(dueParts?.[2] || quarter.time);
  const [meridiem, setMeridiem] = useState(dueParts?.[3] || quarter.meridiem);
  const [anytime, setAnytime] = useState(initialDue.includes("Anytime"));
  const [notify, setNotify] = useState(parsed?.[4] || office.user?.name || "QA Audit");
  const [timing, setTiming] = useState(parsed?.[5] || "On Time");
  const [error, setError] = useState("");
  const leadName = lead?.name || CRM_LEADS.find((item) => item.id === leadId)?.name || "This lead";
  return (
    <ModalFrame title={reminderId ? "Edit Reminder" : "Add Reminder"} onClose={onClose} width="max-w-[900px]">
      <div className="grid grid-cols-[160px_1fr] items-center gap-x-3 gap-y-3 text-[13px]">
        <span className="text-right text-[#555]">Lead</span>
        <span>{leadName}</span>
        <span className="text-right text-[#555]">Type</span>
        <div>
          {["Call", "Email", "Other"].map((item) => <label key={item} className="mr-3"><input type="radio" checked={kind === item} onChange={() => { setKind(item); if (!reminderId) setName(item); }} /> {item}</label>)}
        </div>
        <span className="text-right text-[#555]">Name</span>
        <input className={inputCls} value={name} onChange={(event) => setName(event.target.value)} />
        <span className="self-start pt-1 text-right text-[#555]">Details</span>
        <textarea className="h-20 w-full border border-[#ccc] p-2 text-[13px]" placeholder="Enter a detailed description of the reminder..." value={details} onChange={(event) => setDetails(event.target.value)} />
        <span className="text-right text-[#555]">Date</span>
        <div className="flex flex-wrap items-center gap-2">
          <input className="h-[26px] w-[150px] rounded-[2px] border border-[#ccc] bg-white px-2 text-[13px]" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          <select className="h-[26px] w-[90px] rounded-[2px] border border-[#ccc] bg-white px-2 text-[13px]" disabled={anytime} value={time} onChange={(event) => setTime(event.target.value)}>{clockTimes().map((item) => <option key={item}>{item}</option>)}</select>
          <select className="h-[26px] w-[70px] rounded-[2px] border border-[#ccc] bg-white px-2 text-[13px]" disabled={anytime} value={meridiem} onChange={(event) => setMeridiem(event.target.value)}><option>AM</option><option>PM</option></select>
          <label className="inline-flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={anytime} onChange={(event) => setAnytime(event.target.checked)} /> Anytime</label>
        </div>
        <span className="text-right text-[#555]">Notify</span>
        <div className="flex flex-wrap items-center gap-2">
          <select className="h-[26px] w-[220px] rounded-[2px] border border-[#ccc] bg-white px-2 text-[13px]" value={notify} onChange={(event) => setNotify(event.target.value)}>{OFFICE_ROSTER.map((item) => <option key={item}>{item}</option>)}</select>
          <select className="h-[26px] w-[180px] rounded-[2px] border border-[#ccc] bg-white px-2 text-[13px]" value={timing} onChange={(event) => setTiming(event.target.value)}>{REMINDER_TIMING.map((item) => <option key={item}>{item}</option>)}</select>
        </div>
      </div>
      {error ? <p role="alert" className="mt-2 bg-[#fde7ec] px-2 py-1 text-[12px] text-[#c62828]">{error}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        {reminderId ? <Btn onClick={() => {
          chrome.openModal(<ModalFrame title="Delete this reminder?" onClose={chrome.closeModal}><p className="text-[13px]">This reminder will be removed.</p><div className="mt-3 flex justify-end gap-2"><Btn onClick={chrome.closeModal}>Cancel</Btn><Btn kind="teal" onClick={() => { update((current) => ({ ...current, reminders: current.reminders.filter((item) => item.id !== reminderId) })); chrome.toast("Reminder deleted."); chrome.closeModal(); onClose(); }}>Delete</Btn></div></ModalFrame>);
        }}>Delete</Btn> : null}
        <button type="button" className="h-9 min-w-[88px] bg-[#333] px-4 text-[13px] text-white" onClick={onClose}>Cancel</button>
        <Btn kind="teal" onClick={() => {
          if (!name.trim()) { setError("Enter a reminder name."); return; }
          if (!date) { setError("Choose a date."); return; }
          const dueDate = new Date(`${date}T12:00:00`);
          const dueLabel = Number.isNaN(dueDate.getTime()) ? date : dueDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
          const due = anytime ? dueLabel : `${dueLabel} at ${time} ${meridiem}`;
          const title = name.trim().replace(/^(?:Call|Email|Other):\s+/, "");
          update((current) => ({
            ...current,
            reminders: reminderId
              ? current.reminders.map((item) => item.id === reminderId ? { ...item, title, due, day: kind.toUpperCase(), leadName: leadName || item.leadName, notify, createdBy: item.createdBy || office.user?.name || "QA Audit" } : item)
              : [...current.reminders, { id: uid("rem"), leadId, title, due, done: false, day: kind.toUpperCase(), leadName, notify, createdBy: office.user?.name || "QA Audit" }],
          }));
          chrome.toast(reminderId ? "Reminder updated." : "Reminder saved.");
          onClose();
        }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function ApptModal({ leadId, request, appointment, onClose }: { leadId: string; request?: boolean; appointment?: { id: string; title: string; when: string; agent?: string; eventType?: string; location?: string; end?: string; message?: string; isPrivate?: boolean }; onClose: () => void }) {
  const { update } = useCinc();
  const chrome = useChrome();
  const { leads } = useLeads();
  const lead = leads.find((item) => item.id === leadId);
  const today = new Date().toISOString().slice(0, 10);
  const assigned = "Casey Archibald";
  const [title, setTitle] = useState(appointment?.title || "");
  const [agent, setAgent] = useState(appointment?.agent || assigned);
  const [location, setLocation] = useState(appointment?.location || "");
  const [startDate, setStartDate] = useState(appointment?.when?.slice(0, 10) || today);
  const [startTime, setStartTime] = useState("12:00");
  const [startMeridiem, setStartMeridiem] = useState("PM");
  const [endDate, setEndDate] = useState(appointment?.end?.slice(0, 10) || today);
  const [endTime, setEndTime] = useState("1:00");
  const [endMeridiem, setEndMeridiem] = useState("PM");
  const [message, setMessage] = useState(appointment?.message || "");
  const [isPrivate, setPrivate] = useState(Boolean(appointment?.isPrivate));
  const [error, setError] = useState("");
  return (
    <ModalFrame title={appointment ? "Edit Appointment" : request ? "Add Appointment Request" : "Add Appointment"} onClose={onClose} width="max-w-[860px]" tone="charcoal">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 text-[13px]">
          <label className="block">Send To<input className={`${inputCls} mt-1`} value={lead?.name || ""} readOnly /></label>
          <label className="block">Agent
            <select className={`${inputCls} mt-1`} value={agent} onChange={(event) => setAgent(event.target.value)}>{OFFICE_ROSTER.map((item) => <option key={item}>{item}</option>)}</select>
          </label>
          <label className="block">Event<input className={`${inputCls} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Event Title" /></label>
          <label className="block">Location<input className={`${inputCls} mt-1`} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Event Location" /></label>
          <div>
            <p>Start</p>
            <div className="mt-1 flex items-center gap-1">
              <input className={inputCls} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
              <select className={inputCls} value={startTime} onChange={(event) => setStartTime(event.target.value)}>{clockTimes().map((item) => <option key={item}>{item}</option>)}</select>
              <select className={inputCls} value={startMeridiem} onChange={(event) => setStartMeridiem(event.target.value)}><option>AM</option><option>PM</option></select>
            </div>
          </div>
          <div>
            <p>End</p>
            <div className="mt-1 flex items-center gap-1">
              <input className={inputCls} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
              <select className={inputCls} value={endTime} onChange={(event) => setEndTime(event.target.value)}>{clockTimes().map((item) => <option key={item}>{item}</option>)}</select>
              <select className={inputCls} value={endMeridiem} onChange={(event) => setEndMeridiem(event.target.value)}><option>AM</option><option>PM</option></select>
            </div>
          </div>
          <label className="block"><input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} /> Set as private event</label>
        </div>
        <label className="block text-[13px]">Message<textarea className="mt-1 h-[280px] w-full border border-[#ccc] p-2 text-[13px]" value={message} onChange={(event) => setMessage(event.target.value)} /></label>
      </div>
      {error ? <p role="alert" className="mt-2 bg-[#fde7ec] px-2 py-1 text-[12px] text-[#c62828]">{error}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="h-9 min-w-[88px] bg-[#8a8a8a] px-4 text-[13px] font-semibold tracking-wide text-white" onClick={onClose}>CANCEL</button>
        <button type="button" className="h-9 min-w-[88px] bg-[#1c93b5] px-4 text-[13px] font-semibold tracking-wide text-white" onClick={() => {
          if (!title.trim()) { setError("Enter an event title."); return; }
          if (!startDate || !endDate) { setError("Choose a start and end date."); return; }
          const when = `${startDate} ${startTime} ${startMeridiem}`;
          const end = `${endDate} ${endTime} ${endMeridiem}`;
          const next = { title: title.trim(), when, end, agent, eventType: "Showing", location, message, isPrivate, leadId, request };
          update((current) => ({
            ...current,
            appointments: appointment
              ? current.appointments.map((item) => item.id === appointment.id ? { ...item, ...next } : item)
              : [...current.appointments, { id: uid("appt"), ...next }],
          }));
          chrome.toast(appointment ? "Appointment updated." : "Appointment saved.");
          onClose();
        }}>SAVE</button>
      </div>
    </ModalFrame>
  );
}
