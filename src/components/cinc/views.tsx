"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CRM_AGENT, CRM_LEADS, CRM_OPEN_HOUSES, CRM_PROPERTIES, CRM_TODAY_FEED } from "@/lib/cinc-crm";
import { statusLabel } from "@/lib/autotrack";
import { applyOfficeList, OFFICE_LISTS, sortColumnProps, type OfficeRow } from "@/lib/office-list";
import { OfficeListBar, useOfficeList } from "./office-list-bar";
import { useLeads } from "@/lib/leads";
import { AutoTrackWizard, loadAutoTracks } from "./autotrack-builder";
import { useChrome } from "./chrome-context";
import { useOfficeSession } from "./office-session";
import { OfficeGeneralSettings } from "./office-general";
import { go, href } from "./route";
import { INTEGRATIONS, NOTIFY_GROUPS, nowLabel, uid, useCinc, type Deal, type DealStage, type Mail, type Template } from "./store";
import { templateAudience } from "@/lib/cinc-lists";
import { leadMatchesListing } from "@/lib/buyer-match";
import { dealPotentialAmount, isQaTestTemplate, officeDateLabel, templateAudienceFromChecks } from "@/lib/office-display";
import { assigneeName, chartCity, leadPlace, leadSourceLabel, listCity, registeredAt } from "@/lib/lead-place";
import { AiSeoPanel, BillingPlaceholder, CustomFieldsPanel, DialerSettingsPanel, PageEditor, SearchSettingsPanel, ThemeLayoutPicker } from "./office-panels";
import { loadOfficePrefs, saveOfficePrefs } from "./office-prefs";
import { Btn, Caret, checkCls, EmptyArt, Field, IconMore, IconNext, IconPlus, IconPrev, inputCls, Menu, ModalFrame, useComposer } from "./ui";

const AGENT_NUMBER = "(604) 363-7858";
const MDID = "MM8D0000AAAA0000BBBB0000CCCC0001";

const toolBtn = "inline-flex h-[30px] items-center gap-1 rounded border border-[#d0d0d0] bg-white px-3 text-[14px] text-[#333] shadow-sm disabled:opacity-40";

function queuedMail(partial: Pick<Mail, "kind" | "to" | "subject" | "body"> & Partial<Pick<Mail, "folder" | "from" | "unread">>): Mail {
  return {
    id: uid("mail"),
    folder: partial.folder ?? "sent",
    kind: partial.kind,
    from: partial.from ?? "Kayla Gerak",
    to: partial.to,
    subject: partial.subject,
    body: partial.body,
    at: nowLabel(),
    unread: partial.unread,
  };
}

function openHouseWhen(when: string) {
  const match = when.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})/i);
  if (!match) return when;
  const date = new Date(`${match[1]} ${match[2]}, ${match[3]} 12:00:00`);
  if (Number.isNaN(date.getTime())) return when;
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  return when.replace(/^[A-Za-z]+,/, `${weekday},`);
}

function daysSinceRequested(at: string) {
  const parsed = Date.parse(at.replace(/\bat\b/i, ""));
  const days = Number.isNaN(parsed) ? 0 : Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
  return `${days} day${days === 1 ? "" : "s"} since requested`;
}

function Chevron() {
  return <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden className="text-[#888]"><path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" strokeWidth="1" /></svg>;
}

function ordinal(day: number) {
  const suffix = ["th", "st", "nd", "rd"];
  const value = day % 100;
  return `${day}${suffix[(value - 20) % 10] || suffix[value] || suffix[0]}`;
}

export function LaunchpadView({ team = false }: { team?: boolean }) {
  const { leads } = useLeads();
  const { state, update } = useCinc();
  const chrome = useChrome();
  const office = useOfficeSession();
  const [tab, setTab] = useState("Contact Requested");
  useEffect(() => {
    const reset = () => setTab("Contact Requested");
    window.addEventListener("cinc-launchpad-home", reset);
    return () => window.removeEventListener("cinc-launchpad-home", reset);
  }, []);
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("Awaiting Response");
  const [agentFilter, setAgentFilter] = useState("All agents");
  const launchList = useOfficeList("launchpad", "name", ["name", "type", "status", "agent", "when"]);
  const [pickedRequests, setPickedRequests] = useState<string[]>([]);
  const [prospect, setProspect] = useState("New Lead - P1");
  const [due, setDue] = useState("Due: Today and Overdue");
  const [flip, setFlip] = useState(false);
  const [openActs, setOpenActs] = useState<string[]>([]);
  const [trendType, setTrendType] = useState("All");
  const [trendSort, setTrendSort] = useState("Last Call Least Recent");
  const today = new Date();
  const weekday = today.toLocaleDateString("en-US", { weekday: "long" });
  const month = today.toLocaleDateString("en-US", { month: "long" });
  const dateLine = `${weekday}, ${month}`;
  const requests = [
    ...CRM_TODAY_FEED.map((item) => ({ ...item, sourceId: item.id })),
    ...leads
      .filter((lead) => lead.source === "showing_request" || lead.source === "ask_question")
      .map((lead) => ({
        id: lead.id,
        sourceId: lead.id,
        name: lead.name,
        at: "Just now",
        verified: lead.source === "registration",
        kind: lead.source === "showing_request" ? "Showing Request" : "Property Inquiry",
        message: lead.notes || lead.propertyAddress || "New website request",
        address: lead.propertyAddress || "Greater Vancouver",
        price: "",
        image: CRM_PROPERTIES[[... (lead.propertyAddress || lead.id)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % CRM_PROPERTIES.length].image,
        agent: "Website",
      })),
  ].map((item) => ({ ...item, agent: "agent" in item && item.agent ? item.agent : (item.id.charCodeAt(item.id.length - 1) % 2 === 0 ? "Kayla Gerak" : "Casey Archibald") }));
  const visible = requests.filter((item) => {
    const status = state.requests[item.id] ?? "awaiting";
    const statusLabel = status === "awaiting" ? "Awaiting Response" : status === "acted" ? "Acted On" : "Dismissed";
    const typeOk = typeFilter === "All" || item.kind === typeFilter;
    const statusOk = statusLabel === statusFilter;
    const agentOk = !team || agentFilter === "All agents" || item.agent === agentFilter;
    return typeOk && statusOk && agentOk;
  });
  const tabs = [
    ["Contact Requested", requests.filter((item) => (state.requests[item.id] ?? "awaiting") === "awaiting").length],
    ["Prospecting", 0],
    ["Lead Reminders", state.reminders.filter((item) => !item.done).length],
    ["Deal Reminders", 0],
    ["Trending Leads", 0],
  ] as const;

  const launchRecords: OfficeRow[] = visible.map((item) => ({
    name: item.name,
    email: "",
    type: item.kind,
    status: (state.requests[item.id] ?? "awaiting") === "awaiting" ? "Awaiting Response" : (state.requests[item.id] === "dismissed" ? "Dismissed" : "Acted On"),
    agent: String(item.agent || ""),
    city: item.address,
    price: 0,
    when: 0,
    count: 1,
    recent: 0,
    stage: "",
    channel: "",
    due: item.at,
    title: item.message,
    key: item.id,
  }));
  const arrangedRequests = applyOfficeList(launchRecords, OFFICE_LISTS.launchpad, launchList.query);
  const shownRequests = arrangedRequests.rows.flatMap((record) => {
    const item = visible.find((entry) => entry.id === record.key);
    return item ? [item] : [];
  });
  const openReminders = state.reminders.filter((item) => {
    if (item.done) return false;
    if (due === "Due Today") return item.due === "Today";
    if (due === "Due Next Week") return item.due === "Next week" || item.due === "Tomorrow";
    if (due === "Overdue") return /\d{4}/.test(item.due);
    if (due === "Due This Week") return item.due === "Today" || item.due === "Tomorrow" || /\d{4}/.test(item.due);
    return true;
  });
  return (
    <div className="bg-[#f7f7f7] px-3 pt-3 pb-8">
      <h1 className="text-[32px] font-bold text-[#243238]">Welcome back, {team ? "team" : [office.user?.firstName, office.user?.lastName].filter(Boolean).join(" ") || (office.user?.name?.includes(" ") ? office.user.name : "Casey Archibald")}.</h1>
      <p className="mt-1 text-[13px] text-[#555]">
        {dateLine} {ordinal(today.getDate())}. You have{" "}
        <a href={href.calendar} className="font-semibold text-[#1c93b5]">{state.appointments.filter((item) => item.when.startsWith(new Date().toISOString().slice(0, 10))).length} appointment{state.appointments.filter((item) => item.when.startsWith(new Date().toISOString().slice(0, 10))).length === 1 ? "" : "s"}</a> scheduled today.
      </p>
      <section className="mt-3 border border-[#e5e5e5] bg-white">
        <div className="flex flex-wrap items-end gap-1 border-b border-[#e5e5e5] px-3">
          {tabs.map(([label, count]) => (
            <button key={label} type="button" className={`h-12 px-4 text-[16px] ${tab === label ? "border-b-[3px] border-[#329bb9] font-semibold text-[#329bb9]" : "text-[#666]"}`} onClick={() => setTab(label)}>
              {label}
              {label === "Contact Requested" && count ? <span className="ml-1 rounded-full bg-[#d9363e] px-1.5 py-0.5 text-[10px] font-bold text-white">{count > 99 ? "99+" : count}</span> : null}
            </button>
          ))}
        </div>
        <div className="p-4">
          {tab === "Contact Requested" ? (
            <>
              <div className="mb-3 flex flex-wrap gap-3 text-[12px]">
                <Menu
                  label={<span className="inline-flex h-[34px] w-[190px] max-w-full items-center justify-between rounded border border-[#ccc] bg-white px-3 text-[14px] shadow-sm">Type: {typeFilter} <Chevron /></span>}
                  items={["All", "AI Ready", "Cash Offer Inquiry", "Etta Message", "HomePulse Inquiry", "Property Inquiry", "Showing Request"].map((label) => ({
                    label,
                    onClick: () => setTypeFilter(label),
                  }))}
                />
                <Menu
                  label={<span className="inline-flex h-[34px] w-[210px] max-w-full items-center justify-between rounded border border-[#ccc] bg-white px-3 text-[14px] shadow-sm">{statusFilter} <Chevron /></span>}
                  items={["Awaiting Response", "Acted On", "Dismissed"].map((label) => ({
                    label,
                    onClick: () => setStatusFilter(label),
                  }))}
                />
                {team ? (
                  <Menu
                    label={<span className="inline-flex h-[34px] w-[180px] items-center justify-between rounded border border-[#ccc] bg-white px-3 text-[14px] shadow-sm">{agentFilter} <Chevron /></span>}
                    items={["All agents", "Casey Archibald", "Kayla Gerak", "Website"].map((label) => ({ label, onClick: () => setAgentFilter(label) }))}
                  />
                ) : null}
              </div>
              {pickedRequests.length ? <button type="button" className="mb-2 h-8 bg-[#329bb9] px-3 text-white" onClick={() => { update((current) => ({ ...current, requests: { ...current.requests, ...Object.fromEntries(pickedRequests.map((id) => [id, "acted"])) } })); setPickedRequests([]); }}>Mark selected acted on</button> : null}
              {shownRequests.length ? shownRequests.map((item, index) => (
                <article key={item.id} className="relative mb-2 overflow-visible border border-[#c8c8c8] bg-white">
                  <div className="flex items-center gap-2 border-b border-[#eee] bg-white px-3 py-2">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="1.6" aria-hidden><rect x="4" y="5" width="16" height="15" rx="1" /><path d="M4 9h16M8 3v4M16 3v4" /></svg>
                    <span>
                      <a className="text-[14px] font-semibold text-[#1c93b5]" href={href.lead(item.sourceId)}>{item.name}</a>
                      <span className="mt-0.5 block text-[11px] text-[#888]">{item.at.replace(/\bAM\b/g, "am").replace(/\bPM\b/g, "pm")}</span>
                    </span>
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#2f6fed] text-white" title="Verified & unlocked lead"><svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5 6.2 12 13 4" /></svg></span>
                    <span className="ml-auto">
                      <Menu
                        align="end"
                        buttonLabel="Open Action Menu"
                        label={<span className="grid h-7 w-7 place-items-center text-[#666]"><IconMore /></span>}
                        items={[
                          { label: "Open lead", href: href.lead(item.sourceId) },
                          { label: "Mark Acted On", onClick: () => update((current) => ({ ...current, requests: { ...current.requests, [item.id]: "acted" } })) },
                          { label: "Dismiss", onClick: () => update((current) => ({ ...current, requests: { ...current.requests, [item.id]: "dismissed" } })) },
                        ]}
                      />
                    </span>
                  </div>
                  <p className="px-3 pt-2 text-[13px] font-semibold text-[#243238]">{item.kind}</p>
                  {item.message ? <p className="bg-[#f3f3f3] px-3 py-2 text-[12px] text-[#555]">{/[.!?]$/.test(item.message.trim()) ? item.message : `${item.message}.`}</p> : null}
                  <div className="flex items-start gap-3 p-3 max-md:flex-col">
                    <img src={CRM_PROPERTIES[index % CRM_PROPERTIES.length].image} alt="" width={150} height={100} className="h-[100px] w-[150px] shrink-0 object-cover max-md:h-auto max-md:w-full" />
                    <div className="min-w-0 flex-1">
                      <a className="block break-words text-[13px] font-bold text-[#1c93b5]" href={`/homedetails/bc/${encodeURIComponent((item.address.split(",")[1] || "vancouver").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"))}/${CRM_PROPERTIES[index % CRM_PROPERTIES.length].id}/${encodeURIComponent(item.address.toLowerCase().replace(/[^a-z0-9]+/g, "-"))}`}>{item.address}</a>
                      <p className="text-[12px]">{item.price}</p>
                    </div>
                  </div>
                </article>
              )) : <EmptyArt title="Congrats! All caught up on requests." body="Keep up the good work." />}
              {visible.length > shownRequests.length ? <p className="text-center text-[12px] text-[#888]">Showing {shownRequests.length} of {visible.length}.</p> : null}
            </>
          ) : null}
          {tab === "Prospecting" ? (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <select className="h-7 border border-[#ccc] text-[12px]" value={prospect} onChange={(event) => setProspect(event.target.value)}>
                  <option>New Lead - P1</option>
                  <option>Attempted Contact - P2 Call Again</option>
                  <option>Recent Login - P3 Call Active</option>
                </select>
                <button type="button" className="grid h-7 w-7 place-items-center bg-[#1c93b5] text-white" onClick={() => { setFlip((value) => !value); chrome.toast("Prospecting list refreshed."); }}>↻</button>
                <Menu label={<span className="inline-flex items-center gap-1 bg-[#1c93b5] px-2 py-1 text-[12px] text-white">Actions <Caret className="text-white" /></span>} items={[{ label: "Start a dialer campaign", href: href.dialer }]} />
              </div>
              <table className="w-full text-left text-[13px]">
                <thead className="text-[13px] text-[#555]"><tr><th className="py-2">Lead Name</th><th>Pipeline</th><th>Call Info</th><th>Last Login</th></tr></thead>
                <tbody>
                  {(flip ? [...leads].reverse() : leads).filter((lead) => !lead.trashed && !state.trashed.includes(lead.id)).slice(0, 4).map((lead) => (
                    <tr key={lead.id} className="border-t border-[#eee]">
                      <td className="py-2"><a className="text-[#1c93b5]" href={href.lead(lead.id)}>{lead.name}</a></td>
                      <td>{lead.status === "new" ? "New Lead" : lead.status === "contacted" ? "Contacted" : lead.status === "showing" ? "Appt Set" : lead.status === "nurture" ? "Active Client" : lead.status === "closed" ? "Past Client" : lead.status}</td>
                      <td>Last Call - Never / Total Calls - 0</td>
                      <td>—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {tab === "Lead Reminders" ? (
            <div>
              <div className="mb-3 flex items-center gap-2">
                <select className="h-8 border border-[#ccc] bg-white px-2 text-[12px]" value={due} onChange={(event) => setDue(event.target.value)}>
                  {["Due: Today and Overdue", "Due Today", "Due This Week", "Due Next Week", "Overdue"].map((option) => <option key={option}>{option}</option>)}
                </select>
                <a href={href.tasks} className="ml-auto bg-[#1c93b5] px-3 py-1.5 text-[12px] text-white">View All Reminders</a>
              </div>
              {openReminders.map((item) => (
                <article key={item.id} className="mb-2 flex items-start gap-3 border border-[#eee] bg-white p-3">
                  <button type="button" aria-label="Complete reminder" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-[#2e9e5b] text-[#2e9e5b]" onClick={() => update((current) => ({ ...current, reminders: current.reminders.map((reminder) => reminder.id === item.id ? { ...reminder, done: true } : reminder) }))}>✓</button>
                  <div className="min-w-0 flex-1">
                    <a className="font-semibold text-[#1c93b5]" href={href.lead(item.leadId)}>{reminderTitle(item.title, reminderLead(item.leadId, leads, item.leadName))}</a>
                    <p className="mt-1 inline-block bg-[#eef6f8] px-2 py-0.5 text-[12px] text-[#1c93b5]">{reminderLead(item.leadId, leads, item.leadName)}</p>
                    <p className="text-[12px] text-[#d9363e]">Overdue: {reminderWhen(item.due)}</p>
                  </div>
                  <Menu label={<span className="px-1 text-[#888]">⋯</span>} items={[{ label: "Open lead", href: href.lead(item.leadId) }, { label: "Complete", onClick: () => update((current) => ({ ...current, reminders: current.reminders.map((reminder) => reminder.id === item.id ? { ...reminder, done: true } : reminder) })) }]} />
                </article>
              ))}
              {!openReminders.length ? <p className="text-[13px] text-[#888]">No reminders for this range.</p> : null}
            </div>
          ) : null}
          {tab === "Deal Reminders" ? (
            <div className="grid place-items-center px-4 py-16 text-center">
              <p className="text-[18px] font-semibold text-[#243238]">You&apos;re all caught up on your Reminders!</p>
              <p className="mt-1 text-[13px] text-[#666]">Keep up the good work.</p>
            </div>
          ) : null}
          {tab === "Trending Leads" ? (
            <div>
              <div className="mb-3 flex gap-2 text-[12px]">
                <select className="h-7 border border-[#ccc]" value={trendType} onChange={(event) => setTrendType(event.target.value)}>
                  <option value="All">Type: All</option>
                  <option value="Buyer">Buyer</option>
                  <option value="Seller">Seller</option>
                </select>
                <button type="button" onClick={() => setOpenActs(openActs.length ? [] : CRM_TODAY_FEED.slice(0, 6).map((item) => item.id))}>Expand All ⇅</button>
                <select className="h-7 border border-[#ccc]" value={trendSort} onChange={(event) => setTrendSort(event.target.value)}>
                  <option value="Last Call Least Recent">Sort By: Last Call Least Recent</option>
                  <option value="Last Login">Sort By: Last Login</option>
                </select>
              </div>
              {[...CRM_TODAY_FEED.slice(0, 6)]
                .filter((item) => trendType === "All" || (trendType === "Buyer" ? item.kind === "Property Inquiry" : item.kind === "Showing Request"))
                .sort((a, b) => (trendSort === "Last Login" ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)))
                .map((item) => (
                <article key={item.id} className="mb-2 border border-[#eee] p-3">
                  <a className="font-semibold text-[#1c93b5]" href={href.lead(item.id)}>{item.name}</a>
                  <p className="text-[12px]">High Property Views</p>
                  <p className="text-[12px] text-[#888]">Last Call: —</p>
                  <button type="button" className="text-[12px] text-[#1c93b5]" onClick={() => setOpenActs((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])}>View Additional Activities (2)</button>
                  {openActs.includes(item.id) ? <p className="mt-1 text-[12px] text-[#666]">Viewed a listing · Saved a search</p> : null}
                </article>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

const CALL_ROWS = [
  ["Kayla Gerak", "Oct 21, 2026 at 3:49 PM", 39, 31, 0, 0],
  ["Casey Archibald", "Oct 21, 2026 at 2:11 PM", 34, 27, 0, 0],
  ["Anastasiia Borovyk", "Oct 21, 2026 at 11:04 AM", 15, 12, 0, 0],
  ["Kevin Barrett", "Oct 20, 2026 at 4:22 PM", 11, 9, 0, 0],
  ["Cassie Kang", "Oct 20, 2026 at 9:15 AM", 10, 8, 0, 0],
  ["Chantel Machnik", "Oct 19, 2026 at 6:40 PM", 1, 1, 0, 0],
] as const;

function callLoginDate(value: string) {
  const parsed = new Date(value.replace(" at ", " "));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function callInFrame(login: string, frame: string, customDays: number, now = new Date()) {
  const date = callLoginDate(login);
  if (!date) return frame !== "Today";
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (frame === "Today") return date >= start;
  if (frame === "Last 7 Days") return date >= new Date(start.getTime() - 6 * 86400000);
  if (frame === "Last 30 Days") return date >= new Date(start.getTime() - 29 * 86400000);
  if (frame === "This Month") return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  if (frame === "Last Month") {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return date.getFullYear() === prev.getFullYear() && date.getMonth() === prev.getMonth();
  }
  if (frame === "Custom") return date >= new Date(start.getTime() - Math.max(0, customDays - 1) * 86400000);
  return true;
}

export function CallSummaryView() {
  const chrome = useChrome();
  const [frame, setFrame] = useState("Today");
  const [agentFilter, setAgentFilter] = useState("All");
  const [customDays, setCustomDays] = useState(2);
  const [sortKey, setSortKey] = useState<"agent" | "login" | "calls" | "vm">("agent");
  const [dir, setDir] = useState<1 | -1>(1);
  const rows = [...CALL_ROWS].filter((row) => (agentFilter === "All" || row[0] === agentFilter) && callInFrame(row[1], frame, customDays)).sort((a, b) => {
    const av = sortKey === "agent" ? a[0] : sortKey === "login" ? a[1] : sortKey === "calls" ? a[2] : a[4];
    const bv = sortKey === "agent" ? b[0] : sortKey === "login" ? b[1] : sortKey === "calls" ? b[2] : b[4];
    return av < bv ? -dir : av > bv ? dir : 0;
  });
  function sort(key: typeof sortKey) {
    if (sortKey === key) setDir((value) => (value === 1 ? -1 : 1));
    else { setSortKey(key); setDir(1); }
  }
  const factor = frame === "Last 7 Days" ? 3 : frame === "Last 30 Days" || frame === "This Month" ? 6 : frame === "Custom" ? customDays : 4;
  const visibleRows = rows;
  return (
    <div className="p-4">
      <div className="border border-[#e5e5e5] bg-white p-3 shadow-sm">
        <div className="flex flex-wrap gap-2 text-[13px]">
        <Menu
          label={<span className="inline-flex h-8 items-center gap-1 border border-[#ccc] bg-white px-3">Timeframe: <b>{frame}</b> <Caret /></span>}
          items={["Today", "Last 7 Days", "Last 30 Days", "This Month", "Last Month", "Custom"].map((label) => ({
            label,
            onClick: () => {
              if (label === "Custom") {
                const days = window.prompt("Custom range in days", "14");
                const count = Number(days);
                if (!count) return;
                setCustomDays(Math.max(1, Math.round(count / 7)));
              }
              setFrame(label);
            },
          }))}
        />
        <Menu
          label={<span className="inline-flex h-8 items-center gap-1 border border-[#ccc] bg-white px-3">Agent: <b>{agentFilter}</b> <Caret /></span>}
          items={["All", ...CALL_ROWS.map((row) => row[0])].map((label) => ({ label, onClick: () => setAgentFilter(label) }))}
        />
        </div>
        <table className="mt-3 w-full border-collapse text-left text-[12px]">
          <thead className="bg-white text-[12px] font-bold text-black">
            <tr>
              {([["Agent", "agent"], ["Last Login", "login"], ["Call Logs", ""], ["Calls", "calls"], ["Voicemails", "vm"]] as const).map(([label, key]) => (
                <th key={label} className="border-b border-[#e5e5e5] px-2 py-2">
                  {key ? <button type="button" className="inline-flex items-center gap-1" onClick={() => sort(key)}>{label} <svg className="h-3 w-3" viewBox="0 0 12 12" aria-hidden><path d="M6 1v10M3 4l3-3 3 3M3 8l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg></button> : label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length ? null : <tr><td className="px-2 py-8 text-center" colSpan={5}><p className="text-[15px] font-semibold">No Results Found Matching Your Filters</p><p className="text-[13px] text-[#666]">Try selecting different filters to view your calls</p></td></tr>}
            {visibleRows.map((row) => (
              <tr key={row[0]} className="h-7 border-b border-[#eee]">
                <td className="px-2">{row[0]}</td>
                <td className="px-2">{row[1]}</td>
                <td className="px-2"><button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<ModalFrame title={`${row[0]} logs`} onClose={chrome.closeModal}><p className="text-[13px]">{row[2] * factor} sample calls in {frame}. Nothing is dialed.</p><div className="mt-3 text-right"><Btn kind="teal" onClick={chrome.closeModal}>Close</Btn></div></ModalFrame>)}>View Logs</button></td>
                <td className="px-2">{row[2] * factor} calls to <button type="button" className="font-bold text-[#1c93b5]" onClick={() => chrome.openModal(<ModalFrame title={`${row[0]} leads`} onClose={chrome.closeModal}><ul className="text-[13px]">{["Morgan Ellis", "Jordan Blake", "Avery Quinn"].slice(0, Math.max(1, Math.min(3, row[3]))).map((name) => <li key={name} className="border-b border-[#eee] py-1">{name}</li>)}</ul><div className="mt-3 text-right"><Btn kind="teal" onClick={chrome.closeModal}>Close</Btn></div></ModalFrame>)}>{row[3] * factor} Leads</button></td>
                <td className="px-2">{row[4] * (frame === "Today" ? 1 : factor)} voicemails to <span className="text-[#1c93b5]">{row[5] * (frame === "Today" ? 1 : factor)} Leads</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const PURCHASE_STAGES: { id: DealStage; label: string }[] = [
  { id: "showing", label: "Showing" },
  { id: "offer", label: "Offer Made" },
  { id: "contract", label: "Under Contract" },
  { id: "closed", label: "Closed" },
];
const LISTING_STAGES: { id: DealStage; label: string }[] = [
  { id: "prelisting", label: "Pre-Listing" },
  { id: "active", label: "Active" },
  { id: "pending", label: "Pending" },
  { id: "closed", label: "Closed" },
];

function DealDetail({ deal, board }: { deal?: Deal; board: "purchases" | "listings" }) {
  const { update } = useCinc();
  const chrome = useChrome();
  const stages = board === "listings" ? LISTING_STAGES : PURCHASE_STAGES;
  const [tab, setTab] = useState("Activity");
  if (!deal) {
    return (
      <div className="bg-white p-6">
        <a href={board === "listings" ? href.dealsListings : href.dealsPurchases} className="text-[13px] text-[#1c93b5]">Deals</a>
        <p className="mt-4 text-[14px]">This deal is no longer in the office.</p>
      </div>
    );
  }
  const currentDeal = deal;
  function editField(kind: "Address" | "Client" | "Price" | "Potential" | "Contract" | "Closing") {
    chrome.openModal(
      <DealActionModal kind={kind} onClose={chrome.closeModal} onSave={(text) => {
        update((current) => ({
          ...current,
          deals: current.deals.map((item) => {
            if (item.id !== currentDeal.id) return item;
            if (kind === "Address") return { ...item, address: text };
            if (kind === "Client") return { ...item, client: text };
            if (kind === "Price") return { ...item, price: text };
            if (kind === "Potential") return { ...item, potential: text };
            if (kind === "Contract") return { ...item, contractDate: text };
            return { ...item, closingDate: text };
          }),
        }));
        chrome.closeModal();
        chrome.toast(`${kind} saved.`);
      }} />
    );
  }
  return (
    <div className="bg-[#f5f5f5] p-4">
      <p className="text-[13px] text-[#888]">
        <a href={board === "listings" ? href.dealsListings : href.dealsPurchases} className="text-[#1c93b5]">Deals</a>
        <span> &gt; {board === "listings" ? "Listings" : "Purchases"}</span>
      </p>
      <DealBanner address={deal.address} />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3 bg-white p-4">
        <div>
          <h1 className="text-[20px] font-semibold">{deal.address || "Address pending"}</h1>
          <p className="text-[13px] text-[#555]">{deal.client}</p>
          <p className="text-[13px]">{deal.price}</p>
        </div>
        <select
          className="h-9 border border-[#e39b2b] bg-[#e39b2b] px-2 text-[13px] text-white"
          value={deal.stage}
          onChange={(event) => update((current) => ({ ...current, deals: current.deals.map((item) => item.id === deal.id ? { ...item, stage: event.target.value as DealStage } : item) }))}
        >
          {stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
        </select>
      </div>
      <div className="mt-3 flex gap-4">
        {(["Note", "Text", "Email", "Reminder"] as const).map((label) => (
          <button key={label} type="button" title={label} className="grid justify-items-center gap-1 text-[11px] font-semibold text-[#329bb9]" onClick={() => chrome.openModal(
            <DealActionModal
              kind={label}
              onClose={chrome.closeModal}
              onSave={(text) => {
                update((current) => ({
                  ...current,
                  deals: current.deals.map((item) => item.id === deal.id ? { ...item, activity: [...(item.activity ?? []), { id: uid("da"), kind: label, text, at: nowLabel() }] } : item),
                }));
                chrome.closeModal();
                chrome.toast(`${label} saved on this deal.`);
                setTab(label === "Reminder" ? "Reminders" : "Activity");
              }}
            />
          )}>
            <span className="grid h-12 w-12 place-items-center rounded-full border border-[#d7e8ee] bg-white text-[13px]">{label.slice(0, 1)}</span>
            {label}
          </button>
        ))}
      </div>
      <div className="mt-4 border border-[#e5e5e5] bg-white">
        <div className="flex border-b border-[#e5e5e5] text-[13px]">
          {["Activity", "Info", "Reminders"].map((label) => (
            <button key={label} type="button" className={tab === label ? "border-b-2 border-[#1c93b5] px-4 py-2 font-semibold text-[#1c93b5]" : "px-4 py-2 text-[#666]"} onClick={() => setTab(label)}>{label}</button>
          ))}
        </div>
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <section>
            <h2 className="font-semibold">Contacts</h2>
            <p className="mt-2 text-[13px]">{deal.client}</p>
            <p className="text-[12px] text-[#888]">{deal.agent || "Unassigned"}</p>
            {tab === "Info" ? (
              <>
                <h2 className="mt-4 font-semibold">Important Dates</h2>
                <table className="mt-2 w-full text-left text-[13px]">
                  <tbody>
                    {([
                      ["Created", new Date(deal.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }), ""],
                      ["Contract", deal.contractDate || "—", "Contract"],
                      ["Closing", deal.closingDate || "—", "Closing"],
                    ] as const).map(([label, value, kind]) => (
                      <tr key={label} className="border-b border-[#eee]">
                        <th className="py-2 pr-3 font-normal text-[#888]">{label}</th>
                        <td className="flex items-center justify-between gap-2 py-2">{value}{kind ? <button type="button" className="text-[#1c93b5]" aria-label={`Edit ${label}`} onClick={() => editField(kind)}>✎</button> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : null}
          </section>
          <section>
            <h2 className="font-semibold">{tab === "Info" ? "Deal Details" : tab === "Reminders" ? "Reminders" : "Activity"}</h2>
            {tab === "Info" ? (
              <table className="mt-2 w-full text-left text-[13px]">
                <tbody>
                  {([
                    ["Address", deal.address || "Address pending", "Address"],
                    ["Client", deal.client, "Client"],
                    ["Price", deal.price || "$--", "Price"],
                    ["Potential", dealPotentialAmount(deal.price, deal.commission, deal.potential) ? `$${dealPotentialAmount(deal.price, deal.commission, deal.potential).toLocaleString("en-CA")}` : "$--", "Potential"],
                    ["Stage", stages.find((stage) => stage.id === deal.stage)?.label || deal.stage, ""],
                  ] as const).map(([label, value, kind]) => (
                    <tr key={label} className="border-b border-[#eee]">
                      <th className="py-2 pr-3 font-normal text-[#888]">{label}</th>
                      <td className="flex items-center justify-between gap-2 py-2">{value}{kind ? <button type="button" className="text-[#1c93b5]" aria-label={`Edit ${label}`} onClick={() => editField(kind)}>✎</button> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {tab !== "Info" ? (
              <ul className="mt-2 space-y-2">
                {(deal.activity ?? []).filter((item) => tab === "Reminders" ? item.kind === "Reminder" : true).map((item) => (
                  <li key={item.id} className="border border-[#eee] p-2 text-[13px]"><span className="font-semibold">{item.kind}</span> · {item.text}<br /><span className="text-[11px] text-[#888]">{item.at}</span></li>
                ))}
                {!(deal.activity ?? []).filter((item) => tab === "Reminders" ? item.kind === "Reminder" : true).length ? <li className="text-[13px] text-[#666]">No current upcoming tasks assigned.</li> : null}
              </ul>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}

export function DealsView({ board, dealId }: { board: "purchases" | "listings"; dealId?: string }) {
  const { state, update, flushCrm, ready } = useCinc();
  const chrome = useChrome();
  const stages = board === "listings" ? LISTING_STAGES : PURCHASE_STAGES;
  const [status, setStatus] = useState("Active");
  const [created, setCreated] = useState("Anytime");
  const [sort, setSort] = useState("Reminder Due Date");
  const [agent, setAgent] = useState("All");
  const agents = ["All", "Casey Archibald", "Kayla Gerak", "Anastasiia Borovyk", "Kevin Barrett"];
  const dealList = useOfficeList(`deals-${board}`, "client", ["client", "stage", "price", "agent", "created"]);
  const [pickedDeals, setPickedDeals] = useState<string[]>([]);
  const deals = state.deals
    .filter((deal) => deal.board === board && (status === "All" || deal.status === status))
    .filter((deal) => agent === "All" || (deal.agent || "Unassigned") === agent)
    .filter((deal) => created === "Anytime" || Date.now() - deal.createdAt < (created === "Last 7 Days" ? 7 : 30) * 86400000)
    .sort((a, b) => sort === "Price" ? a.price.localeCompare(b.price) : b.createdAt - a.createdAt);
  const arrangedDeals = applyOfficeList(deals.map((deal) => ({
    name: deal.client,
    email: "",
    type: deal.board,
    status: deal.status,
    agent: deal.agent || "Unassigned",
    city: deal.address,
    price: Number(String(deal.price).replace(/[^0-9.]/g, "")) || 0,
    when: deal.createdAt,
    count: 1,
    recent: deal.createdAt,
    stage: deal.stage,
    channel: "",
    due: "",
    title: deal.client,
    key: deal.id,
  })), OFFICE_LISTS.deals, dealList.query);
  const visibleDeals = arrangedDeals.rows.flatMap((row) => {
    const deal = deals.find((item) => item.id === row.key);
    return deal ? [deal] : [];
  });

  const money = (amount: number) => (amount > 0 ? `$${amount.toLocaleString("en-CA")}` : "-");
  if (dealId) return <DealDetail deal={state.deals.find((deal) => deal.id === dealId)} board={board} />;
  if (!ready) return <p className="p-6 text-[13px] text-[#666]">Loading deals…</p>;
  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f5f5f5]">
      <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-end justify-between border-b border-[#e5e5e5] bg-white px-4 pt-2">
        <div className="flex gap-6 text-[15px]">
          <a href={href.dealsPurchases} className={board === "purchases" ? "border-b-[3px] border-[#329bb9] px-1 pb-3 font-semibold text-[#329bb9]" : "px-1 pb-3 text-[#666]"}>Purchases</a>
          <a href={href.dealsListings} className={board === "listings" ? "border-b-[3px] border-[#329bb9] px-1 pb-3 font-semibold text-[#329bb9]" : "px-1 pb-3 text-[#666]"}>Listings</a>
        </div>
        <div className="mb-2 flex gap-2">
          <button type="button" className="inline-flex h-10 items-center rounded border border-[#1c93b5] bg-white px-4 text-[15px] text-[#1c93b5] shadow-sm" onClick={() => chrome.openModal(<ModalFrame title="Advertise Listings" onClose={chrome.closeModal}><Field label="Subject"><input className={inputCls} defaultValue="Listings to advertise" /></Field><Field label="Message"><textarea className="h-20 w-full border border-[#ccc] p-2 text-[14px]" defaultValue="Share the current deal listings with matching leads." /></Field><div className="mt-3 text-right"><Btn kind="teal" onClick={() => { chrome.toast("Advertising request saved."); chrome.closeModal(); }}>Send</Btn></div></ModalFrame>)}>Advertise Listings</button>
          <button type="button" className="inline-flex h-10 items-center gap-2 rounded bg-[#329bb9] px-4 text-[16px] text-white shadow-sm" onClick={() => chrome.openModal(<DealModal board={board} onClose={chrome.closeModal} />)}>
            <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M8 3v10M3 8h10" /></svg>
            Add Deal
          </button>
        </div>
      </div>
      <div className="mb-3 flex w-full items-center gap-3 px-4 text-[15px]">
        <Menu className="w-[180px]" label={<span className={`${toolBtn} w-[180px] justify-between`}>Status: <b>{status}</b> <Caret /></span>} items={["Active", "Archived", "All"].map((label) => ({ label, onClick: () => setStatus(label) }))} />
        <Menu className="w-[190px]" label={<span className={`${toolBtn} w-[190px] justify-between`}>Created: <b>{created}</b> <Caret /></span>} items={["Anytime", "Last 7 Days", "Last 30 Days"].map((label) => ({ label, onClick: () => setCreated(label) }))} />
        <Menu className="w-[230px]" label={<span className={`${toolBtn} w-[230px] justify-between`}>Assigned Agent: <b>{agent}</b> <Caret /></span>} items={agents.map((label) => ({ label, onClick: () => setAgent(label) }))} />
        <Menu className="ml-auto" label={<span className={`${toolBtn} min-w-[180px] justify-between`}><svg className="h-3 w-3" viewBox="0 0 12 12" aria-hidden><path d="M6 1v10M3 4l3-3 3 3M3 8l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg> Sort By: <b>{sort}</b> <Caret /></span>} items={["Reminder Due Date", "Newest", "Price"].map((label) => ({ label, onClick: () => setSort(label) }))} />
      </div>
      {pickedDeals.length ? <button type="button" className="mb-2 ml-4 h-8 bg-[#d9363e] px-3 text-[13px] text-white" onClick={() => { update((current) => ({ ...current, deals: current.deals.filter((deal) => !pickedDeals.includes(deal.id)) })); setPickedDeals([]); void flushCrm().finally(() => chrome.toast("Selected deals deleted.")); }}>Delete selected</button> : null}
      <div className="relative grid min-h-0 flex-1 grid-cols-4 gap-4 px-4 pb-4">
        {stages.map((stage) => {
          const cards = visibleDeals.filter((deal) => deal.stage === stage.id);
          return (
            <section key={stage.id} className="flex min-h-[calc(100vh-220px)] flex-col border border-[#ddd] bg-[#f3f3f3]">
              <header className="bg-white px-3 py-3">
                <div className="flex items-baseline gap-2 text-[16px] font-bold tracking-wide text-black uppercase">
                  <span>{stage.label}</span>
                  <span className="text-[13px] font-normal text-[#888]">{cards.length}</span>
                </div>
                <p className="text-[12px] text-[#777]">{money(cards.reduce((sum, deal) => sum + (Number(String(deal.price).replace(/[^0-9.]/g, "")) || 0), 0))} | <span className="underline decoration-dotted">{money(cards.reduce((sum, deal) => sum + dealPotentialAmount(deal.price, deal.commission, deal.potential), 0))} Potential</span></p>
              </header>
              <div className="flex-1 space-y-2 bg-[#f3f3f3] px-2 py-2">
                {cards.map((deal) => (
                  <article key={deal.id} className="border border-[#eee] bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <a href={href.deal(deal.id)} className="text-[13px] font-semibold text-[#243238]">{deal.address || "--"}</a>
                      <Menu label={<span className="grid h-6 w-6 place-items-center text-[#888]" aria-label="Deal menu"><IconMore /></span>} items={[
                        { label: "Open", href: href.deal(deal.id) },
                        { label: "Delete", danger: true, onClick: () => { if (window.confirm(`Delete the deal for ${deal.client || deal.address}?`)) update((current) => ({ ...current, deals: current.deals.filter((item) => item.id !== deal.id) })); } },
                      ]} />
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[12px] text-[#555]"><svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="8" cy="5" r="2.4" /><path d="M3.5 13c.6-2.4 2.2-3.6 4.5-3.6s3.9 1.2 4.5 3.6" /></svg>{deal.client || "--"}</p>
                    <p className="flex items-center gap-1 text-[12px] text-[#1c93b5]"><svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M8 2v12M5.5 5.2c.6-1 1.6-1.5 2.6-1.5 1.5 0 2.6.8 2.6 2s-1.1 2-2.6 2-2.6.8-2.6 2 1.1 2 2.6 2c1 0 2-.5 2.6-1.5" /></svg>{deal.price && deal.price !== "$0" ? (String(deal.price).startsWith("$") ? deal.price : `$${deal.price}`) : "$--"}</p>
                    <p className="mt-1 flex items-center gap-2 text-[12px] text-[#555]"><span className="grid h-6 w-6 place-items-center rounded-full bg-[#d9d9d9] text-[10px] text-[#555]">{(deal.agent || deal.owner || "A").slice(0, 1)}</span>{deal.agent || deal.owner || "Unassigned"}</p>
                    <p className="mt-2 border-t border-[#eee] pt-2 text-[11px] text-[#888]">No current upcoming tasks assigned</p>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
        {!visibleDeals.length ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="pointer-events-auto bg-white px-8 py-5 text-center shadow-md">
              <p className="text-[15px] font-bold">No Deals Found Matching Your Filters</p>
              <p className="text-[13px] text-[#666]">Try selecting different filters to view your deals</p>
            </div>
          </div>
        ) : null}
      </div>
      </div>
    </div>
  );
}

function formatListingUpdated(value: string) {
  if (!value) return "Dec 23, 2026";
  if (/ago|yesterday|today|just now/i.test(value)) {
    const date = new Date();
    if (/yesterday/i.test(value)) date.setDate(date.getDate() - 1);
    else if (/(\d+)\s*days?\s*ago/i.test(value)) date.setDate(date.getDate() - Number(RegExp.$1));
    else if (/(\d+)\s*hours?\s*ago/i.test(value)) date.setHours(date.getHours() - Number(RegExp.$1));
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}/.test(value)) {
    return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }
  return value;
}

function catalogPhoto(address: string) {
  const key = address.toLowerCase().split(",")[0].trim();
  if (key.length < 4) return "";
  return CRM_PROPERTIES.find((item) => item.image && item.address.toLowerCase().includes(key))?.image || "";
}

function DealBanner({ address }: { address: string }) {
  const [photo, setPhoto] = useState(() => catalogPhoto(address));
  useEffect(() => {
    const local = catalogPhoto(address);
    if (local) setPhoto(local);
    void fetch("/api/listings?preview=1", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { properties?: { address?: string; image?: string }[] } | null;
      const key = address.toLowerCase().split(",")[0].trim();
      const match = data?.properties?.find((item) => item.image && key.length > 3 && item.address?.toLowerCase().includes(key));
      if (match?.image) setPhoto(match.image);
    }).catch(() => undefined);
  }, [address]);
  if (photo) return <img src={photo} alt="" className="mt-3 h-40 w-full object-cover" />;
  return (
    <div className="mt-3 grid h-40 place-items-center bg-[#d7e3ea] text-[#5c7c8c]">
      <svg width="72" height="56" viewBox="0 0 72 56" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M6 26 36 6l30 20v24H6V26z" />
        <path d="M28 50V32h16v18" />
      </svg>
    </div>
  );
}

function DealActionModal({ kind, onClose, onSave }: { kind: string; onClose: () => void; onSave: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <ModalFrame title={kind} onClose={onClose}>
      <Field label={kind}><textarea className="h-24 w-full border border-[#ccc] p-2 text-[13px]" value={text} onChange={(event) => setText(event.target.value)} placeholder={`Write the ${kind.toLowerCase()}`} /></Field>
      <div className="flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="blue" onClick={() => { if (text.trim()) onSave(text.trim()); }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function DealModal({ board, onClose }: { board: "purchases" | "listings"; onClose: () => void }) {
  const { update, flushCrm } = useCinc();
  const chrome = useChrome();
  const { leads } = useLeads();
  const stages = board === "listings" ? LISTING_STAGES : PURCHASE_STAGES;
  const [dealType, setDealType] = useState(board === "listings" ? "Listing" : "Purchase");
  const [stage, setStage] = useState(stages[0].id);
  const [leadQuery, setLeadQuery] = useState("");
  const [client, setClient] = useState("");
  const [owner, setOwner] = useState("");
  const [mls, setMls] = useState("");
  const [address, setAddress] = useState("");
  const [manual, setManual] = useState(false);
  const [noAddress, setNoAddress] = useState(false);
  const [commission, setCommission] = useState("3");
  const [price, setPrice] = useState("");
  const [closeDate, setCloseDate] = useState("");
  const [description, setDescription] = useState("");
  const ready = Boolean(dealType && stage && client && owner && (noAddress || address.trim() || mls.trim()));
  const matches = leads.filter((lead) => lead.name.toLowerCase().includes(leadQuery.toLowerCase())).slice(0, 6);
  return (
    <ModalFrame title="Add Deal" onClose={onClose} width="max-w-[720px]" tone="light">
      <div className="grid gap-3 text-[13px] md:grid-cols-2">
        <label>Deal Type<select className={`${inputCls} mt-1`} value={dealType} onChange={(event) => setDealType(event.target.value)}><option>Purchase</option><option>Listing</option></select></label>
        <label>Deal Stage<select className={`${inputCls} mt-1`} value={stage} onChange={(event) => setStage(event.target.value as DealStage)}>{stages.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label>Lead
          <input className={`${inputCls} mt-1`} placeholder="Search by Lead Name" value={leadQuery} onChange={(event) => { setLeadQuery(event.target.value); setClient(event.target.value); }} />
          {leadQuery && matches.length ? <span className="mt-1 block border border-[#eee] bg-white">{matches.map((lead) => <button key={lead.id} type="button" className="block w-full px-2 py-1 text-left hover:bg-[#f4f4f4]" onClick={() => { setClient(lead.name); setLeadQuery(lead.name); }}>{lead.name}</button>)}</span> : null}
        </label>
        <label>Deal Owner<select className={`${inputCls} mt-1`} value={owner} onChange={(event) => setOwner(event.target.value)}><option value="">Select a Deal Owner</option>{["Casey Archibald", "Kayla Gerak", "Anastasiia Borovyk", "Kevin Barrett"].map((name) => <option key={name}>{name}</option>)}</select></label>
        <div>
          <p>MLS Number or Address</p>
          {!manual && !noAddress ? <input className={`${inputCls} mt-1`} placeholder="Search MLS Number or Address" value={mls} onChange={(event) => { setMls(event.target.value); setAddress(event.target.value); }} /> : null}
          {manual ? <input className={`${inputCls} mt-1`} placeholder="Address" value={address} onChange={(event) => setAddress(event.target.value)} /> : null}
          <div className="mt-1 flex gap-3 text-[#1c93b5]">
            <button type="button" onClick={() => { setManual(true); setNoAddress(false); }}>Add Address Manually</button>
            <label className="inline-flex items-center gap-1 text-[#333]"><input type="checkbox" checked={noAddress} onChange={(event) => { setNoAddress(event.target.checked); if (event.target.checked) { setManual(false); setAddress(""); setMls(""); } }} /> No Address</label>
          </div>
        </div>
        <label>Commission<input className={`${inputCls} mt-1`} value={commission} onChange={(event) => setCommission(event.target.value)} /></label>
        <label>Price<input className={`${inputCls} mt-1`} value={price} onChange={(event) => setPrice(event.target.value)} /></label>
        <label>Close Date<input className={`${inputCls} mt-1`} type="date" value={closeDate} onChange={(event) => setCloseDate(event.target.value)} /></label>
        <label className="md:col-span-2">Description<textarea className="mt-1 h-20 w-full border border-[#ccc] p-2" maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} /><span className="text-[11px] text-[#888]">{description.length} of 1000</span></label>
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
        <button type="button" className="text-[13px] text-[#1c93b5]" onClick={onClose}>Cancel</button>
        <button type="button" disabled={!ready} className="h-8 bg-[#1c93b5] px-3 text-[13px] text-white disabled:opacity-40" onClick={() => {
          const amount = Number(String(price).replace(/[^0-9.]/g, "")) || 0;
          const potential = dealPotentialAmount(amount ? `$${amount.toLocaleString("en-CA")}` : "$--", commission, "");
          const deal: Deal = { id: uid("deal"), board, status: "Active", createdAt: Date.now(), client, address: noAddress ? "" : (address || mls), price: amount ? `$${amount.toLocaleString("en-CA")}` : "$--", potential: potential ? `$${potential.toLocaleString("en-CA")}` : "", stage, agent: owner, owner, dealType, mls, commission, closeDate, description };
          update((current) => ({ ...current, deals: [...current.deals, deal] }));
          void flushCrm().finally(() => {
            chrome.toast("Deal added.");
            onClose();
          });
        }}>Add Deal</button>
      </div>
    </ModalFrame>
  );
}

export function InboxView({ folder }: { folder: "inbox" | "sent" | "drafts" | "trashed" | "templates" }) {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const office = useOfficeSession();
  const composer = useComposer();
  const [group, setGroup] = useState("Uncategorized");
  const [picked, setPicked] = useState<string[]>([]);
  const [commType, setCommType] = useState("Any");
  const [messageType, setMessageType] = useState("Both");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen]);
  const [mailQuery, setMailQuery] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const mailList = useOfficeList(`inbox-${folder}`, "from", ["from", "subject", "channel", "when"]);
  const [sortKey, setSortKey] = useState<"name" | "type" | "by">("name");
  const query = mailQuery || chrome.leadSearch;
  const messages = state.mail.filter((mail) => {
    if (mail.folder !== folder) return false;
    if (unreadOnly && !mail.unread) return false;
    if (messageType === "Email" && mail.kind !== "email") return false;
    if (messageType === "Text" && mail.kind !== "text") return false;
    const notification = (mail.from || "").toLowerCase() === "system" || mail.subject.startsWith("Test:");
    if (commType === "Notifications Only" && !notification) return false;
    if (commType === "Conversations Only" && notification) return false;
    return `${mail.subject} ${mail.body} ${mail.to} ${mail.from ?? ""}`.toLowerCase().includes(query.toLowerCase());
  });
  const pageSize = mailList.query.pageSize;
  const arrangedMail = applyOfficeList(messages.map((mail) => ({
    name: mail.from || mail.to || "",
    email: mail.to,
    type: mail.kind,
    status: mail.unread ? "Unread" : "Read",
    agent: "",
    city: "",
    price: 0,
    when: 0,
    count: 1,
    recent: 0,
    stage: "",
    channel: mail.kind,
    due: mail.at,
    title: mail.subject,
    key: mail.id,
  })), OFFICE_LISTS.communications, mailList.query);
  const pages = arrangedMail.pages;
  const safePage = Math.min(page, pages - 1);
  const slice = arrangedMail.rows.flatMap((row) => {
    const mail = messages.find((item) => item.id === row.key);
    return mail ? [mail] : [];
  });
  const opened = messages.find((mail) => mail.id === openId);

  function send(kind: "email" | "text", value: { to: string; subject?: string; body: string }, target: "sent" | "drafts") {
    if (target === "drafts") {
      update((current) => ({
        ...current,
        mail: [{ id: uid("mail"), folder: "drafts", kind, to: value.to, subject: value.subject || kind, body: value.body, at: nowLabel() }, ...current.mail],
      }));
      chrome.toast("Draft saved.");
      return;
    }
    void fetch("/api/office/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: kind === "email" ? "email" : "sms", to: value.to, subject: value.subject, body: value.body }),
    }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        chrome.toast(data?.message || "That message was not sent.");
        return;
      }
      update((current) => ({
        ...current,
        mail: [{ id: uid("mail"), folder: "sent", kind, to: value.to, subject: value.subject || kind, body: value.body, at: nowLabel() }, ...current.mail],
      }));
      chrome.toast(kind === "email" ? "Email sent." : "Text sent.");
    });
  }

  if (folder === "templates") {
    const templateQuery = query.trim().toLowerCase();
    const rows = [...state.templates.filter((item) => !isQaTestTemplate(item) && item.group === group && (!templateQuery || `${item.name} ${item.type} ${item.createdBy}`.toLowerCase().includes(templateQuery)))].sort((a, b) => {
      const av = sortKey === "name" ? a.name : sortKey === "type" ? a.type : a.createdBy;
      const bv = sortKey === "name" ? b.name : sortKey === "type" ? b.type : b.createdBy;
      return av.localeCompare(bv);
    });
    return (
      <div className="flex h-full min-h-0 flex-col bg-[#f5f5f5] p-4">
        <div className="mb-3 bg-white px-4 py-5 text-center shadow-sm">
          <h2 className="text-[16px] font-bold">Template Manager</h2>
          <p className="text-[12px] text-[#888]">Create a new template, edit existing templates, or group templates together.</p>
        </div>
        <div className="flex min-h-0 flex-1 gap-3">
          <aside className="w-56 shrink-0 bg-white p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1 text-[13px] font-semibold">Groups</span>
              <button type="button" className="border border-[#1c93b5] px-2 py-0.5 text-[12px] text-[#1c93b5]" onClick={() => chrome.openModal(
                <NamePrompt title="Add Group" label="Group name" onClose={chrome.closeModal} onSave={(name) => {
                  update((current) => ({ ...current, groups: [...current.groups, name] }));
                  chrome.closeModal();
                  chrome.toast("Group added.");
                }} />
              )}>+ Add Group</button>
            </div>
            {state.groups.map((name) => {
              const count = state.templates.filter((item) => item.group === name && !isQaTestTemplate(item)).length;
              const on = group === name;
              return (
                <div key={name} className={`mb-1 flex h-[30px] w-full items-center gap-1 px-2 text-left text-[13px] ${on ? "bg-[#3a97c4] text-white" : "hover:bg-[#f6f6f6]"}`}>
                  <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => setGroup(name)}>{name} ({count})</button>
                </div>
              );
            })}
          </aside>
          <div className="min-w-0 flex-1 bg-white p-3 shadow-sm">
            <div className="mb-2 flex justify-end gap-2">
              <button type="button" className="bg-[#1c93b5] px-2 py-1 text-[12px] text-white" onClick={() => chrome.openModal(
                <NamePrompt title="New Template" label="Template name" onClose={chrome.closeModal} onSave={(name) => {
                  update((current) => ({ ...current, templates: [...current.templates, { id: uid("tpl"), group, name, type: "Email", audience: "Buyers", createdBy: office.user?.name || "QA Audit", edited: officeDateLabel(), body: "" }] }));
                  chrome.closeModal();
                  chrome.toast("Template created.");
                }} />
              )}>New Template</button>
              <button type="button" className="border border-[#1c93b5] px-2 py-1 text-[12px] text-[#1c93b5]" onClick={() => {
                if (!picked.length) { chrome.toast("Select at least one template."); return; }
                chrome.openModal(
                  <NamePrompt title="Move Selected to Group" label="Group name" onClose={chrome.closeModal} onSave={(name) => {
                    update((current) => ({
                      ...current,
                      groups: current.groups.includes(name) ? current.groups : [...current.groups, name],
                      templates: current.templates.map((item) => picked.includes(item.id) ? { ...item, group: name } : item),
                    }));
                    setPicked([]);
                    chrome.closeModal();
                    chrome.toast("Templates moved.");
                  }} />
                );
              }}>Move Selected to Group</button>
            </div>
            <table className="w-full text-left text-[12px]">
              <thead className="text-[12px] font-normal text-[#555]">
                <tr>
                  <th className="w-6" />
                  <th className="py-1"><button type="button" onClick={() => setSortKey("name")}>Template Name</button></th>
                  <th><button type="button" onClick={() => setSortKey("type")}>Type ↑</button></th>
                  <th><button type="button" onClick={() => setSortKey("by")}>Created By ↑</button></th>
                  <th>Last Edited</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="h-6 border-t border-[#eee]">
                    <td><input className={checkCls} type="checkbox" checked={picked.includes(row.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))} /></td>
                    <td className="text-[#1c93b5]"><button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<TemplateModal group={row.group} initial={row} onClose={chrome.closeModal} />)}>{row.name.includes(" - ") ? row.name : row.name.replace(/ (Email|Text)$/, " - $1")}</button></td>
                    <td>{templateAudience(row.name, row.audience)}</td>
                    <td>{row.createdBy}</td>
                    <td>{row.edited}</td>
                    <td className="space-x-2">
                      <button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<ModalFrame title={`${row.name} analytics`} onClose={chrome.closeModal}><p className="text-[13px]">Sends 0 · Opens 0 · Clicks 0. Nothing has been sent from this template.</p><div className="mt-3 text-right"><Btn kind="teal" onClick={chrome.closeModal}>Close</Btn></div></ModalFrame>)}>Analytics</button>
                      <button type="button" className="text-[#d9363e]" onClick={() => chrome.openModal(<ModalFrame title="Delete this template?" onClose={chrome.closeModal}><p className="text-[13px]">This template will be removed from the office.</p><div className="mt-3 flex justify-end gap-2"><Btn onClick={chrome.closeModal}>Cancel</Btn><Btn kind="teal" onClick={() => { update((current) => ({ ...current, templates: current.templates.filter((item) => item.id !== row.id) })); chrome.closeModal(); chrome.toast("Template deleted."); }}>Delete</Btn></div></ModalFrame>)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  const composeOff = folder === "sent";
  const showCompose = folder === "inbox" || folder === "sent";
  const showFilters = folder === "inbox" || folder === "trashed";
  const countLabel = messages.length ? `${safePage * pageSize + 1} - ${Math.min(messages.length, (safePage + 1) * pageSize)} of ${messages.length}` : "1 - 0 of 0";
  const allPicked = slice.length > 0 && slice.every((mail) => picked.includes(mail.id));
  function needPick() {
    if (picked.length) return false;
    chrome.toast("Select at least one message.");
    return true;
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-[48px] flex-wrap items-center gap-2 border-b border-[#e5e5e5] bg-white px-3 py-3">
        <span className="inline-flex h-[22px] items-center border border-[#ccc] bg-white">
          <input className={checkCls} type="checkbox" checked={allPicked} onChange={(event) => setPicked(event.target.checked ? slice.map((mail) => mail.id) : [])} />
          <Menu label={<span className="px-1 text-[10px]"><Caret /></span>} items={[
            { label: "All", onClick: () => setPicked(slice.map((mail) => mail.id)) },
            { label: "None", onClick: () => setPicked([]) },
            { label: "Read", onClick: () => setPicked(slice.filter((mail) => !mail.unread).map((mail) => mail.id)) },
            { label: "Unread", onClick: () => setPicked(slice.filter((mail) => mail.unread).map((mail) => mail.id)) },
          ]} />
        </span>
        <button type="button" title="Mark read" className="grid h-8 w-8 place-items-center border border-[#ddd] bg-white text-[#555]" onClick={() => {
          if (needPick()) return;
          update((current) => ({ ...current, mail: current.mail.map((mail) => picked.includes(mail.id) ? { ...mail, unread: false } : mail) }));
          chrome.toast(`Marked ${picked.length} read.`);
          setPicked([]);
        }}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M2 4h12v8H2zM2 5l6 4 6-4" /></svg></button>
        <button type="button" title="Mark unread" className="grid h-8 w-8 place-items-center text-[#555]" onClick={() => {
          if (needPick()) return;
          update((current) => ({ ...current, mail: current.mail.map((mail) => picked.includes(mail.id) ? { ...mail, unread: true } : mail) }));
          chrome.toast(`Marked ${picked.length} unread.`);
          setPicked([]);
        }}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M2 4h12v8H2z" /><circle cx="12" cy="5" r="2" fill="currentColor" /></svg></button>
        <button type="button" title="Trash" className="grid h-8 w-8 place-items-center text-[#555]" onClick={() => {
          if (needPick()) return;
          update((current) => ({ ...current, mail: current.mail.map((mail) => picked.includes(mail.id) ? { ...mail, folder: mail.folder === "trashed" ? "inbox" : "trashed" } : mail) }));
          chrome.toast("Updated the selected messages.");
          setPicked([]);
        }}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M3 4h10M6 4V3h4v1M5 4l.5 9h5L11 4" /></svg></button>
        <button type="button" title="Refresh" className="grid h-8 w-8 place-items-center text-[#555]" onClick={() => { setPicked([]); setPage(0); setOpenId(null); chrome.toast("Mailbox refreshed."); }}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M13 8a5 5 0 1 1-1.5-3.5" /><path d="M12 2v3.5H8.5" /></svg></button>
        {folder === "trashed" ? (
          <button type="button" className={`${toolBtn} text-[#1c93b5]`} onClick={() => {
            if (needPick()) return;
            update((current) => ({ ...current, mail: current.mail.map((mail) => picked.includes(mail.id) ? { ...mail, folder: "inbox" } : mail) }));
            chrome.toast(`Restored ${picked.length}.`);
            setPicked([]);
          }}>Undo</button>
        ) : null}
        {showFilters ? (
          <div className="relative">
            <button type="button" title="Filters" aria-label="Filters" className="inline-flex h-8 items-center gap-1 px-2 text-[13px] text-[#1c93b5]" onClick={() => setFiltersOpen((value) => !value)}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M2 3h12l-4.5 5.5V13l-3 1V8.5z" /></svg> Filters <svg className="h-2.5 w-2.5" viewBox="0 0 10 6" aria-hidden><path d="M0 0h10L5 6z" fill="currentColor" /></svg></button>
            {filtersOpen ? (
              <div className="absolute top-7 left-0 z-30 w-64 border border-[#ddd] bg-white p-3 text-left text-[12px] shadow-md">
                <p className="font-bold">Communication Type</p>
                {["Any", "Conversations Only", "Notifications Only"].map((item) => (
                  <label key={item} className="mt-1 block"><input type="radio" name="comm-type" checked={commType === item} onChange={() => { setCommType(item); setPage(0); }} /> {item}</label>
                ))}
                <p className="mt-2 font-bold">Message Type</p>
                {["Both", "Email", "Text"].map((item) => (
                  <label key={item} className="mt-1 block"><input type="radio" name="msg-type" checked={messageType === item} onChange={() => { setMessageType(item); setPage(0); }} /> {item}</label>
                ))}
                <label className="mt-2 block"><input type="checkbox" checked={unreadOnly} onChange={(event) => { setUnreadOnly(event.target.checked); setPage(0); }} /> Unread Only</label>
              </div>
            ) : null}
          </div>
        ) : null}
        <span className="ml-auto" />
        {showCompose ? (
          <span className="inline-flex overflow-hidden rounded-sm">
            <button type="button" disabled={composeOff} className="h-8 bg-[#329bb9] px-3 text-[13px] text-white disabled:opacity-40" onClick={() => composer.email("", (sent, value) => send("email", value, sent ? "sent" : "drafts"))}>New Email</button>
            <button type="button" disabled={composeOff} className="h-8 border border-l-0 border-[#329bb9] bg-white px-3 text-[13px] text-[#329bb9] disabled:opacity-40" onClick={() => composer.text("", (value) => send("text", value, "sent"))}>New Text</button>
          </span>
        ) : null}
        <span className="text-[13px] text-[#555]">{countLabel}</span>
        <button type="button" aria-label="Previous page" className="grid h-7 w-7 place-items-center disabled:opacity-30" disabled={safePage === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><IconPrev /></button>
        <button type="button" aria-label="Next page" className="grid h-7 w-7 place-items-center disabled:opacity-30" disabled={safePage >= pages - 1} onClick={() => setPage((value) => value + 1)}><IconNext /></button>
      </div>
      <div className={`min-h-0 flex-1 overflow-auto bg-white ${opened ? "grid md:grid-cols-[minmax(0,1fr)_minmax(280px,42%)]" : ""}`}>
        {opened ? (
          <article className="order-2 border-l border-[#e5e5e5] bg-white p-4 shadow-sm">
            <button type="button" className="mb-2 text-[12px] text-[#1c93b5]" onClick={() => setOpenId(null)}>Close</button>
            <h2 className="font-bold">{opened.subject || "(no subject)"}</h2>
            <p className="text-[12px] text-[#888]">{opened.from || opened.to || "(no recipient)"} · {opened.at}</p>
            <p className="mt-3 text-[13px]">{opened.body || "Empty message."}</p>
            <form className="mt-4 border-t border-[#eee] pt-3" onSubmit={(event) => { event.preventDefault(); const body = new FormData(event.currentTarget).get("reply"); if (!body) return; chrome.toast("Reply saved in Sent."); update((current) => ({ ...current, mail: [{ id: uid("mail"), folder: "sent", kind: opened.kind, from: CRM_AGENT.name, to: opened.from || opened.to, subject: `Re: ${opened.subject || ""}`, body: String(body), at: "Just now", unread: false }, ...current.mail] })); }}>
              <textarea name="reply" className="h-20 w-full border border-[#ccc] p-2 text-[13px]" placeholder="Write a reply" />
              <button type="submit" className="mt-2 bg-[#1c93b5] px-3 py-1 text-[12px] text-white">Send</button>
            </form>
          </article>
        ) : null}
        {(
          <div className="order-1 bg-white shadow-sm">
            {slice.length ? slice.map((mail, index) => (
              <div key={mail.id} className={`flex h-[45px] w-full items-center gap-3 border-b border-[#eee] px-3 text-left text-[13px] max-md:h-auto max-md:flex-col max-md:items-stretch max-md:gap-1 max-md:py-2 ${index % 2 ? "bg-[#f7f7f7]" : "bg-white"} ${mail.unread ? "font-bold text-[#243238]" : "font-normal text-[#888]"}`}>
                <input className={checkCls} type="checkbox" checked={picked.includes(mail.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, mail.id] : picked.filter((id) => id !== mail.id))} />
                <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left max-md:w-full max-md:flex-col max-md:items-stretch" onClick={() => { setOpenId(mail.id); update((current) => ({ ...current, mail: current.mail.map((item) => item.id === mail.id ? { ...item, unread: false } : item) })); }}>
                {folder === "drafts" ? (
                  <>
                    <span className={`w-36 truncate ${mail.to ? "font-semibold" : "text-[#aaa]"}`}>{mail.to || "(no recipient)"}</span>
                    <span className={`min-w-0 flex-1 truncate ${mail.subject ? "" : "text-[#aaa]"}`}>{mail.subject || "(no subject)"}</span>
                  </>
                ) : folder === "sent" ? (
                  <>
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#3a97c4] text-[11px] font-bold text-white">{(mail.from || "SA").slice(0, 2).toUpperCase()}</span>
                    <span className="min-w-0 flex-1 truncate">{mail.from || "Office"} / {mail.subject || "(no subject)"}</span>
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4 shrink-0 text-[#1c6fd4]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M2 4h12v8H2zM2 5l6 4 6-4" /></svg>
                    <span className={`w-28 shrink-0 truncate max-md:w-full ${mail.unread ? "font-bold" : ""}`}>{mail.from || "System"}</span>
                    <span className={`w-40 shrink-0 truncate max-md:w-full ${mail.unread ? "font-bold" : "font-semibold"}`}>{mail.subject || "(no subject)"}</span>
                    <span className="min-w-0 flex-1 truncate text-[#666] max-md:w-full">{mail.body}</span>
                  </>
                )}
                <span className="shrink-0 font-bold">{/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Yesterday|Today)\b/i.test(mail.at) ? new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : mail.at}</span>
                </button>
              </div>
            )) : <p className="px-4 py-10 text-center text-[13px] text-[#666]">You currently have no messages.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function TemplateModal({ group, onClose, initial }: { group: string; onClose: () => void; initial?: Template }) {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [name, setName] = useState(initial?.name ?? "");
  const [type, setType] = useState<"Email" | "Text">(initial?.type ?? "Email");
  const [body, setBody] = useState(initial?.body ?? "");
  const [subject, setSubject] = useState(initial?.name ?? "");
  const office = useOfficeSession();
  const initialAudience = templateAudience(initial?.name || "", initial?.audience);
  const [buyers, setBuyers] = useState(initialAudience !== "Sellers");
  const [sellers, setSellers] = useState(initialAudience === "Sellers" || initialAudience === "Buyers & Sellers");
  const [chosenGroup, setChosenGroup] = useState(initial?.group ?? group);
  const [preview, setPreview] = useState(false);
  return (
    <ModalFrame title={initial ? "Edit Message Template" : "New Message Template"} onClose={onClose}>
      <p className="mb-2 text-[13px]">Who is this message for?</p>
      <label className="mr-4 text-[13px]"><input type="checkbox" checked={buyers} onChange={(event) => setBuyers(event.target.checked)} /> Buyers</label>
      <label className="text-[13px]"><input type="checkbox" checked={sellers} onChange={(event) => setSellers(event.target.checked)} /> Sellers</label>
      <Field label="Title"><input className={inputCls} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Subject"><input className={inputCls} value={subject} onChange={(event) => setSubject(event.target.value)} /></Field>
      <Field label="Group">
        <select className={inputCls} value={chosenGroup} onChange={(event) => setChosenGroup(event.target.value)}>
          {(state.groups.length ? state.groups : [group]).map((item) => <option key={item}>{item}</option>)}
        </select>
      </Field>
      <Field label="Type"><select className={inputCls} value={type} onChange={(event) => setType(event.target.value as "Email" | "Text")}><option>Email</option><option>Text</option></select></Field>
      <textarea className="h-28 w-full border border-[#ccc] p-2 text-[13px]" value={body} onChange={(event) => setBody(event.target.value)} />
      <p className="mt-1 text-[12px] text-[#888]">Merge fields: [FIRSTNAME] [AGENT FIRSTNAME] [WEBSITE]</p>
      {preview ? <p className="mt-2 border border-[#eee] bg-[#f7f7f7] p-2 text-[13px] whitespace-pre-wrap">{body.replace("[FIRSTNAME]", "Alex").replace("[AGENT FIRSTNAME]", "Casey").replace("[WEBSITE]", "vancouverpropertysearch.ca")}</p> : null}
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn onClick={() => setPreview((value) => !value)}>Preview</Btn>
        <Btn kind="teal" onClick={() => {
          const nextBody = body;
          update((current) => ({
            ...current,
            templates: initial
              ? current.templates.map((item) => item.id === initial.id ? { ...item, name: name || item.name, type, body: nextBody, group: chosenGroup, audience: templateAudienceFromChecks(buyers, sellers), edited: officeDate() } : item)
              : [...current.templates, { id: uid("tpl"), group: chosenGroup, name: name || subject || "Untitled", type, audience: templateAudienceFromChecks(buyers, sellers), createdBy: office.user?.name || "QA Audit", edited: officeDate(), body: nextBody }],
          }));
          chrome.toast(initial ? "Template updated." : "Template saved.");
          onClose();
        }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

export function AutoTracksView() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [cat, setCat] = useState("General");
  const [openTrack, setOpenTrack] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [stats, setStats] = useState<Record<string, { openRate: number | null; clickRate: number | null; leads: number; touches: number }>>({});
  const [pickedTracks, setPickedTracks] = useState<string[]>([]);
  const trackList = useOfficeList("automations", "name", ["name", "category", "status", "steps"]);
  useEffect(() => {
    void loadAutoTracks().then((data) => {
      if (!data) return;
      setHiddenIds(data.hiddenIds);
      setStats(data.stats);
      update((current) => ({ ...current, tracks: data.tracks }));
    });
  }, [update]);
  const tracks = useMemo(() => {
    const hidden = new Set([...state.hiddenTracks, ...hiddenIds]);
    return state.tracks.filter((track) => !hidden.has(track.id));
  }, [hiddenIds, state.hiddenTracks, state.tracks]);
  const trackQuery = chrome.leadSearch.trim().toLowerCase();
  const immediate = {
    id: "cinc-immediate",
    name: "Immediate!",
    category: "General",
    status: "active" as const,
    trigger: "New lead",
    visibility: "private" as const,
    owner: "CINC",
    captured: true,
    steps: [{ id: "cinc-immediate-1", day: 1, action: "email" as const, subject: "Welcome", body: "", format: "html" as const, to: "", from: "", template: "", schedule: "immediate" as const, scheduleTime: "", meridiem: "AM" as const, delayMinutes: 0, afterPrevious: false, calendarOn: "", attachments: [], videoUrl: "", videoTitle: "", reminderType: "", blocking: false }],
  };
  const catalog = tracks.some((track) => track.name === "Immediate!") ? tracks : [immediate, ...tracks];
  const narrowed = catalog.filter((track) => track.category === cat && (!trackQuery || track.name.toLowerCase().includes(trackQuery)));
  const arrangedTracks = applyOfficeList(narrowed.map((track) => ({
    name: track.name,
    email: "",
    type: track.category,
    status: track.status,
    agent: track.owner || "",
    city: "",
    price: 0,
    when: 0,
    count: track.steps?.length || 0,
    recent: 0,
    stage: "",
    channel: "",
    due: "",
    title: track.name,
    key: track.id,
  })), OFFICE_LISTS.automations, trackList.query);
  const shown = arrangedTracks.rows.flatMap((row) => {
    const track = narrowed.find((item) => item.id === row.key);
    return track ? [track] : [];
  });
  const active = shown.filter((track) => track.status === "active").length;
  const paused = shown.filter((track) => track.status === "paused").length;
  return (
    <div className="p-4">
      <div className="mb-3 border border-[#ddd] bg-white">
        <div className="flex items-end justify-between gap-3 px-3 pt-3">
          <div className="flex items-end">
            {[
              [String(shown.length), "Total", ""],
              [String(active), "Active", "▶"],
              [String(paused), "Paused", "❚❚"],
            ].map(([value, label, mark]) => (
              <div key={label} className="min-w-[88px] px-4 pb-2 text-center">
                <p className="text-[32px] leading-none font-light text-[#1c93b5]">{mark ? <span className="mr-1 text-[16px]">{mark}</span> : null}{value}</p>
                <p className="mt-1 text-[12px] text-[#777]">{label}</p>
              </div>
            ))}
          </div>
          <button type="button" className="mb-2 inline-flex h-8 items-center gap-1 bg-[#1c93b5] px-3 text-[13px] text-white" onClick={() => chrome.openModal(<AutoTrackWizard onClose={chrome.closeModal} onSaved={setCat} />)}><IconPlus /> Start/Edit an AutoTrack</button>
        </div>
        <div className="flex border-t border-[#eee]">
          {["General", "Buyer", "Listing", "Nurture", "Past Client", "My AutoTracks"].map((label) => (
            <button key={label} type="button" className={`flex-1 border-r border-[#eee] px-4 py-3 text-[15px] ${cat === label ? "bg-white font-semibold text-[#1c93b5]" : "bg-[#f7f7f7] text-[#1c93b5]"}`} onClick={() => setCat(label)}>{label}</button>
          ))}
        </div>
      </div>
      {pickedTracks.length ? <button type="button" className="mb-2 h-8 bg-[#329bb9] px-3 text-[13px] text-white" onClick={() => { update((current) => ({ ...current, tracks: current.tracks.map((track) => pickedTracks.includes(track.id) ? { ...track, status: "paused" as const } : track) })); setPickedTracks([]); chrome.toast("Selected AutoTracks paused."); }}>Pause selected</button> : null}
      <div className="border-2 border-[#333] bg-white">
        {shown.map((track) => {
          const stat = stats[track.id];
          const steps = track.steps ?? [];
          const days = steps.length ? Math.max(...steps.map((step) => step.day)) : 0;
          const touches = steps.filter((step) => step.action === "email" || step.action === "text").length;
          const statsRow = [
            ["% Open Rate", stat?.openRate == null ? "0" : String(stat.openRate)],
            ["% Click Rate", stat?.clickRate == null ? "0" : String(stat.clickRate)],
            ["Leads", String(stat?.leads ?? 0)],
            ["Completed", "0"],
            ["Touches", String(stat?.touches ?? touches)],
            ["Steps", String(steps.length)],
          ];
          return (
            <article key={track.id} className="border-b border-[#eee] bg-white">
              <div className="bg-[#f3f3f3] px-4 py-2">
                <button type="button" className="text-[15px] font-semibold text-[#1c93b5] underline" onClick={() => chrome.openModal(
                  <ModalFrame title="AutoTrack Review" wide onClose={chrome.closeModal}>
                    <span className="inline-block rounded bg-[#e7f4f8] px-2 py-0.5 text-[11px] text-[#1c93b5]">{cat}</span>
                    <p className="mt-2 text-[16px] font-semibold">{track.name}</p>
                    <div className="mt-3 grid grid-cols-4 border border-[#e5e5e5] text-center text-[11px] font-semibold tracking-wide uppercase">
                      <div className="border-r border-[#e5e5e5] p-2"><p className="text-[20px] font-semibold text-[#1c93b5]">{days}</p>Day Campaign</div>
                      <div className="border-r border-[#e5e5e5] p-2"><p className="text-[20px] font-semibold text-[#1c93b5]">{steps.filter((step) => step.action === "task").length}</p>Reminders</div>
                      <div className="border-r border-[#e5e5e5] p-2"><p className="text-[20px] font-semibold text-[#1c93b5]">{steps.filter((step) => step.action === "email").length}</p>Emails</div>
                      <div className="p-2"><p className="text-[20px] font-semibold text-[#1c93b5]">{steps.filter((step) => step.action === "text").length}</p>Texts</div>
                    </div>
                    <ul className="mt-3 list-disc pl-5 text-[12px] text-[#555]">
                      <li>START: {track.trigger || "New lead"}</li>
                      <li>STOP: Lead replies or the track finishes</li>
                    </ul>
                    {[...new Set(steps.map((step) => step.day))].sort((a, b) => a - b).map((day) => (
                      <section key={day} className="mt-3">
                        <p className="mb-1 text-[12px] font-semibold text-[#243238]">Day {day}</p>
                        <ol className="space-y-2">
                          {steps.filter((step) => step.day === day).map((step) => {
                            const when = step.schedule === "immediate" ? "Immediately" : `${step.scheduleTime || "9:00"} ${step.meridiem || "AM"}`;
                            return (
                              <li key={step.id} className="flex items-center gap-2 border border-[#eee] px-3 py-2 text-[12px]">
                                <span className="rounded bg-[#1c93b5] px-2 py-0.5 text-white capitalize">{step.action}</span>
                                <span className="text-[#888]">{when}</span>
                                <button type="button" className="text-[#1c93b5] underline" onClick={() => chrome.openModal(<AutoTrackWizard initial={track.id === "cinc-immediate" ? undefined : track} onClose={chrome.closeModal} onSaved={setCat} />)}>{step.subject || step.reminderType || step.body || "Step"}</button>
                              </li>
                            );
                          })}
                        </ol>
                      </section>
                    ))}
                  </ModalFrame>
                )}>
                  {track.name}
                </button>
              </div>
              <div className="flex items-start justify-between gap-3 bg-[#f7f7f7] px-4 py-3">
                <div>
                <p className="text-[12px] italic text-[#666]">Duration: {days} Day{days === 1 ? "" : "s"}</p>
                <p className="inline-flex items-center gap-1 text-[12px] text-[#666]">{track.visibility === "private" || track.owner === "CINC" || /cinc template/i.test(track.name) ? <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><rect x="4" y="7" width="8" height="6" /><path d="M6 7V5a2 2 0 0 1 4 0v2" /></svg> : <svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12" /></svg>}{track.visibility === "private" || track.owner === "CINC" || /cinc template/i.test(track.name) ? "Private" : "Public"} ({track.owner === "CINC" || /cinc template/i.test(track.name) ? "CINC" : track.owner || CRM_AGENT.name})</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-16 text-center">
                    <div className={`mx-auto grid h-12 w-12 place-items-center rounded-full border-2 ${track.status === "active" ? "border-[#1c93b5] bg-white text-[#1c93b5]" : "border-[#bbb] text-[#999]"}`}>
                      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d="M9 1 3 9h4l-1 6 7-9H9z" /></svg>
                    </div>
                    <p className={`mt-1 text-[11px] ${track.status === "active" ? "font-semibold text-[#1c93b5]" : "text-[#666]"}`}>{statusLabel(track.status)}</p>
                  </div>
                  <div className="flex items-end gap-3">
                    <div className="text-center">
                      <p className="mb-1 text-[11px] font-semibold text-[#555]">Email</p>
                      <div className="flex gap-3">
                        {statsRow.slice(0, 2).map(([label, value]) => (
                          <div key={label} className="w-16 text-center">
                            <div className="mx-auto grid h-11 w-11 place-items-center rounded-full border-2 border-[#d5e8ee] bg-white text-[12px] text-[#7aa]">{value}</div>
                            <p className="mt-1 text-[10px] leading-tight text-[#888]">{label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    {statsRow.slice(2).map(([label, value]) => (
                      <div key={label} className="w-14 text-center">
                        <div className="mx-auto grid h-11 w-11 place-items-center rounded-full border-2 border-[#d5e8ee] bg-white text-[12px] text-[#7aa]">{value}</div>
                        <p className="mt-1 text-[10px] leading-tight text-[#888]">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        {!shown.length ? <p className="px-4 py-8 text-center text-[13px] text-[#888]">No AutoTracks match this search and these filters.</p> : null}
        <div className="border-t border-dashed border-[#bbb] bg-white px-4 py-3 text-center">
          <button type="button" className="text-[14px] text-[#1c93b5] underline" onClick={() => chrome.openModal(<AutoTrackWizard onClose={chrome.closeModal} onSaved={setCat} />)}>Start/Edit an AutoTrack</button>
        </div>
      </div>
    </div>
  );
}


const BEHAVIORS: { group: string; items: string[] }[] = [
  {
    group: "General Behavior",
    items: [
      "Lead updated their phone number upon visit to the site.",
      "Lead submitted a Property Inquiry.",
      "Lead viewed the same property 3 times within 5 days.",
      "Lead opened an email after 30 days of inactivity.",
      "Lead hasn't logged in for 30 days and logs back in.",
      "Lead viewed any property 10 times within 7 days.",
      "Lead favorited 3 properties within 14 days.",
      "Lead submitted a home evaluation 7 or more days after registration.",
    ],
  },
  {
    group: "Pipeline Behavior",
    items: [
      "Lead in the sold pipeline returns to the site after a year or more.",
      "Lead in the contacted pipeline returns to the site after 30 days, and there have been no call notes applied and no appointments set.",
    ],
  },
];

export function BehavioralView() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const query = chrome.leadSearch.trim().toLowerCase();
  return (
    <div className="p-4">
      <div className="border border-[#e5e5e5] bg-white p-5 shadow-sm">
        <h2 className="text-[20px] font-bold text-[#243238]">Behavioral Messaging</h2>
        <div className="my-3 border-t border-dotted border-[#ccc]" />
        <p className="mb-3 text-[13px] leading-6 text-[#333]">Automated Behavioral Messages are text + email communications sent to your leads when they take an action on your site. When a lead performs the action identified below, we will send them a text message. If they do not have a subscribed phone number, then we will send an email.</p>
        <p className="mb-4 text-[13px] leading-6 text-[#333]">We will only send one behavioral message per day and only one of each type every two weeks, so a lead is not overwhelmed by automated follow-up after they browse, inquire, or return to the site.</p>
        {BEHAVIORS.map((group) => {
          const items = group.items.filter((item) => !query || item.toLowerCase().includes(query));
          if (!items.length) return null;
          return (
          <section key={group.group} className="mb-4">
            <div className="grid grid-cols-[1fr_90px_90px] bg-[#d7eef3] px-3 py-2 text-[13px] font-semibold">
              <span>{group.group}</span><span>Text</span><span>Email</span>
            </div>
            {items.map((item) => {
              const on = Boolean(state.behavioral[item]);
              return (
                <div key={item} className="grid grid-cols-[1fr_90px_90px] items-center border-b border-[#eee] px-3 py-3">
                  <div className="flex items-center gap-3">
                    <button type="button" className={`inline-flex h-6 w-10 items-center rounded-full px-0.5 ${on ? "justify-end bg-[#1c93b5]" : "justify-start bg-[#cfcfcf]"}`} aria-pressed={on} onClick={() => update((current) => ({ ...current, behavioral: { ...current.behavioral, [item]: !on } }))}>
                      <span className="h-5 w-5 rounded-full bg-white" />
                    </button>
                    <p className="text-[13px]">{item}</p>
                  </div>
                  <button type="button" className="text-left text-[13px] text-[#1c93b5]" onClick={() => chrome.openModal(<ModalFrame title="Text preview" onClose={chrome.closeModal}><p className="text-[13px]">{item}</p><p className="mt-2 text-[13px] text-[#555]">Hi, this is Kayla with Archibald Real Estate Group. Reply STOP to opt out.</p><div className="mt-3 text-right"><Btn kind="teal" onClick={chrome.closeModal}>Close</Btn></div></ModalFrame>)}>View</button>
                  <button type="button" className="text-left text-[13px] text-[#1c93b5]" onClick={() => chrome.openModal(<ModalFrame title="Email preview" onClose={chrome.closeModal}><p className="text-[13px] font-semibold">{item}</p><p className="mt-2 text-[13px] text-[#555]">Kayla Gerak · Archibald Real Estate Group · (604) 363-7858</p><div className="mt-3 text-right"><Btn kind="teal" onClick={chrome.closeModal}>Close</Btn></div></ModalFrame>)}>View</button>
                </div>
              );
            })}
          </section>
          );
        })}
      </div>
    </div>
  );
}

export function AiView() {
  const chrome = useChrome();
  const { update } = useCinc();
  const query = chrome.leadSearch.trim().toLowerCase();
  const confirmAsk = () => {
    chrome.openModal(
      <ModalFrame title="Get CINC AI" onClose={chrome.closeModal}>
        <p className="text-[13px] text-[#333]">Send a CINC AI demo request for {CRM_AGENT.name}? This demo does not call a live model.</p>
        <div className="mt-3 flex justify-end gap-2">
          <Btn onClick={chrome.closeModal}>Cancel</Btn>
          <Btn kind="teal" onClick={() => {
            update((current) => ({ ...current, integrations: { ...current.integrations, "CINC AI": true }, mail: [queuedMail({ kind: "email", to: "agent@example.com", subject: "CINC AI request", body: `Request received for ${CRM_AGENT.name}. Nothing is sent to a live model.` }), ...current.mail] }));
            chrome.openModal(<ModalFrame title="Get CINC AI" onClose={chrome.closeModal}><p className="text-[13px]">Request received for {CRM_AGENT.name}. A copy is in Sent. This demo does not call a live model.</p><div className="mt-3 text-right"><Btn kind="teal" onClick={chrome.closeModal}>Close</Btn></div></ModalFrame>);
          }}>Send request</Btn>
        </div>
      </ModalFrame>,
    );
  };
  const cards = [
    ["Behavioral Learning", "Adaptive conversations based on lead behavior captured within CINC CRM."],
    ["Tested & Proven Scripts", "Uses scripts that have already been tried with similar leads."],
    ["Industry Leader", "Built for real estate teams that live in their CRM."],
  ].filter(([title, body]) => !query || `${title} ${body}`.toLowerCase().includes(query));
  return (
    <div className="bg-white">
      <div className="bg-gradient-to-r from-[#16324f] to-[#1c93b5] px-8 py-10 text-white">
        <p className="text-[12px] font-semibold tracking-[0.2em] uppercase">CINC AI</p>
        <p className="mt-1 text-[13px] tracking-wide uppercase">CINC · AI</p>
        <h1 className="mt-2 text-[32px] font-light">AI conversations that stay with the lead</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-white/90">CINC AI reads what a lead does in your CRM and drafts the next text or email from that activity.</p>
        <button type="button" className="mt-5 bg-white px-4 py-2 text-[14px] font-semibold text-[#1c93b5]" onClick={confirmAsk}>Get CINC AI</button>
      </div>
      <div className="grid gap-6 px-8 py-8 md:grid-cols-3">
        {cards.map(([title, body]) => (
          <article key={title} className="p-2">
            <span className="mb-2 grid h-10 w-10 place-items-center rounded-full bg-[#e7f4f8] text-[#1c93b5]">
              <svg className="h-5 w-5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="8" cy="8" r="5.5" /></svg>
            </span>
            <h3 className="font-bold text-[#1c93b5]">{title}</h3>
            <p className="mt-2 text-[13px] text-[#555]">{body}</p>
          </article>
        ))}
      </div>
      <div className="mx-8 mb-8 max-w-xl space-y-2">
        <p className="ml-auto w-fit rounded-2xl bg-[#1c93b5] px-3 py-2 text-[13px] text-white">Are you still looking in Kitsilano?</p>
        <p className="w-fit rounded-2xl bg-[#f1f1f1] px-3 py-2 text-[13px] text-[#333]">Yes, 2 beds if possible.</p>
      </div>
    </div>
  );
}

function PropertyNav({ sub }: { sub: "list" | "text" | "open" | "virtual" | "add" }) {
  const items = [
    ["Listings Dashboard", href.properties, sub === "list"],
    ["Text Responder", href.textResponder, sub === "text"],
    ["Upcoming Open Houses", href.openHouses, sub === "open"],
    ["Virtual Open Houses", href.virtualOpenHouses, sub === "virtual"],
  ] as const;
  return (
    <div className="flex flex-wrap gap-4 border-b border-[#e5e5e5] bg-white px-4 py-2 text-[13px]">
      {items.map(([label, hrefValue, on]) => (
        <a key={label} href={hrefValue} className={on ? "border-b-2 border-[#1c93b5] font-semibold text-[#1c93b5]" : "text-[#555]"}>{label}</a>
      ))}
    </div>
  );
}

export function PropertiesView({ sub }: { sub: "list" | "text" | "open" | "virtual" | "add" }) {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const composer = useComposer();
  const [mode, setMode] = useState<"mls" | "pocket">("mls");
  const [listFocus, setListFocus] = useState<"all" | "soon" | "agent">("all");
  const [office, setOffice] = useState("All MLS Listings");
  const [statusFilter, setStatusFilter] = useState("Any");
  const [bedsFilter, setBedsFilter] = useState("Any");
  const [typeFilter, setTypeFilter] = useState("Any");
  const [priceFilter, setPriceFilter] = useState("Any");
  const [pipeline, setPipeline] = useState("Team Listings");
  const [listingQuery, setListingQuery] = useState("");
  const [featureChoice, setFeatureChoice] = useState<Record<string, string>>({});
  const listingList = useOfficeList("listings", "address", ["address", "price", "city", "status", "agent"]);
  const [pickedListings, setPickedListings] = useState<string[]>([]);
  const nav = sub === "add" ? <PropertyNav sub={sub} /> : null;
  if (sub === "text") return <TextResponder />;
  if (sub === "add") return <div>{nav}<AddPocket /></div>;
  if (sub === "virtual") {
    return (
      <div className="p-4">
        <div className="bg-white px-3 py-2 text-[13px] text-[#444]">No Virtual Open Houses found.</div>
      </div>
    );
  }
  if (sub === "open") {
    const extra = state.openHouses.filter((item) => !item.virtual);
    return (
      <div>
        <div className="space-y-3 p-4">
        {CRM_OPEN_HOUSES.map((item) => (
          <article key={item.id} className="border border-[#e5e5e5] bg-white">
            <div className="grid grid-cols-3 bg-[#d7eef3] py-1 text-center text-[12px] font-bold text-[#1c93b5]">
              <span>MLS Listing</span><span>Details</span><span>Showing</span>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3 text-[12px]">
              <div className="flex gap-2">
                <img src={item.image} alt="" className="h-[38px] w-[50px] border border-[#ddd] object-cover" />
                <div>
                  <p className="font-bold text-[#1c93b5]">{item.address}</p>
                  <p>MLS # {item.mls}</p>
                </div>
              </div>
              <div>
                <p className="font-bold">{item.price}</p>
                <p>{item.beds}bd | {item.baths}ba | {item.sqft.toLocaleString()} sqft</p>
                <p className="italic">Last updated {item.updated}</p>
              </div>
              <p>{openHouseWhen(item.when)}</p>
            </div>
          </article>
        ))}
        {extra.map((item) => (
          <article key={item.id} className="border border-[#e5e5e5] bg-white p-3 text-[12px]">
            <p className="font-bold text-[#1c93b5]">{item.address}</p>
            <p>{openHouseWhen(item.when)}</p>
          </article>
        ))}
      </div>
      </div>
    );
  }
  const query = chrome.leadSearch.trim().toLowerCase();
  const pocketCards = state.pocket.filter((item) => !/test|qa /i.test(item.address || "") && String(item.price) !== "555000").map((item) => {
    const raw = String(item.price || "");
    const price = /^\$/.test(raw) ? raw : raw && !Number.isNaN(Number(raw.replace(/[^0-9.]/g, ""))) ? `$${Number(raw.replace(/[^0-9.]/g, "")).toLocaleString("en-CA")}` : raw;
    return { ...item, price, updated: "Just now", image: CRM_PROPERTIES[0].image, postal: "postal" in item ? String((item as { postal?: string }).postal || "") : "" };
  });
  const listings = (mode === "pocket" ? pocketCards : [...CRM_PROPERTIES.filter((item) => {
        if (office === "Featured Listings") return /feature/i.test(item.feature);
        if (office === "Listed in the past 24 hours") return item.status === "Active";
        if (office === "My Listings" || office === "Kayla Gerak") return Number(item.mls.slice(-1)) % 2 === 0;
        if (office === "Casey Archibald") return Number(item.mls.slice(-1)) % 2 === 1;
        return true;
      }), ...pocketCards]
  ).filter((item) => listFocus !== "soon" || /soon|pocket/i.test(`${item.status} ${item.feature} ${item.mls}`))
    .filter((item) => listFocus !== "agent" || item.mls === "POCKET" || Number(String(item.mls).replace(/\D/g, "").slice(-1)) % 2 === 0)
    .filter((item) => {
      const needle = (listingQuery || query).trim().toLowerCase();
      return !needle || `${item.address} ${item.mls} ${item.feature}`.toLowerCase().includes(needle);
    })
    .filter((item) => statusFilter === "Any" || item.status === statusFilter)
    .filter((item) => bedsFilter === "Any" || item.beds >= Number(bedsFilter))
    .filter((item) => typeFilter === "Any" || item.feature.toLowerCase().includes(typeFilter.toLowerCase()))
    .filter((item) => {
      if (priceFilter === "Any") return true;
      const price = Number(String(item.price).replace(/[^0-9.]/g, ""));
      if (priceFilter === "Under $1M") return price > 0 && price < 1_000_000;
      if (priceFilter === "$1M – $2M") return price >= 1_000_000 && price <= 2_000_000;
      return price > 2_000_000;
    });
  const listingStages = ["Team Listings", "Seller Prospects", "Contacted", "Listing Appointment", "Pre-Listing", "Active", "Pending", "Sold", "Post Close"];
  function stageOf(item: { status: string; mls: string }) {
    if (item.status === "Pending") return "Pending";
    if (item.status === "Sold") return "Sold";
    if (item.status === "Active") return "Active";
    const rest = ["Seller Prospects", "Contacted", "Listing Appointment", "Pre-Listing", "Post Close"];
    const digit = Number(String(item.mls).replace(/\D/g, "").slice(-1)) || 0;
    return rest[digit % rest.length];
  }
  const stageListings = listings.filter((item) => pipeline === "Team Listings" || stageOf(item) === pipeline);
  const arrangedListings = applyOfficeList(stageListings.map((item) => ({
    name: item.address,
    email: item.mls,
    type: item.feature,
    status: item.status,
    agent: Number(String(item.mls).slice(-1)) % 2 === 0 ? "Kayla Gerak" : "Casey Archibald",
    city: item.address.split(",").pop()?.trim() || "",
    price: Number(String(item.price).replace(/[^0-9.]/g, "")) || 0,
    when: 0,
    count: item.beds,
    recent: 0,
    stage: "",
    channel: "",
    due: "",
    title: item.address,
    key: item.id,
  })), OFFICE_LISTS.listings, listingList.query);
  const visibleListings = arrangedListings.rows.flatMap((row) => {
    const item = stageListings.find((entry) => entry.id === row.key);
    return item ? [item] : [];
  });
  return (
    <div>
      {nav}
      <div className="bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="h-9 bg-[#1c93b5] px-4 text-[14px] text-white" onClick={() => setMode("mls")}>Show MLS Listings</button>
        <button type="button" className="h-9 bg-[#1c93b5] px-4 text-[14px] text-white" onClick={() => setMode("pocket")}>Show Pocket Listings</button>
        <Menu label={<span className="inline-flex h-8 items-center gap-1 border border-[#ccc] bg-white px-3 text-[13px]">{office} <Caret /></span>} items={["All MLS Listings", "My Office/Agents Listings", "Listed in the past 24 hours", "Featured Listings", "Kayla Gerak", "Casey Archibald"].map((label) => ({ label, onClick: () => { setOffice(label); setListFocus(label === "Listed in the past 24 hours" ? "soon" : "all"); } }))} />
        <button type="button" className="ml-auto h-8 bg-[#1c93b5] px-3 text-[13px] text-white" onClick={() => chrome.toast("Advertising request saved.")}>Advertise Listings</button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input type="checkbox" aria-label="Select all listings" checked={visibleListings.length > 0 && visibleListings.every((item) => pickedListings.includes(item.id))} onChange={(event) => setPickedListings(event.target.checked ? visibleListings.map((item) => item.id) : [])} />
          <Menu label={<span className="inline-flex h-8 items-center gap-1 px-1 text-[14px] text-[#1c93b5]">Mass Actions <Caret /></span>} items={[{ label: "Advertise selected", onClick: () => chrome.toast(pickedListings.length ? `Advertising request saved for ${pickedListings.length} listings.` : "Select at least one listing.") }, { label: "Feature selected", onClick: () => { const next = { ...featureChoice }; for (const id of pickedListings) next[id] = "Feature"; setFeatureChoice(next); } }]} />
        </div>
      </div>
      <div className="bg-[#f7f7f7] p-4">
        <div className="space-y-3">
        {visibleListings.length ? visibleListings.slice(0, 12).map((item) => (
          <article key={item.id} className="border border-[#d5e8ee] bg-white text-[12px]">
            <div className="grid grid-cols-[28px_1.4fr_1fr_1fr_1fr] border-b border-[#d5e8ee] bg-[#e7f4f8] text-[#1c93b5] text-[12px]">
              <span className="border-r border-[#d5e8ee] px-2 py-2"><input type="checkbox" aria-label={`Select ${item.address}`} checked={pickedListings.includes(item.id)} onChange={(event) => setPickedListings(event.target.checked ? [...pickedListings, item.id] : pickedListings.filter((id) => id !== item.id))} /></span>
              <span className="border-r border-[#d5e8ee] px-3 py-2 font-semibold">MLS Listing</span>
              <span className="border-r border-[#d5e8ee] px-3 py-2 font-semibold">Details</span>
              <span className="border-r border-[#d5e8ee] px-3 py-2 text-center font-semibold">Feature</span>
              <span className="px-3 py-2 text-center font-semibold"><span className="inline-flex items-center gap-1">Actions <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="4" cy="8" r="1.6" /><circle cx="12" cy="4" r="1.6" /><circle cx="12" cy="12" r="1.6" /><path d="M5.4 7.2 10.6 4.8M5.4 8.8 10.6 11.2" /></svg></span></span>
            </div>
            <div className="grid grid-cols-[28px_1.4fr_1fr_1fr_1fr] items-start">
              <div className="border-r border-[#e5e5e5] px-2 py-2" />
              <div className="flex gap-2 border-r border-[#e5e5e5] px-3 py-2">
                {"image" in item && item.image ? <img src={item.image} alt="" className="h-10 w-14 object-cover" /> : null}
                <div>
                  <a href={`/search?q=${encodeURIComponent(item.address)}`} className="font-semibold text-[#1c93b5]">{item.address}{item.address.includes(",") ? "" : ", Vancouver"}, BC{"postal" in item && item.postal ? <span className="whitespace-nowrap">{` ${item.postal}`}</span> : null}</a>
                  <p>MLS # {item.mls}</p>
                  <p>MLS Status: {item.status}</p>
                  <button type="button" className="text-[#1c93b5] underline" onClick={() => composer.email("", () => chrome.toast("Message saved."))}>Send Message</button>
                </div>
              </div>
              <div className="border-r border-[#e5e5e5] px-3 py-2">
                <p className="font-semibold">{item.price}</p>
                <p>{[item.beds ? `${item.beds}bd` : "", item.baths ? `${item.baths}ba` : "", item.sqft ? `${item.sqft.toLocaleString()} sqft` : ""].filter(Boolean).join(" | ") || "Land"}</p>
                <p className="italic">Last updated {formatListingUpdated("updated" in item ? String(item.updated) : "")}</p>
              </div>
              <div className="border-r border-[#d5e8ee] px-3 py-2 text-center">
                <select className="h-8 border border-[#ccc] bg-white px-1 text-[#1c93b5]" aria-label={`Feature ${item.address}`} value={featureChoice[item.id] || "General Listing (default)"} onChange={(event) => setFeatureChoice((current) => ({ ...current, [item.id]: event.target.value }))}>
                  <option>General Listing (default)</option>
                  <option>Feature</option>
                  <option>{"Don't Feature"}</option>
                </select>
              </div>
              <div className="flex flex-col items-center gap-1 px-3 py-2">
                <button type="button" className="border border-[#1c93b5] px-2 py-1 text-[#1c93b5]" onClick={() => chrome.openModal(<BuyerMatchesModal listing={item} onClose={chrome.closeModal} />)}>Buyer Matches</button>
                <button type="button" className="border border-[#1c93b5] bg-white px-2 py-1 text-[#1c93b5]" onClick={() => chrome.openModal(<TextResponderModal address={item.address} onClose={chrome.closeModal} />)}>Text Responder</button>
              </div>
            </div>
          </article>
        )) : <p className="bg-white px-4 py-8 text-center text-[14px]">No listings in {pipeline}.</p>}
        </div>
      </div>
    </div>
  );
}

function BuyerMatchesModal({ listing, onClose }: { listing: { address: string; price: string; mls: string; beds: number; baths: number; sqft: number; year?: number }; onClose: () => void }) {
  const { leads } = useLeads();
  const { state, ready } = useCinc();
  const matches = leads.filter((lead) => lead.source !== "seller_signup" && lead.intent !== "seller" && leadMatchesListing(lead, listing, state.trashed)).slice(0, 8);
  const views = matches.reduce((sum, lead) => sum + (lead.viewedProperties?.length || 0), 0);
  const inquiries = matches.filter((lead) => lead.source === "ask_question" || lead.source === "showing_request").length;
  return (
    <ModalFrame title="Buyer Matches" wide onClose={onClose}>
      <div className="mb-3 grid gap-1 text-[13px] md:grid-cols-2">
        <p><b>Address</b> {listing.address}</p>
        <p><b>Price</b> {listing.price}</p>
        <p><b>MLS #</b> {listing.mls}</p>
        <p><b>Beds / Baths</b> {listing.beds} / {listing.baths}</p>
        <p><b>Square Feet</b> {listing.sqft.toLocaleString()}</p>
        <p><b>Year Built</b> {listing.year || "--"}</p>
        <p><b>Total Views</b> {views}</p>
        <p><b>Total Inquiries</b> {inquiries}</p>
      </div>
      {!ready ? <p className="text-[13px] text-[#666]">Loading matches…</p> : (
        <ul className="text-[13px]">
          {matches.map((lead) => <li key={lead.id} className="border-t border-[#eee] py-1"><a className="text-[#1c93b5]" href={href.lead(lead.id)}>{lead.name}</a></li>)}
          {!matches.length ? <li className="text-[#666]">No buyer matches for this listing.</li> : null}
        </ul>
      )}
      <div className="mt-3 text-right"><Btn kind="teal" onClick={onClose}>Ok</Btn></div>
    </ModalFrame>
  );
}

function TextResponderModal({ address, onClose }: { address: string; onClose: () => void }) {
  const chrome = useChrome();
  const [code, setCode] = useState("");
  return (
    <ModalFrame title="Text Responder" onClose={onClose}>
      <p className="text-[13px]">Create a text code for {address}.</p>
      <input className={`${inputCls} mt-2`} placeholder="Text code" value={code} onChange={(event) => setCode(event.target.value)} />
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => { chrome.toast(code.trim() ? `Text responder ${code.trim()} saved.` : "Enter a text code."); if (code.trim()) onClose(); }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function CampaignModal({ onClose, number }: { onClose: () => void; number: string }) {
  const { update } = useCinc();
  const chrome = useChrome();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [property, setProperty] = useState("Any listing");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  return (
    <ModalFrame title="New Campaign" onClose={onClose}>
      {error ? <p role="alert" className="mb-2 bg-[#fde7ec] px-2 py-1 text-[12px] text-[#c62828]">{error}</p> : null}
      <Field label="Campaign name"><input autoFocus className={inputCls} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Texting number"><input className={inputCls} readOnly value={number} /></Field>
      <Field label="Text response"><textarea className="h-24 w-full border border-[#ccc] p-2 text-[13px]" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Thanks for your interest. Reply STOP to opt out." /></Field>
      <Field label="Property">
        <select className={inputCls} value={property} onChange={(event) => setProperty(event.target.value)}>
          <option>Any listing</option>
          {CRM_PROPERTIES.map((item) => <option key={item.id}>{item.address}</option>)}
        </select>
      </Field>
      <Field label="Property text code"><input className={inputCls} value={code} onChange={(event) => setCode(event.target.value)} placeholder="TXT10" /></Field>
      <label className="mb-2 block text-[13px]"><input type="checkbox" defaultChecked /> Active</label>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => {
          if (!name.trim() || !message.trim()) { setError("Enter a campaign name and a text response."); return; }
          update((current) => ({ ...current, campaigns: [...current.campaigns, { id: uid("camp"), name: name.trim(), message: message.trim(), active: true, number, property, code: code.trim() || `TXT${current.campaigns.length + 10}` }] }));
          chrome.toast("Campaign saved.");
          onClose();
        }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function TextResponder() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [line, setLine] = useState("778-200-5837");
  useEffect(() => {
    void fetch("/api/office/send", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { fromNumber?: string | null } | null;
      const digits = (data?.fromNumber || "").replace(/\D/g, "");
      const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
      if (local.length === 10) setLine(`${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`);
    }).catch(() => undefined);
  }, []);
  return (
    <div className="p-4">
      <div className="mb-3 flex items-center">
        <h2 className="flex-1 text-center text-[16px] font-bold">Your texting number: {line}</h2>
        <button type="button" className="mr-2 h-[22px] bg-[#1c93b5] px-3 text-[12px] text-white" onClick={() => chrome.openModal(
          <ModalFrame title="Text templates" onClose={chrome.closeModal}>
            <ul className="max-h-64 space-y-2 overflow-auto text-[13px]">
              {state.templates.filter((item) => item.type === "Text").map((item) => (
                <li key={item.id} className="border border-[#eee] p-2">
                  <p className="font-semibold">{item.name}</p>
                  <p className="text-[#666]">{item.body || `Hi, this is Casey Archibald at Archibald Real Estate Group. ${item.name}. Call or text (604) 363-7858. Reply STOP to opt out.`}</p>
                </li>
              ))}
              {!state.templates.some((item) => item.type === "Text") ? <li>No text templates yet.</li> : null}
            </ul>
            <div className="mt-3 text-right"><Btn onClick={chrome.closeModal}>Close</Btn></div>
          </ModalFrame>
        )}>Templates</button>
        <button type="button" className="h-[22px] bg-[#1c93b5] px-3 text-[12px] text-white" onClick={() => chrome.openModal(<CampaignModal number={line} onClose={chrome.closeModal} />)}>New Campaign</button>
      </div>
      <table className="w-full border border-[#e5e5e5] bg-white text-left text-[12px]">
        <thead>
          <tr>{["Campaign", "Number", "Text Response", "Property", "Text Code", "Actions"].map((col) => <th key={col} className="border-r border-[#eee] px-2 py-2 font-semibold">{col}</th>)}</tr>
        </thead>
        <tbody>
          {state.campaigns.map((item) => (
            <tr key={item.id} className="border-t border-[#eee]">
              <td className="px-2 py-2">{item.name}</td>
              <td>{item.number || "(604) 363-7858"}</td>
              <td>{item.message}</td>
              <td>{item.property || "—"}</td>
              <td>{item.code || "—"}</td>
              <td>
                <button type="button" className="text-[#1c93b5]" onClick={() => update((current) => ({ ...current, campaigns: current.campaigns.map((camp) => camp.id === item.id ? { ...camp, active: !camp.active } : camp) }))}>{item.active ? "Pause" : "Resume"}</button>
                {" · "}
                <button type="button" className="text-[#d9363e]" onClick={() => update((current) => ({ ...current, campaigns: current.campaigns.filter((camp) => camp.id !== item.id) }))}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AddPocket() {
  const { update } = useCinc();
  const chrome = useChrome();
  const [form, setForm] = useState({ address: "", city: "", postal: "", price: "", beds: "", baths: "", sqft: "", lot: "", type: "House", year: "", status: "Active", agent: "Kayla Gerak", description: "" });
  const [error, setError] = useState("");
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  return (
    <div className="mx-auto max-w-3xl p-4">
      <h1 className="mb-3 text-[18px] font-semibold">Add Pocket Listing</h1>
      <div className="bg-white p-4">
        {error ? <p role="alert" className="mb-2 bg-[#fde7ec] px-2 py-1 text-[12px] text-[#c62828]">{error}</p> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Street address"><input className={inputCls} value={form.address} onChange={(event) => set("address", event.target.value)} /></Field>
          <Field label="City"><input className={inputCls} value={form.city} onChange={(event) => set("city", event.target.value)} /></Field>
          <Field label="Postal code"><input className={inputCls} value={form.postal} onChange={(event) => set("postal", event.target.value)} /></Field>
          <Field label="Price"><input className={inputCls} value={form.price} onChange={(event) => set("price", event.target.value)} /></Field>
          <Field label="Beds"><input className={inputCls} value={form.beds} onChange={(event) => set("beds", event.target.value)} /></Field>
          <Field label="Baths"><input className={inputCls} value={form.baths} onChange={(event) => set("baths", event.target.value)} /></Field>
          <Field label="Sqft"><input className={inputCls} value={form.sqft} onChange={(event) => set("sqft", event.target.value)} /></Field>
          <Field label="Lot size"><input className={inputCls} value={form.lot} onChange={(event) => set("lot", event.target.value)} /></Field>
          <Field label="Property type">
            <select className={inputCls} value={form.type} onChange={(event) => set("type", event.target.value)}><option>House</option><option>Condo</option><option>Townhouse</option><option>Land</option></select>
          </Field>
          <Field label="Year built"><input className={inputCls} value={form.year} onChange={(event) => set("year", event.target.value)} /></Field>
          <Field label="Status">
            <select className={inputCls} value={form.status} onChange={(event) => set("status", event.target.value)}><option>Active</option><option>Pending</option><option>Sold</option></select>
          </Field>
          <Field label="Listing agent">
            <select className={inputCls} value={form.agent} onChange={(event) => set("agent", event.target.value)}><option>Kayla Gerak</option><option>Casey Archibald</option><option>Anastasiia Borovyk</option><option>Kevin Barrett</option></select>
          </Field>
        </div>
        <Field label="Description"><textarea className="mt-2 h-24 w-full border border-[#ccc] p-2 text-[13px]" value={form.description} onChange={(event) => set("description", event.target.value)} /></Field>
        <div className="mt-3 flex justify-end gap-2">
          <a href={href.properties} className="inline-flex h-6 items-center border border-[#ccc] px-2 text-[12px]">Cancel</a>
          <Btn kind="teal" onClick={() => {
            if (!form.address.trim() || !form.price.trim()) { setError("Enter a street address and a price."); return; }
            update((current) => ({ ...current, pocket: [...current.pocket, { id: uid("pocket"), address: `${form.address}, ${form.city}`, mls: "POCKET", status: form.status, price: form.price, beds: Number(form.beds) || 0, baths: Number(form.baths) || 0, sqft: Number(form.sqft) || 0, feature: form.type }] }));
            chrome.toast("Pocket listing saved.");
            go(href.properties);
          }}>Save</Btn>
        </div>
      </div>
    </div>
  );
}

export function SellerView() {
  const office = useOfficeSession();
  const [sites, setSites] = useState<{ id: string; name: string; address: string }[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      if (Array.isArray(prefs.sellerSites)) setSites(prefs.sellerSites as { id: string; name: string; address: string }[]);
    });
  }, []);
  const allowed = !office.ready || !office.user || office.user.role === "admin" || office.user.role === "broker";
  if (!allowed) return <div className="p-4 text-[13px]">You do not have permission to edit Seller Suite pages</div>;
  return (
    <div className="p-4">
      <h1 className="text-[18px] font-semibold">Seller Suite</h1>
      <p className="mt-2 text-[13px] text-[#555]">Seller sites for this office.</p>
      <div className="mt-4 flex gap-2">
        <button type="button" className="bg-[#1c93b5] px-3 py-1 text-[13px] text-white" onClick={() => setCreating(false)}>View All Sites</button>
        <button type="button" className="border border-[#1c93b5] px-3 py-1 text-[13px] text-[#1c93b5]" onClick={() => setCreating(true)}>Add New Site</button>
      </div>
      {creating ? (
        <form className="mt-4 max-w-lg border border-[#1c93b5] bg-white p-4 text-[13px]" onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || !address.trim()) return;
          const next = [...sites, { id: `site-${Date.now()}`, name: name.trim(), address: address.trim() }];
          setSites(next);
          void saveOfficePrefs({ sellerSites: next });
          void fetch("/api/site/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sellerSites: next }) });
          setName("");
          setAddress("");
          setCreating(false);
        }}>
          <h2 className="mb-3 text-[16px] font-semibold">Create seller site</h2>
          <label className="mb-2 block">Site name<input className="mt-1 h-8 w-full border border-[#ccc] px-2" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="mb-3 block">Home address<input className="mt-1 h-8 w-full border border-[#ccc] px-2" value={address} onChange={(event) => setAddress(event.target.value)} /></label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)}>Cancel</button>
            <button type="submit" className="bg-[#1c93b5] px-3 py-1 text-white">Create site</button>
          </div>
        </form>
      ) : (
        <div className="mt-4 border border-[#e5e5e5] bg-white">
          <h2 className="border-b border-[#eee] px-3 py-2 font-semibold">All sites</h2>
          {sites.length ? sites.map((site) => (
            <article key={site.id} className="flex items-center justify-between border-b border-[#f3f3f3] px-3 py-2 text-[13px]">
              <div>
                <p className="font-semibold">{site.name}</p>
                <p className="text-[#666]">{site.address}</p>
                <p className="text-[12px] text-[#1c93b5]">/seller-site/{site.id}</p>
              </div>
              <div className="flex gap-2">
                <a className="text-[#1c93b5]" href={`/seller-site/${site.id}`}>Visit</a>
                <button type="button" className="text-[#1c93b5]" onClick={() => { setCreating(true); setName(site.name); setAddress(site.address); }}>Editor</button>
                <button type="button" className="text-[#d9363e]" onClick={() => {
                const next = sites.filter((item) => item.id !== site.id);
                setSites(next);
                void saveOfficePrefs({ sellerSites: next });
                void fetch("/api/site/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sellerSites: next }) });
              }}>Remove</button>
              </div>
            </article>
          )) : <p className="px-3 py-6 text-[13px] text-[#666]">No seller sites yet. Use Add New Site to create one.</p>}
        </div>
      )}
    </div>
  );
}

function CustomPageDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState("Custom page");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onMouseDown={onClose}>
      <form role="dialog" aria-modal="true" aria-label="Add Custom Page" className="w-full max-w-md bg-white p-4 shadow" onMouseDown={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); if (name.trim()) onCreate(name.trim()); }}>
        <h2 className="mb-2 text-[16px] font-semibold">Add Custom Page</h2>
        <label className="block text-[13px]">Page name<input className="mt-1 h-8 w-full border border-[#ccc] px-2" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className="inline-flex h-8 items-center border border-[#ccc] px-3 text-[13px]" onClick={onClose}>Cancel</button>
          <button className="bg-[#1c93b5] px-3 py-1 text-[13px] text-white" type="submit">Create</button>
        </div>
      </form>
    </div>
  );
}

function AgentAcceleratorView({ mode }: { mode: "accelerator" | "mysite" | "sites" }) {
  return (
    <div className="p-4 text-[13px]">
      <h1 className="text-[16px] font-semibold">{mode === "sites" ? "All Sites" : "Agent Accelerator"}</h1>
      <p className="mt-2 text-[#555]">{mode === "sites" ? "Core Platform sites for this office." : mode === "mysite" ? "Your Agent Accelerator site." : "Agent Accelerator tools for this office."}</p>
      <div className="mt-4 border border-[#e5e5e5] bg-white p-4">
        {mode === "sites" ? (
          <p>Greater Vancouver Area Home Search · Core Platform</p>
        ) : (
          <p>{mode === "mysite" ? "My Site is ready to edit from Page Editor." : "Open My Site or All Sites from the sidebar."}</p>
        )}
      </div>
    </div>
  );
}

export function WebsiteView({ page }: { page: string }) {
  const [customOpen, setCustomOpen] = useState(page === "custom");
  const [customName, setCustomName] = useState("");
  useEffect(() => {
    const open = () => setCustomOpen(true);
    window.addEventListener("cinc-add-custom-page", open);
    return () => window.removeEventListener("cinc-add-custom-page", open);
  }, []);
  useEffect(() => {
    if (page === "custom") setCustomOpen(true);
  }, [page]);
  return (
    <div>
      {page === "theme" ? <div className="p-4"><ThemeLayoutPicker /></div> : page === "accelerator" || page === "mysite" || page === "sites" ? <AgentAcceleratorView mode={page} /> : page === "custom" && !customName ? <PageEditor page="home" /> : <PageEditor page={customName ? "custom" : page} />}
      {customOpen ? <CustomPageDialog onClose={() => { setCustomOpen(false); if (page === "custom") go("/dashboard/spa#website/pages/home"); }} onCreate={(name) => { setCustomName(name); setCustomOpen(false); }} /> : null}
    </div>
  );
}

function pageStats(_id: string) {
  return { leads: 0, views: 0, conv: 0 };
}

export function LandingView({ category }: { category: "all" | "buyers" | "sellers" | "contact" }) {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [sort, setSort] = useState<"title" | "leads" | "views" | "conv">("title");
  const [dir, setDir] = useState<1 | -1>(1);
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState("");
  useEffect(() => {
    if (window.location.hash.includes("add")) setCreating(true);
  }, []);
  useEffect(() => {
    void fetch("/api/site/content", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ landingPages: state.landingPages }) });
  }, [state.landingPages]);
  const [pageQuery, setPageQuery] = useState("");
  const query = (pageQuery || chrome.leadSearch).trim().toLowerCase();
  const rows = state.landingPages
    .filter((page) => category === "all" || page.category === category)
    .filter((page) => !query || page.name.toLowerCase().includes(query))
    .sort((a, b) => {
      const as = pageStats(a.id);
      const bs = pageStats(b.id);
      const av = sort === "title" ? a.name : sort === "leads" ? as.leads : sort === "views" ? as.views : as.conv;
      const bv = sort === "title" ? b.name : sort === "leads" ? bs.leads : sort === "views" ? bs.views : bs.conv;
      return av < bv ? -dir : av > bv ? dir : 0;
    });
  function head(label: string, key: typeof sort) {
    return (
      <button type="button" onClick={() => { if (sort === key) setDir((value) => (value === 1 ? -1 : 1)); else { setSort(key); setDir(1); } }}>
        {label} {key === "title" ? "▲" : "⇅"}
      </button>
    );
  }
  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap gap-4 border-b border-[#e5e5e5] pb-2 text-[13px]">
        <a href={href.landing} className={category === "all" ? "font-semibold text-[#1c93b5]" : "text-[#555]"}>All</a>
        <a href={href.landingCat("buyers")} className={category === "buyers" ? "font-semibold text-[#1c93b5]" : "text-[#555]"}>Buyers</a>
        <a href={href.landingCat("sellers")} className={category === "sellers" ? "font-semibold text-[#1c93b5]" : "text-[#555]"}>Sellers</a>
        <a href={href.landingCat("contact")} className={category === "contact" ? "font-semibold text-[#1c93b5]" : "text-[#555]"}>Contact</a>
      </div>
      <input className="mb-3 h-8 w-full max-w-sm border border-[#ccc] px-2 text-[13px]" placeholder="Search landing pages..." value={pageQuery} onChange={(event) => setPageQuery(event.target.value)} />
      <button type="button" className="mb-3 inline-flex h-[22px] items-center gap-1 bg-[#1c93b5] px-3 text-[12px] text-white" onClick={() => setCreating(true)}>⊕ Add Landing Page</button>
      {creating ? (
        <form className="mb-4 max-w-lg border border-[#1c93b5] bg-white p-4 text-[13px]" onSubmit={(event) => {
          event.preventDefault();
          const name = draftName.trim();
          if (!name) return;
          const cat = category === "all" ? "buyers" : category;
          update((current) => ({ ...current, landingPages: [...current.landingPages, { id: uid("lp"), name, category: cat, url: `/info/${name.toLowerCase().replace(/\s+/g, "-")}`, active: false }] }));
          setDraftName("");
          setCreating(false);
          chrome.toast("Landing page created.");
        }}>
          <h2 className="mb-3 text-[16px] font-semibold">Create Landing Page</h2>
          <label className="block">Name<input className="mt-1 h-8 w-full border border-[#ccc] px-2" value={draftName} onChange={(event) => setDraftName(event.target.value)} /></label>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)}>Cancel</button>
            <button type="submit" className="bg-[#1c93b5] px-3 py-1 text-white">Create</button>
          </div>
        </form>
      ) : null}
      <div className="mb-2 grid grid-cols-[1fr_70px_110px_90px_140px] px-3 text-[12px] font-bold">
        <span>{head("Title", "title")}</span>
        <span className="text-center">{head("Leads", "leads")}</span>
        <span className="text-center">{head("Unique Views", "views")}</span>
        <span className="text-center">{head("Conversion", "conv")}</span>
        <span />
      </div>
      <div className="space-y-2">
        {rows.map((page) => (
          <article key={page.id} className="grid min-h-[120px] grid-cols-[1fr_70px_110px_90px_140px] items-center rounded bg-[#e4e4e4] px-4 py-5 shadow-sm">
            <div>
              <p className="text-[16px] font-bold">{page.name}</p>
              <p className="text-[11px]">Owner: CINC <span className="ml-1 bg-black px-1 text-[10px] text-white uppercase">{page.category}</span> {!page.active ? <span className="ml-1 bg-[#d9363e] px-1 text-[10px] text-white">Disabled</span> : null} <span className="ml-1 bg-[#1c93b5] px-1 text-[10px] text-white">CINC</span></p>
              <p className="text-[12px] text-[#1c93b5]">url: {page.url}</p>
            </div>
            <p className="text-center text-[13px] font-bold">{pageStats(page.id).leads}</p>
            <p className="text-center text-[13px] font-bold">{pageStats(page.id).views}</p>
            <p className="text-center text-[13px] font-bold">{pageStats(page.id).conv}%</p>
            <div className="flex justify-end gap-2">
              <button type="button" className="h-[22px] bg-[#1c93b5] px-3 text-[12px] text-white" onClick={() => chrome.openModal(
                <NamePrompt title="Edit page" label="Page name" onClose={chrome.closeModal} onSave={(name) => {
                  update((current) => ({ ...current, landingPages: current.landingPages.map((item) => item.id === page.id ? { ...item, name } : item) }));
                  chrome.closeModal();
                }} />
              )}>Edit</button>
              <button type="button" className="border border-[#d9363e] px-2 py-0.5 text-[12px] text-[#d9363e]" onClick={() => update((current) => ({ ...current, landingPages: current.landingPages.filter((item) => item.id !== page.id) }))}>Remove</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

async function savePreferences(patch: Record<string, unknown>): Promise<string | null> {
  const response = await fetch("/api/office/preferences", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  const data = (await response.json().catch(() => null)) as { message?: string } | null;
  return response.ok ? null : data?.message || "Could not save those settings.";
}

export function SettingsTabs({ active }: { active: string }) {
  const tabs: [string, string, string][] = [
    ["profile", "Profile", href.profile],
    ["settings", "Settings", href.settings],
    ["integrations", "Integrations", href.integrations],
    ["advanced", "Advanced", href.advanced],
    ["notifications", "Notifications", href.notifications],
    ["customlinks", "Custom Links", href.customLinks],
  ];
  return (
    <div className="mb-4 grid grid-cols-6 text-[13px]">
      {tabs.map(([id, label, link]) => (
        <a
          key={id}
          href={link}
          className={`border border-[#c8c8c8] px-2 py-2 text-center ${active === id ? "border-b-white bg-white font-semibold text-[#243238]" : "bg-[#f7f7f7] text-[#333] hover:bg-white"}`}
        >
          {label}
        </a>
      ))}
    </div>
  );
}

export function SettingsView({ tab }: { tab: "profile" | "settings" | "integrations" | "advanced" | "notifications" | "customlinks" | "general" | "searchpage" | "dialer" | "fields" | "theme" | "billing" | "aiseo" }) {
  const { update } = useCinc();
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    fetch("/api/office/preferences", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as { preferences?: Record<string, unknown> } | null;
        const prefs = data?.preferences;
        if (!response.ok || !prefs) return;
        update((current) => ({
          ...current,
          settings: { ...current.settings, ...((prefs.settings as object) || {}) },
          notifications: { ...current.notifications, ...((prefs.notifications as object) || {}) },
          customLinks: Array.isArray(prefs.customLinks) ? prefs.customLinks as typeof current.customLinks : current.customLinks,
          advanced: (() => {
            const advanced = { ...current.advanced, ...((prefs.advanced as object) || {}) } as typeof current.advanced;
            if (advanced.companyName === "QA Test") advanced.companyName = "";
            return advanced;
          })(),
        }));
      })
      .catch(() => undefined);
  }, [update]);
  return (
    <div className="w-full">
      {tab === "general" || tab === "searchpage" || tab === "dialer" || tab === "fields" || tab === "theme" || tab === "billing" || tab === "aiseo" ? <OfficeSettingsPage tab={tab} /> : <SettingsTabs active={tab} />}
      {tab === "profile" ? <ProfileTab /> : null}
      {tab === "settings" ? <SettingsTab /> : null}
      {tab === "integrations" ? <IntegrationsTab /> : null}
      {tab === "notifications" ? <NotificationsTab /> : null}
      {tab === "customlinks" ? <CustomLinksTab /> : null}
      {tab === "advanced" ? <AdvancedTab /> : null}
    </div>
  );
}

function ProfileTab() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const office = useOfficeSession();
  const profile = state.profile;
  const set = (key: keyof typeof profile, value: string) => update((current) => ({ ...current, profile: { ...current.profile, [key]: value } }));
  const hydrated = useRef(false);
  useEffect(() => {
    const user = office.user;
    if (!user || hydrated.current) return;
    hydrated.current = true;
    queueMicrotask(() => {
      update((current) => ({
        ...current,
        profile: {
          ...current.profile,
          email: user.email,
          cell: user.cell,
          home: user.home,
          office: user.office,
          first: user.firstName,
          last: user.lastName,
          title: user.title,
          license: user.license,
          loan: user.loan,
          bio: user.bio,
          subdomain: user.subdomain,
          facebook: user.facebook,
          google: user.google,
          pinterest: user.pinterest,
          twitter: user.twitter,
          instagram: user.instagram,
          youtube: user.youtube,
          linkedin: user.linkedin,
          signature: user.signature,
        },
      }));
    });
  }, [office.user, update]);
  async function persist(okMessage: string) {
    if (!office.user || office.user.id === "bootstrap" || !office.database?.connected) {
      chrome.toast(office.database && !office.database.connected ? office.database.message : `${okMessage} on this device.`);
      return;
    }
    const current = state.profile;
    const response = await fetch(`/api/office/users/${office.user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: current.email,
        cell: current.cell,
        home: current.home,
        office: current.office,
        firstName: current.first,
        lastName: current.last,
        title: current.title,
        license: current.license,
        loan: current.loan,
        bio: current.bio,
        subdomain: current.subdomain,
        facebook: current.facebook,
        google: current.google,
        pinterest: current.pinterest,
        twitter: current.twitter,
        instagram: current.instagram,
        youtube: current.youtube,
        linkedin: current.linkedin,
        signature: current.signature,
      }),
    });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    chrome.toast(response.ok ? `${okMessage} Saved in the office database.` : data?.message || "Could not save your profile.");
    if (response.ok) office.refresh();
  }
  const [recoveryUrl, setRecoveryUrl] = useState<string | null>(null);
  const [recoveryNote, setRecoveryNote] = useState<string | null>(null);
  async function sendRecovery(channel: "email" | "text") {
    if (!office.user || office.user.id === "bootstrap" || !office.database?.connected) {
      chrome.toast(office.database && !office.database.connected ? office.database.message : "Recovery links need the office database.");
      return;
    }
    const response = await fetch(`/api/office/users/${office.user.id}/link`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "reset", channel }),
    });
    const data = (await response.json().catch(() => null)) as { url?: string; message?: string } | null;
    if (!response.ok || !data?.url) {
      chrome.toast(data?.message || "Could not create a recovery link.");
      return;
    }
    setRecoveryUrl(data.url);
    setRecoveryNote(data.message || "Copy this link.");
    chrome.toast(data.message || "Recovery link ready.");
  }
  const socials: [string, keyof typeof profile][] = [
    ["Facebook Page", "facebook"],
    ["Google+ Page", "google"],
    ["Pinterest Page", "pinterest"],
    ["Twitter Profile", "twitter"],
    ["Instagram Profile", "instagram"],
    ["YouTube Profile", "youtube"],
    ["LinkedIn Profile", "linkedin"],
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
      <Card title="Login Info">
        <div className="mb-2 flex items-center justify-between text-[13px]"><span>Email</span><span>{profile.email}</span></div>
        <PasswordReset />
        {recoveryUrl ? (
          <div className="mt-3 border border-[#1c93b5] bg-[#f3fafc] p-3 text-[13px]">
            <p className="font-semibold text-[#243238]">{recoveryNote}</p>
            <p className="mt-1 break-all text-[#1c93b5]">{recoveryUrl}</p>
          </div>
        ) : null}
      </Card>
      <Card title="Site Subdomain" action={<Btn kind="blue" onClick={() => void persist("Subdomain saved.")}>Update</Btn>}>
        <label className="grid grid-cols-[160px_1fr] items-center gap-3 text-[14px]">
          <span className="text-right">Subdomain</span>
          <input className={inputCls} value={profile.subdomain} onChange={(event) => set("subdomain", event.target.value)} />
        </label>
        <p className="mt-2 pl-[172px] text-[13px] text-[#666]">.greatervancouverhomesearch.com</p>
      </Card>
      <Card title="Agent CINC Number">
        <CincNumberField />
      </Card>
      <Card title="Agent Links & Social Media" action={<Btn kind="blue" onClick={() => void persist("Social links saved.")}>Update</Btn>}>
        {socials.map(([label, key]) => (
          <label key={key} className="mb-3 grid grid-cols-[160px_1fr] items-center gap-3 text-[14px]">
            <span className="text-right">{label}</span>
            <input className={inputCls} value={profile[key]} onChange={(event) => set(key, event.target.value)} />
          </label>
        ))}
      </Card>
      </div>
      <div className="space-y-4">
      <Card title="Personal Info" action={<Btn kind="blue" onClick={() => void persist("Personal info saved.")}>Update</Btn>}>
        <div className="mb-3 flex items-center gap-3">
          <span className="grid h-16 w-16 place-items-center overflow-hidden rounded-full bg-[#d7e3ea] text-[12px] text-[#5c7c8c]">{profile.photoName ? <img src={profile.photoName} alt="" className="h-full w-full object-cover" /> : "Photo"}</span>
          <label className="text-[13px] text-[#1c93b5]">
            Upload photo
            <input type="file" accept="image/*" className="mt-1 block text-[12px] text-[#333]" onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => set("photoName", String(reader.result || ""));
              reader.readAsDataURL(file);
            }} />
          </label>
        </div>
        {([
          ["First Name", "first"],
          ["Last Name", "last"],
          ["Email", "email"],
          ["Cell Phone", "cell"],
          ["Home Phone", "home"],
          ["Office Phone", "office"],
          ["Title", "title"],
          ["License Number", "license"],
          ["Loan App URL", "loan"],
        ] as const).map(([label, key]) => (
          <label key={key} className="mb-3 grid grid-cols-[160px_1fr] items-center gap-3 text-[14px]">
            <span className="text-right">{label}</span>
            <input className={inputCls} value={profile[key]} onChange={(event) => set(key, event.target.value)} />
          </label>
        ))}
        <label className="mb-3 grid grid-cols-[160px_1fr] items-start gap-3 text-[14px]">
          <span className="pt-2 text-right">Biography</span>
          <textarea className="h-24 w-full border border-[#ccc] p-2 text-[14px]" value={profile.bio} onChange={(event) => set("bio", event.target.value)} />
        </label>
      </Card>
      <Card title="Signature" action={<Btn kind="blue" onClick={() => void persist("Signature saved.")}>Update</Btn>}>
        <p className="mb-1 text-[13px] text-[#888]">Paragraph · 10pt</p>
        <textarea className="h-24 w-full border border-[#ccc] p-2 text-[14px]" value={profile.signature} onChange={(event) => set("signature", event.target.value)} />
      </Card>
      </div>
    </div>
  );
}

function PasswordReset() {
  const office = useOfficeSession();
  const chrome = useChrome();
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [message, setMessage] = useState("");
  const rules = [
    next.length >= 8,
    /[A-Za-z]/.test(next) && /\d/.test(next),
    next.length > 0 && next === again,
  ];
  return (
    <div className="mt-3 border-t border-[#eee] pt-3 text-[13px]">
      <label className="mb-2 block">New Password<input type="password" className={inputCls} value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" /></label>
      <label className="mb-2 block">Reenter Password<input type="password" className={inputCls} value={again} onChange={(event) => setAgain(event.target.value)} autoComplete="new-password" /></label>
      <details className="mb-2">
      <summary className="cursor-pointer text-[#1c93b5]">Password Requirements</summary>
      <ul className="mb-2 list-disc pl-5 text-[12px]">
        <li className={rules[0] ? "text-[#2e9e5b]" : ""}>At least 8 characters</li>
        <li className={rules[1] ? "text-[#2e9e5b]" : ""}>A letter and a number</li>
        <li className={rules[2] ? "text-[#2e9e5b]" : ""}>The two passwords match</li>
      </ul>
      </details>
      <Btn kind="blue" disabled={!rules.every(Boolean)} onClick={() => {
        if (!office.user) { setMessage("Sign in to reset the password."); return; }
        void fetch(`/api/office/users/${office.user.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: next }),
        }).then(async (response) => {
          const data = (await response.json().catch(() => null)) as { message?: string } | null;
          const text = response.ok ? "Password updated." : data?.message || "Could not reset the password.";
          setMessage(text);
          chrome.toast(text);
          if (response.ok) { setNext(""); setAgain(""); }
        });
      }}>Reset Password</Btn>
      {message ? <p className="mt-2 text-[12px] text-[#1c93b5]">{message}</p> : null}
    </div>
  );
}

function formatAgentPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length < 4) return digits;
  if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function CincNumberField() {
  const [value, setValue] = useState(AGENT_NUMBER);
  const [note, setNote] = useState("");
  useEffect(() => {
    void loadOfficePrefs().then((prefs) => {
      if (typeof prefs.cincNumber === "string" && prefs.cincNumber.replace(/\D/g, "").length === 10) setValue(formatAgentPhone(prefs.cincNumber));
    });
  }, []);
  return (
    <>
      <input className={inputCls} inputMode="tel" aria-label="Agent phone number" value={value} onChange={(event) => setValue(formatAgentPhone(event.target.value))} />
      <div className="mt-2 text-right"><Btn kind="blue" onClick={() => {
        if (value.replace(/\D/g, "").length !== 10) { setNote("Enter a 10-digit phone number."); return; }
        void saveOfficePrefs({ cincNumber: value }).then((error) => setNote(error || "Phone number saved."));
      }}>Update</Btn></div>
      {note ? <p className="mt-2 text-[12px] text-[#1c93b5]">{note}</p> : null}
    </>
  );
}

function OfficeLine() {
  const [line, setLine] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    void fetch("/api/office/send", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { fromNumber?: string | null } | null;
      setLine(data?.fromNumber || null);
    }).catch(() => setLine(null));
  }, []);
  return (
    <p className="mb-3 text-[13px]">
      {line === undefined ? "Checking the calling line…" : line ? `Calls and texts from a lead use ${line}.` : "Calling and texting are not connected."}
    </p>
  );
}

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border border-[#b7dbe6] bg-[#f3f3f3]">
      <h2 className="py-3 text-center text-[18px] font-bold text-[#243238]">{title}</h2>
      <div className="bg-white p-4">
        {children}
        {action ? <div className="mt-4 text-right">{action}</div> : null}
      </div>
    </section>
  );
}

function officeDate() {
  const date = new Date();
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}-${date.getFullYear()}`;
}

function reminderTitle(title: string, leadName = "") {
  const parsed = title.match(/^(?:Call|Email|Other):\s*(.*?)(?:\s+—\s.*)?(?:\s+\([^)]+\))?$/);
  const name = (parsed?.[1] || title).replace(/^(?:Call|Email|Other):\s+/, "").trim();
  if (/^lead$/i.test(name) && leadName) return leadName;
  return name || leadName || title;
}

function reminderWhen(due: string) {
  const match = due.match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{1,2}:\d{2}) (AM|PM))?/);
  if (!match) return due;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const label = date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return match[4] ? `${label} at ${match[4]} ${match[5]}` : label;
}

function reminderLead(id: string, leads: { id: string; name: string }[], stored?: string) {
  const names = [
    leads.find((lead) => lead.id === id)?.name,
    leads.find((lead) => id && (lead.id.endsWith(id) || id.endsWith(lead.id)))?.name,
    CRM_LEADS.find((lead) => lead.id === id)?.name,
    stored,
  ];
  return names.find((name) => name && !/^(lead|this lead|open this lead)$/i.test(name.trim())) || "";
}

function NamePrompt({ title, label, onClose, onSave }: { title: string; label: string; onClose: () => void; onSave: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <ModalFrame title={title} onClose={onClose}>
      <Field label={label}><input className={inputCls} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="blue" onClick={() => { if (name.trim()) onSave(name.trim()); }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function SettingsTab() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const form = state.settings;
  const set = (key: keyof typeof form, value: string) => update((current) => ({ ...current, settings: { ...current.settings, [key]: value } }));
  const left: [string, keyof typeof form, string[]][] = [
    ["Lead Text Alerts", "leadTextAlerts", ["Disabled", "Enabled"]],
    ["Plain Text Emails", "plainText", ["No", "Yes"]],
    ["Chat Notifications", "chat", ["Disabled", "Enabled"]],
    ["Contact Info Notification", "contactInfo", ["No", "Yes"]],
    ["Receive Lead Summary", "leadSummary", ["No", "Yes"]],
    ["...how often?", "summaryOften", ["Daily", "Weekly", "Monthly"]],
  ];
  const right: [string, keyof typeof form, string[]][] = [
    ["Login Landing Page", "landing", ["Leads Dashboard", "Launchpad"]],
    ["User Usage Report", "usageReport", ["Off", "On"]],
    ["Property View Report", "viewReport", ["Off", "On"]],
  ];
  return (
    <div className="border border-[#e5e5e5] bg-white p-4">
      <div className="grid gap-8 md:grid-cols-2">
        <div>{left.map(([label, key, options]) => (
          <label key={key} className="mb-3 grid grid-cols-[1fr_300px] items-center gap-3 text-[16px]">
            <span className="text-right font-bold">{label}</span>
            <select className="h-10 border border-[#ccc] bg-white px-2 text-[16px]" value={form[key]} onChange={(event) => set(key, event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select>
          </label>
        ))}</div>
        <div>
          {right.map(([label, key, options]) => (
            <label key={key} className="mb-3 grid grid-cols-[1fr_300px] items-center gap-3 text-[16px]">
              <span className="text-right font-bold">{label}</span>
              <select className="h-10 border border-[#ccc] bg-white px-2 text-[16px]" value={form[key]} onChange={(event) => set(key, event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select>
            </label>
          ))}
          <label className="mb-3 grid grid-cols-[1fr_300px] items-center gap-3 text-[16px]">
            <span className="text-right font-bold">Property View Count</span>
            <input className="h-10 border border-[#ccc] px-2 text-[16px]" inputMode="numeric" value={form.viewCount} onChange={(event) => set("viewCount", event.target.value.replace(/[^0-9]/g, ""))} />
          </label>
          <label className="mb-3 grid grid-cols-[1fr_300px] items-center gap-3 text-[16px]">
            <span className="text-right font-bold">Property View Notes</span>
            <select className="h-10 border border-[#ccc] bg-white px-2 text-[16px]" value={form.viewNotes} onChange={(event) => set("viewNotes", event.target.value)}><option>Off</option><option>On</option></select>
          </label>
          <p className="grid grid-cols-[1fr_300px] text-[13px]"><span className="text-right font-bold">Agent MDID</span><strong className="pl-3 font-mono text-[12px]">{MDID}</strong></p>
        </div>
      </div>
      <div className="mt-4 text-right"><Btn kind="blue" onClick={() => { void savePreferences({ settings: form }).then((error) => chrome.toast(error || "Settings saved.")); }}>Update</Btn></div>
    </div>
  );
}

function BrandLogo({ name }: { name: string }) {
  if (name === "Google") {
    return (
      <span className="inline-flex items-center gap-2" aria-label="Google">
        <svg className="h-8 w-8" viewBox="0 0 24 24" aria-hidden><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"/><path fill="#34A853" d="M12 22c2.7 0 5-0.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1A10 10 0 0 0 2 12c0 1.6.4 3.1 1.1 4.6L6.4 14z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.9 14.7 2 12 2A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 5.9 12 5.9z"/></svg>
        <span className="text-[22px] font-semibold text-[#4285F4]">Google</span>
      </span>
    );
  }
  if (name === "Slack") {
    return (
      <span className="inline-flex items-center gap-2" aria-label="Slack">
        <svg className="h-8 w-8" viewBox="0 0 24 24" aria-hidden><rect x="3" y="10" width="6" height="4" rx="2" fill="#36C5F0"/><rect x="10" y="3" width="4" height="6" rx="2" fill="#2EB67D"/><rect x="15" y="10" width="6" height="4" rx="2" fill="#ECB22E"/><rect x="10" y="15" width="4" height="6" rx="2" fill="#E01E5A"/></svg>
        <span className="text-[22px] font-semibold text-[#611f69]">slack</span>
      </span>
    );
  }
  const marks: Record<string, { text: string; color: string }> = {
    Flair: { text: "Flair", color: "#1f8a4c" },
    "Follow Up Boss": { text: "follow up boss", color: "#f15a24" },
    Zapier: { text: "zapier", color: "#ff4a00" },
    "CRM Connect": { text: "CRM Connect", color: "#1c93b5" },
    BrokerMint: { text: "BROKERMINT", color: "#1b3a4b" },
    "Zillow Tech Connect": { text: "Zillow", color: "#006aff" },
    "Zillow Contact API": { text: "Zillow", color: "#006aff" },
    Dotloop: { text: "dotloop", color: "#1f4b99" },
    Mojo: { text: "MOJO", color: "#c41230" },
    ProLinc: { text: "ProLinc", color: "#0b6b4f" },
    "API Nation": { text: "API Nation", color: "#5b3cc4" },
    "External Email Tracking": { text: "Email Tracking", color: "#333" },
  };
  const mark = marks[name] || { text: name, color: "#333" };
  return <span className="text-[22px] leading-none font-semibold tracking-tight" style={{ color: mark.color }}>{mark.text}</span>;
}

function IntegrationsTab() {
  const { state, update } = useCinc();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      {INTEGRATIONS.map((name) => (
        <section key={name} className="mb-2 border border-[#e5e5e5] bg-white">
          <div className="flex min-h-[64px] items-center gap-3 px-4">
            <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left" onClick={() => setOpen(open === name ? null : name)}>
              <BrandLogo name={name} />
              {name.startsWith("Zillow") ? <span className="text-[14px] text-[#555]">{name.replace("Zillow ", "")}</span> : null}
            </button>
            <button type="button" aria-label={`${open === name ? "Hide" : "Show"} ${name}`} className="px-1 text-[22px] leading-none text-[#9aa0a6]" onClick={() => setOpen(open === name ? null : name)}>⌄</button>
          </div>
          {open === name ? (
            <div className="px-4 pb-4 text-[13px] text-[#555]">
              <p>Connect {name} for this office. Nothing is sent to {name}.</p>
              <button type="button" className="mt-2 h-8 border border-[#1c93b5] px-3 text-[12px] font-semibold text-[#1c93b5]" onClick={() => update((current) => ({ ...current, integrations: { ...current.integrations, [name]: !current.integrations[name] } }))}>
                {state.integrations[name] ? "Disconnect" : "Connect"}
              </button>
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}

function PondModal({ onClose }: { onClose: () => void }) {
  const { state, update } = useCinc();
  const names = ["Anastasiia Borovyk", "Casey Archibald", "Cassie Kang", "Kevin Barrett", "Chantel Machnik"];
  return (
    <ModalFrame title="Pond agent notifications" onClose={onClose}>
      <p className="mb-2 text-[13px] text-[#666]">Kayla Gerak owns the pond. A checked agent gets an in-office copy. Pond alerts are not texted.</p>
      {names.map((name) => {
        const on = Boolean(state.notifications[`pond:${name}`]?.cinc);
        return (
          <label key={name} className="flex items-center gap-2 py-1 text-[13px]">
            <input
              type="checkbox"
              checked={on}
              onChange={() => update((current) => ({
                ...current,
                notifications: { ...current.notifications, [`pond:${name}`]: { cinc: !on, email: false, text: false } },
              }))}
            />
            {name}
          </label>
        );
      })}
      <div className="mt-3 text-right"><Btn kind="teal" onClick={onClose}>Done</Btn></div>
    </ModalFrame>
  );
}

function NotificationsTab() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [dest, setDest] = useState<{ alertEmail: string | null; agentEmail: string; channels: { email: boolean; sms: boolean } } | null>(null);
  const [alerts, setAlerts] = useState<{ id: string; title: string; body: string; createdAt: string }[]>([]);
  function loadAlerts() {
    void fetch("/api/office/notifications", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { alertEmail?: string | null; agentEmail?: string; channels?: { email: boolean; sms: boolean }; alerts?: { id: string; title: string; body: string; createdAt: string }[] } | null;
      if (!response.ok || !data) return;
      setDest({ alertEmail: data.alertEmail ?? null, agentEmail: data.agentEmail || "", channels: data.channels || { email: false, sms: false } });
      setAlerts(data.alerts || []);
    });
  }
  useEffect(() => { loadAlerts(); }, []);
  return (
    <div className="bg-white p-4">
      {NOTIFY_GROUPS.map((group) => (
        <section key={group.title} className="mb-4">
          <h3 className="mb-2 text-[11px] font-bold tracking-wide uppercase">{group.title}</h3>
          <div className="grid gap-3 md:grid-cols-3">
            {group.items.map((item) => {
              const pref = state.notifications[item.id] ?? { cinc: false, email: false, text: true };
              const toggle = (key: "cinc" | "email" | "text") => {
                const next = { ...pref, [key]: !pref[key] };
                const notifications = { ...state.notifications, [item.id]: next };
                update((current) => ({ ...current, notifications }));
                void savePreferences({ notifications }).then((error) => {
                  if (error) chrome.toast(error);
                });
              };
              return (
                <article key={item.id} className="relative bg-[#f3f3f3] p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-bold">{item.id}</p>
                    <button type="button" className="bg-[#1c93b5] px-1 text-[10px] text-white" onClick={() => { void fetch("/api/office/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: item.id, email: item.id === "New Leads" ? true : pref.email }) }).then(async (response) => { const data = (await response.json().catch(() => null)) as { message?: string } | null; chrome.toast(data?.message || "Test saved in the office alert list."); loadAlerts(); }); }}>TEST</button>
                  </div>
                  <p className="mt-1 text-[12px] text-[#666]">{item.description}</p>
                  <div className="mt-2 flex gap-3 text-[11px]">
                    {(["cinc", "email", "text"] as const).filter((key) => !item.channels || item.channels.includes(key)).map((key) => (
                      <label key={key}><input type="checkbox" checked={pref[key]} onChange={() => toggle(key)} /> {key === "cinc" ? "CINCAgent" : key === "email" ? "Email" : "Text"}</label>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
      <h2 className="text-[13px] font-bold tracking-wide">MASTER SETTINGS</h2>
      <div className="my-3 border border-[#eee] p-3">
        <p className="mb-2 text-[12px] font-bold">Subscription</p>
        {(["cinc", "email", "text"] as const).map((key) => (
          <label key={key} className="mr-4 text-[13px]">
            <input type="checkbox" checked={Boolean(state.notifications.subscription?.[key] ?? key !== "text")} onChange={() => {
              const current = state.notifications.subscription ?? { cinc: true, email: true, text: false };
              const subscription = { ...current, [key]: !current[key] };
              update((next) => ({ ...next, notifications: { ...next.notifications, subscription } }));
            }} /> {key === "cinc" ? "CINCAgent" : key === "email" ? "Email" : "Text"}
          </label>
        ))}
        <div className="mt-3 text-right"><Btn kind="blue" onClick={() => { void savePreferences({ notifications: state.notifications }).then((error) => chrome.toast(error || "Notifications updated.")); }}>Update</Btn></div>
      </div>
    </div>
  );
}

function AdvancedTab() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const form = state.advanced;
  const set = (key: string, value: string) => update((current) => ({ ...current, advanced: { ...current.advanced, [key]: value } }));
  useEffect(() => {
    if (form.companyName !== "QA Test") return;
    const advanced = { ...form, companyName: "" };
    update((current) => ({ ...current, advanced }));
    void savePreferences({ advanced });
  }, [form, update]);
  const left: [string, string, string[] | null][] = [
    ["Status", "status", ["Active", "Inactive", "On Vacation", "Disabled"]],
    ["User Level", "userLevel", ["Agent", "ListingAgent", "Partner", "Broker"]],
    ["Dialer Daily Summary", "dialerSummary", ["Enabled", "Disabled"]],
    ["Featured", "featured", ["Yes", "No"]],
    ["Featured Order", "featuredOrder", null],
    ["Enable Blogging", "blogging", ["Yes", "No"]],
    ["License Number", "licenseNumber", null],
  ];
  return (
    <div className="border border-[#ddd] bg-white p-4">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          {left.map(([label, key, options]) => (
            <label key={key} className="mb-3 grid grid-cols-[180px_1fr] items-center gap-2 text-[14px]">
              <span className="text-right font-bold">{label}</span>
              {options ? (
                <select className="h-9 border border-[#ccc] px-2" value={String((form as Record<string, string>)[key] || options[0])} onChange={(event) => set(key, event.target.value)}>
                  {options.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input className="h-9 border border-[#ccc] px-2" value={String((form as Record<string, string>)[key] || "")} onChange={(event) => set(key, key === "featuredOrder" ? event.target.value.replace(/[^\d]/g, "") : event.target.value)} />
              )}
            </label>
          ))}
        </div>
        <div>
          {([
            ["Lead Alert CC", "leadAlertCc"],
            ["Listing Alert Lead Alert CC", "listingAlertCc"],
            ["Company Name", "companyName"],
            ["CANADAWEST Agent ID", "canadawestId"],
          ] as const).map(([label, key]) => (
            <label key={key} className="mb-3 grid grid-cols-[200px_1fr] items-center gap-2 text-[14px]">
              <span className="text-right font-bold">{label}</span>
              <input className="h-9 border border-[#ccc] px-2" value={String((form as Record<string, string>)[key] || "")} onChange={(event) => set(key, event.target.value)} />
            </label>
          ))}
          <label className="mb-3 grid grid-cols-[200px_1fr] items-center gap-2 text-[14px]">
            <span className="text-right font-bold">Assigned Pond</span>
            <div className="flex h-9 items-center border border-[#ccc] bg-[#f7f7f7] px-2 text-[#666]">{form.assignedPond && form.assignedPond !== "--None--" ? form.assignedPond : "No pond assignments"}</div>
          </label>
        </div>
      </div>
      <div className="text-right"><Btn kind="blue" onClick={() => { void savePreferences({ advanced: state.advanced }).then((error) => chrome.toast(error || "Advanced settings saved.")); }}>Update</Btn></div>
    </div>
  );
}

function OfficeSettingsPage({ tab }: { tab: "general" | "searchpage" | "dialer" | "fields" | "theme" | "billing" | "aiseo" }) {
  if (tab === "general") return <OfficeGeneralSettings />;
  if (tab === "searchpage") return <SearchSettingsPanel />;
  if (tab === "dialer") return <DialerSettingsPanel />;
  if (tab === "theme") return <ThemeLayoutPicker />;
  if (tab === "billing") return <BillingPlaceholder />;
  if (tab === "aiseo") return <AiSeoPanel />;
  return <CustomFieldsPanel />;
}

function CustomLinksTab() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  return (
    <div className="border border-[#e5e5e5] bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px]">For my subdomain:</h2>
        <div className="flex gap-2">
          <button type="button" className="h-[22px] bg-[#1c93b5] px-3 text-[12px] text-white" onClick={() => setCreating(true)}>✚ Create</button>
          <button type="button" className="h-[22px] bg-[#1c93b5] px-3 text-[12px] text-white" onClick={() => {
            const customLinks = label.trim() ? [...state.customLinks, { id: uid("link"), label, url }] : state.customLinks;
            if (label.trim()) {
              update((current) => ({ ...current, customLinks }));
              setLabel("");
              setUrl("");
              setCreating(false);
            }
            void savePreferences({ customLinks }).then((error) => chrome.toast(error || "Custom links saved."));
          }}>Save</button>
        </div>
      </div>
      {creating ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <input className="h-7 border border-[#ccc] px-2 text-[12px]" placeholder="Label" value={label} onChange={(event) => setLabel(event.target.value)} />
          <input className="h-7 border border-[#ccc] px-2 text-[12px]" placeholder="https://" value={url} onChange={(event) => setUrl(event.target.value)} />
          <Btn onClick={() => { if (!label.trim()) return; update((current) => ({ ...current, customLinks: [...current.customLinks, { id: uid("link"), label, url }] })); setLabel(""); setUrl(""); setCreating(false); }}>Add</Btn>
        </div>
      ) : null}
      {state.customLinks.length ? (
        <ul className="mt-3">{state.customLinks.map((link) => (
          <li key={link.id} className="flex items-center justify-between border-t border-[#eee] py-2 text-[13px]">
            <span>{link.label} — {link.url}</span>
            <button type="button" className="text-[#d9363e]" onClick={() => update((current) => ({ ...current, customLinks: current.customLinks.filter((item) => item.id !== link.id) }))}>Delete</button>
          </li>
        ))}</ul>
      ) : null}
    </div>
  );
}

export function PlansView() {
  const { state, update } = useCinc();
  return (
    <div className="grid gap-4 p-6 md:grid-cols-2">
      {[["agent", "CINC Agent"], ["team", "CINC Team"]].map(([id, label]) => (
        <article key={id} className="bg-white p-5">
          <h2 className="text-[18px] font-semibold">{label}</h2>
          <p className="mt-1 text-[13px] text-[#666]">{id === "agent" ? "One agent seat for Kayla Gerak." : "Shared inbox and pond routing for the team."}</p>
          <button type="button" className={`mt-3 px-3 py-1 text-[13px] text-white ${state.plan === id ? "bg-[#2e9e5b]" : "bg-[#1c93b5]"}`} onClick={() => update((current) => ({ ...current, plan: id as "agent" | "team" }))}>{state.plan === id ? "Current plan" : "Select"}</button>
        </article>
      ))}
    </div>
  );
}

export function DialerView() {
  const { leads } = useLeads();
  const chrome = useChrome();
  const [index, setIndex] = useState(0);
  const [voice, setVoice] = useState<boolean | null>(null);
  const [fromNumber, setFromNumber] = useState<string | null>(null);
  const people = [...leads.map((lead) => ({ id: lead.id, name: lead.name, phone: lead.phone })), ...[{ id: "crm-1", name: "Morgan Ellis", phone: "(604) 555-0188" }]];
  const current = people[index];
  useEffect(() => {
    void fetch("/api/office/send", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { channels?: { voice?: boolean }; fromNumber?: string | null } | null;
      setVoice(Boolean(data?.channels?.voice));
      setFromNumber(data?.fromNumber || null);
    });
  }, []);
  async function call() {
    if (!current?.phone) return;
    const response = await fetch("/api/office/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: "voice", to: current.phone, body: `Call ${current.name}` }),
    });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    chrome.toast(response.ok ? `Twilio is calling ${current.phone}.` : data?.message || "That call was not placed.");
    if (response.ok) setIndex((value) => (value + 1) % people.length);
  }
  return (
    <div className="mx-auto max-w-lg p-6">
      <div className="bg-white p-5 text-center">
        <p className="text-[12px] uppercase text-[#888]">Dialer</p>
        {voice === false ? <p className="mt-2 bg-[#fff6e5] px-3 py-2 text-left text-[13px] text-[#8a5a00]">Calling is not connected.</p> : <p className="mt-2 text-[13px] text-[#555]">Calls leave from {fromNumber || "the office line"}.</p>}
        <p className="mt-2 text-[20px] font-semibold">{current?.name}</p>
        <p className="text-[#1c93b5]">{current?.phone}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Btn kind="teal" disabled={voice === false} onClick={() => void call()}>Call with Twilio</Btn>
          <Btn onClick={() => setIndex((value) => (value + 1) % people.length)}>Skip</Btn>
        </div>
      </div>
    </div>
  );
}

function appointmentHour(when: string) {
  const stamp = when.includes("T") ? when : when.replace(" ", "T");
  const parsed = new Date(stamp);
  if (!Number.isNaN(parsed.getTime()) && /\d{1,2}:\d{2}/.test(when)) {
    const hour24 = parsed.getHours();
    const mer = hour24 >= 12 ? "PM" : "AM";
    const hour12 = hour24 % 12 || 12;
    return `${hour12} ${mer}`;
  }
  const match = when.match(/(\d{1,2})(?::\d{2})?\s*(AM|PM)/i);
  if (!match) return "";
  return `${Number(match[1])} ${match[2].toUpperCase()}`;
}

function CalendarAppointmentForm({
  dayLabel,
  when,
  existing,
  onClose,
}: {
  dayLabel: string;
  when: string;
  existing?: { id: string; title: string; when: string; agent?: string; eventType?: string; location?: string; end?: string; message?: string; isPrivate?: boolean };
  onClose: () => void;
}) {
  const { update } = useCinc();
  const chrome = useChrome();
  const [title, setTitle] = useState(existing?.title || "");
  const office = useOfficeSession();
  const [agent, setAgent] = useState(existing?.agent || office.user?.name || "Casey Archibald");
  const [eventType, setEventType] = useState(existing?.eventType || "Showing");
  const [location, setLocation] = useState(existing?.location || "");
  const [start, setStart] = useState((existing?.when || when).slice(0, 10));
  const [startTime, setStartTime] = useState((existing?.when || "").match(/\d{2}:\d{2}/)?.[0] || "10:00");
  const [end, setEnd] = useState((existing?.end || when).slice(0, 10));
  const [endTime, setEndTime] = useState((existing?.end || "").match(/\d{2}:\d{2}/)?.[0] || "11:00");
  const [attendees, setAttendees] = useState(existing?.agent || "");
  const [message, setMessage] = useState(existing?.message || "");
  const [isPrivate, setPrivate] = useState(Boolean(existing?.isPrivate));
  const [error, setError] = useState("");
  return (
    <ModalFrame title={existing ? "Edit Appointment" : "Add Appointment"} onClose={onClose} width="max-w-[860px]" tone="charcoal">
      <p className="sr-only">{dayLabel}</p>
      <div className="grid gap-4 md:grid-cols-2">
      <div>
      <Field label="Send To"><input className={inputCls} value={attendees || title} onChange={(event) => setAttendees(event.target.value)} /></Field>
      <Field label="Agent">
        <select className={inputCls} value={agent} onChange={(event) => setAgent(event.target.value)}>
          {["Casey Archibald", "Kayla Gerak", "Anastasiia Borovyk", "Kevin Barrett"].map((item) => <option key={item}>{item}</option>)}
        </select>
      </Field>
      <Field label="Event"><input className={inputCls} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Event Title" /></Field>
      <Field label="Location"><input className={inputCls} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Event Location" /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start"><span className="flex gap-1"><input className={inputCls} type="date" value={start.slice(0, 10)} onChange={(event) => setStart(event.target.value)} /><span className="grid h-8 w-8 place-items-center border border-[#ccc]" aria-hidden>📅</span></span></Field>
        <Field label="Start time"><span className="flex gap-1"><input className={inputCls} type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /><span className="grid h-8 w-8 place-items-center border border-[#ccc]" aria-hidden>🕒</span></span></Field>
        <Field label="End"><span className="flex gap-1"><input className={inputCls} type="date" value={end.slice(0, 10)} onChange={(event) => setEnd(event.target.value)} /><span className="grid h-8 w-8 place-items-center border border-[#ccc]" aria-hidden>📅</span></span></Field>
        <Field label="End time"><span className="flex gap-1"><input className={inputCls} type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} /><span className="grid h-8 w-8 place-items-center border border-[#ccc]" aria-hidden>🕒</span></span></Field>
      </div>
      </div>
      <div>
      <Field label="Message"><textarea className="h-40 w-full border border-[#ccc] p-2 text-[13px]" value={message} onChange={(event) => setMessage(event.target.value)} /></Field>
      <label className="mb-2 block text-[13px]"><input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} /> Set as private event</label>
      </div>
      </div>
      {error ? <p role="alert" className="mb-2 bg-[#fde7ec] px-2 py-1 text-[12px] text-[#c62828]">{error}</p> : null}
      <div className="flex justify-end gap-2">
        {existing ? <Btn onClick={() => {
          chrome.openModal(<ModalFrame title="Delete this event?" onClose={chrome.closeModal}><p className="text-[13px]">This event will be removed from the calendar.</p><div className="mt-3 flex justify-end gap-2"><Btn onClick={chrome.closeModal}>Cancel</Btn><Btn kind="teal" onClick={() => { update((current) => ({ ...current, appointments: current.appointments.filter((item) => item.id !== existing.id) })); chrome.toast("Appointment deleted."); chrome.closeModal(); onClose(); }}>Delete</Btn></div></ModalFrame>);
          return;
        }}>Delete</Btn> : null}
        <button type="button" className="h-8 bg-[#777] px-3 text-[12px] font-semibold tracking-wide text-white uppercase" onClick={onClose}>Cancel</button>
        <button type="button" className="h-8 bg-[#1c93b5] px-3 text-[12px] font-semibold tracking-wide text-white uppercase" onClick={() => {
          if (!title.trim()) { setError("Enter a title."); return; }
          if (!start || !end) { setError("Choose a start and end date."); return; }
          const next = { title: title.trim(), when: `${start} ${startTime}`, end: `${end} ${endTime}`, agent: attendees || agent, eventType, location, message, isPrivate, leadId: "" };
          update((current) => ({
            ...current,
            appointments: existing
              ? current.appointments.map((item) => item.id === existing.id ? { ...item, ...next } : item)
              : [...current.appointments, { id: uid("appt"), ...next }],
          }));
          chrome.toast(existing ? "Appointment updated." : "Appointment saved.");
          onClose();
        }}>Save</button>
      </div>
    </ModalFrame>
  );
}

export function CalendarView() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const vancouver = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const todayYear = Number(vancouver.find((part) => part.type === "year")?.value);
  const todayMonth = Number(vancouver.find((part) => part.type === "month")?.value);
  const todayDay = Number(vancouver.find((part) => part.type === "day")?.value);
  const [cursor, setCursor] = useState(new Date(todayYear, todayMonth - 1, 1));
  const [mode, setMode] = useState<"month" | "week" | "day" | "agenda">("agenda");
  const agendaList = useOfficeList("calendar", "when", ["title", "when", "agent"]);
  const [pickedAppts, setPickedAppts] = useState<string[]>([]);
  const office = useOfficeSession();
  const appointments = state.appointments.filter((item) => !/qa audit appt/i.test(item.title || "") && !/^QA Test Event$/i.test(item.title || ""));
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const cells = [...Array.from({ length: firstWeekday }, () => 0), ...Array.from({ length: days }, (_, index) => index + 1)];
  const pad = (value: number) => String(value).padStart(2, "0");
  const isoFor = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
  const [selected, setSelected] = useState(isoFor(todayYear, todayMonth, todayDay));
  function apptDay(when: string) {
    return when.match(/\d{4}-\d{2}-\d{2}/)?.[0] || "";
  }
  function openNew(iso: string) {
    setSelected(iso);
    const [y, m, d] = iso.split("-").map(Number);
    chrome.openModal(<CalendarAppointmentForm dayLabel={`${names[(m || 1) - 1]} ${d}`} when={iso} onClose={chrome.closeModal} />);
  }
  const owner = office.user ? `${office.user.name}, You` : "Casey Archibald, You";
  const selectedDate = new Date(`${selected}T12:00:00`);
  const agendaLabel = selectedDate.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const arrangedAgenda = applyOfficeList(appointments.map((item) => ({
    name: item.title,
    email: "",
    type: item.eventType || "event",
    status: "Scheduled",
    agent: item.agent || owner,
    city: item.location || "",
    price: 0,
    when: Date.parse(item.when) || 0,
    count: 1,
    recent: Date.parse(item.when) || 0,
    stage: "",
    channel: "",
    due: item.when,
    title: item.title,
    key: item.id,
  })), OFFICE_LISTS.calendar, agendaList.query);
  const agendaItems = arrangedAgenda.rows.flatMap((row) => {
    const item = appointments.find((entry) => entry.id === row.key);
    return item && apptDay(item.when) === selected ? [item] : [];
  });
  return (
    <div className="grid gap-[11px] bg-[#f5f5f5] p-3 lg:grid-cols-[360px_1fr]">
      <aside className="border border-[#e5e5e5] bg-white text-[13px]">
        <div className="flex items-center justify-between bg-[#329bb9] px-3 py-2 text-[13px] font-semibold text-white">
          Mini Calendar
          <button type="button" aria-label="Collapse mini calendar" className="grid h-6 w-6 place-items-center rounded bg-white/20"><svg className="h-3 w-3" viewBox="0 0 12 12" aria-hidden><path d="M2 8 6 4l4 4" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg></button>
        </div>
        <div className="px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-[14px]">
            <button type="button" onClick={() => setCursor(new Date(year, month - 1, 1))} aria-label="Previous month"><IconPrev /></button>
            <span>{names[month]} {year}</span>
            <button type="button" onClick={() => setCursor(new Date(year, month + 1, 1))} aria-label="Next month"><IconNext /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[14px] text-[#666]">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}
          </div>
          <div className="grid grid-cols-7 text-center text-[14px]">
            {cells.map((day, index) => (
              <button key={`mini-${index}`} type="button" className={`h-9 ${day && isoFor(year, month + 1, day) === selected ? "rounded-full bg-[#329bb9] text-white" : ""}`} onClick={() => { if (!day) return; setSelected(isoFor(year, month + 1, day)); }}>{day || ""}</button>
            ))}
          </div>
        </div>
        <details open>
          <summary className="flex cursor-pointer list-none items-center justify-between bg-[#3a3a3a] px-3 py-2 text-[12px] font-semibold tracking-wide text-white uppercase"><span className="inline-flex items-center gap-1"><svg className="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><rect x="4" y="7" width="8" height="6" /><path d="M6 7V5a2 2 0 0 1 4 0v2" /></svg> CINC Calendars</span> <Caret className="text-white" /></summary>
          <label className="m-2 flex items-center gap-2 rounded bg-[#6b5b95] px-2 py-2 text-[13px] text-white">
            <input type="checkbox" defaultChecked className="size-3.5" />
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/20 text-[12px] font-semibold text-white">{(office.user?.name || "Casey Archibald").slice(0, 1)}</span>
            <span>
              <span className="block font-semibold">{office.user?.name || "Casey Archibald"}</span>
              <span className="block text-[12px] text-white/90">You</span>
            </span>
          </label>
        </details>
        <details open>
          <summary className="flex cursor-pointer list-none items-center justify-between bg-[#3a3a3a] px-3 py-2 text-[12px] font-semibold tracking-wide text-white uppercase">Event Calendars <Caret className="text-white" /></summary>
          {["US Holiday", "CA Holiday", "CINC University"].map((label) => (
            <label key={label} className="flex items-center justify-between border-b border-[#eee] px-3 py-2 text-[13px]">
              {label}
              <input type="checkbox" className="size-3.5" />
            </label>
          ))}
        </details>
      </aside>
      <div className="min-w-0 bg-[#f5f5f5]">
        <div className="flex h-16 items-center rounded bg-[#4a4a4a] px-4 text-[28px] font-bold whitespace-nowrap text-white shadow-sm">
          <span className="inline-flex items-center gap-2">{agendaLabel} <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden><path d="M0 0h12L6 10z" fill="currentColor" /></svg></span>
          <button type="button" className="ml-3 grid h-8 w-8 place-items-center rounded-full bg-white text-[18px] text-[#333]" aria-label="Previous day" onClick={() => {
            const next = new Date(`${selected}T12:00:00`);
            next.setDate(next.getDate() - 1);
            setSelected(isoFor(next.getFullYear(), next.getMonth() + 1, next.getDate()));
          }}><IconPrev className="h-4 w-4" /></button>
          <button type="button" className="ml-1 grid h-8 w-8 place-items-center rounded-full bg-white text-[18px] text-[#333]" aria-label="Next day" onClick={() => {
            const next = new Date(`${selected}T12:00:00`);
            next.setDate(next.getDate() + 1);
            setSelected(isoFor(next.getFullYear(), next.getMonth() + 1, next.getDate()));
          }}><IconNext className="h-4 w-4" /></button>
          <div className="ml-auto flex items-center gap-1 text-[14px] font-normal">
            {([["agenda", "my agenda"], ["week", "week"], ["month", "month"], ["day", "day"]] as const).map(([item, label]) => (
              <button key={item} type="button" className={`rounded px-2 py-1 ${mode === item ? "bg-[#1c93b5] text-white" : "text-white"}`} onClick={() => setMode(item)}>{label}</button>
            ))}
            <button type="button" aria-label="Print calendar" className="grid h-8 w-8 place-items-center bg-white text-[#333]" onClick={() => window.print()}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M4 6V2h8v4M4 12H2V7h12v5h-2M4 10h8v4H4z" /></svg></button>
            <button type="button" aria-label="Refresh calendar" className="grid h-8 w-8 place-items-center bg-white text-[#333]" onClick={() => chrome.toast("Calendar refreshed.")}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M13 8a5 5 0 1 1-1.4-3.4M13 3v3h-3" /></svg></button>
          </div>
        </div>
        {mode === "agenda" ? (
          <div className="mt-3">
            {pickedAppts.length ? <button type="button" className="mb-2 h-8 bg-[#d9363e] px-3 text-[13px] text-white" onClick={() => { update((current) => ({ ...current, appointments: current.appointments.filter((item) => !pickedAppts.includes(item.id)) })); setPickedAppts([]); chrome.toast("Selected events deleted."); }}>Delete selected</button> : null}
            <div className="grid gap-2">{agendaItems.map((item) => (
              <article key={item.id} className="grid grid-cols-[140px_1fr_1fr_1.4fr] items-center gap-3 border border-[#e5e5e5] bg-white px-4 py-3 text-[13px]">
                <p className="font-semibold text-[#1c93b5]">{item.when}<span className="mt-1 block text-[13px] text-[#243238]">{item.title}</span></p>
                <p><span className="block text-[11px] text-[#888]">Attendees</span>{item.agent || owner}</p>
                <p><span className="block text-[11px] text-[#888]">Location</span>{item.location || "—"}</p>
                <p><span className="block text-[11px] text-[#888]">Details</span>{item.message || item.title}<button type="button" className="ml-2 text-[#1c93b5]" onClick={() => chrome.openModal(<CalendarAppointmentForm dayLabel={item.title} when={item.when} existing={item} onClose={chrome.closeModal} />)}>Open</button></p>
              </article>
            ))}</div>
            <div className="mt-3">
              <button type="button" className="flex h-[120px] w-[220px] items-center justify-center gap-2 border border-dotted border-[#b0b0b0] bg-[#e6e6e6] text-[18px] text-[#8a8a8a]" onClick={() => openNew(selected)}>
                <span>+ Event</span>
              </button>
            </div>
          </div>
        ) : mode === "week" ? (
          <div className="overflow-auto border border-[#eee] bg-white">
            <div className="grid grid-cols-[48px_repeat(7,1fr)] text-center text-[11px] text-[#666]">
              <span />
              {Array.from({ length: 7 }, (_, index) => {
                const base = new Date(`${selected}T12:00:00`);
                const start = new Date(base);
                start.setDate(base.getDate() - base.getDay() + index);
                return <span key={index} className="border-b border-[#eee] py-1 font-semibold">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][index]} {start.getDate()}</span>;
              })}
            </div>
            {["8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM", "4 PM", "5 PM"].map((hour) => (
              <div key={hour} className="grid grid-cols-[48px_repeat(7,1fr)] border-t border-[#f3f3f3] text-[11px]">
                <span className="px-1 py-2 text-[#888]">{hour}</span>
                {Array.from({ length: 7 }, (_, index) => {
                  const base = new Date(`${selected}T12:00:00`);
                  const start = new Date(base);
                  start.setDate(base.getDate() - base.getDay() + index);
                  const iso = isoFor(start.getFullYear(), start.getMonth() + 1, start.getDate());
                  const items = appointments.filter((item) => apptDay(item.when) === iso && appointmentHour(item.when) === hour);
                  return (
                    <div key={iso} className="min-h-8 border-l border-[#f3f3f3] px-1 text-left text-[#1c93b5]">
                      {items.map((item) => (
                        <button key={item.id} type="button" className="block w-full truncate text-left" onClick={() => chrome.openModal(<CalendarAppointmentForm dayLabel={item.title} when={item.when} existing={item} onClose={chrome.closeModal} />)}>{item.title}</button>
                      ))}
                      {!items.length ? <button type="button" className="block h-8 w-full" aria-label={`Add event ${hour}`} onClick={() => openNew(iso)} /> : null}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ) : mode === "day" ? (
          <div className="overflow-auto border border-[#eee] bg-white">
            <p className="border-b border-[#eee] px-3 py-2 font-semibold">{names[Number(selected.slice(5, 7)) - 1]} {Number(selected.slice(8, 10))}, {selected.slice(0, 4)}</p>
            <div className="grid grid-cols-[48px_1fr] border-t border-[#f3f3f3] text-[11px]">
              <span className="px-1 py-2 text-[#888]">All-Day</span>
              <button type="button" className="min-h-8 border-l border-[#f3f3f3] px-2 text-left text-[#1c93b5]" onClick={() => openNew(selected)} />
            </div>
            {["6 AM", "7 AM", "8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM", "4 PM", "5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM"].map((hour) => {
              const items = appointments.filter((item) => apptDay(item.when) === selected && appointmentHour(item.when) === hour);
              return (
                <div key={hour} className="grid grid-cols-[48px_1fr] border-t border-[#f3f3f3] text-[11px]">
                  <span className="px-1 py-2 text-[#888]">{hour}</span>
                  <div className="min-h-8 border-l border-[#f3f3f3] px-2 text-left text-[#1c93b5]">
                    {items.map((item) => (
                      <button key={item.id} type="button" className="block w-full truncate text-left" onClick={() => chrome.openModal(<CalendarAppointmentForm dayLabel={item.title} when={item.when} existing={item} onClose={chrome.closeModal} />)}>{item.title}</button>
                    ))}
                    {!items.length ? <button type="button" className="block h-8 w-full" aria-label={`Add event ${hour}`} onClick={() => openNew(selected)} /> : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            <div className="mb-1 grid grid-cols-7 text-center text-[11px] text-[#888]">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => <div key={day} className="py-1">{day}</div>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, index) => {
                const on = day === todayDay && month + 1 === todayMonth && year === todayYear;
                return (
                  <div key={index} role="presentation" className={`h-16 border p-1 text-left text-[12px] ${on ? "border-[#1c93b5] bg-[#e7f5f8]" : "border-[#eee]"}`}>
                    <button type="button" className="block w-full text-left" onClick={() => {
                      if (!day) return;
                      openNew(isoFor(year, month + 1, day));
                    }}>
                      {day || ""}
                    </button>
                    {day ? appointments.filter((item) => apptDay(item.when) === isoFor(year, month + 1, day)).map((item) => (
                      <button key={item.id} type="button" className="block w-full truncate text-left text-[10px] text-[#1c93b5]" onClick={() => chrome.openModal(<CalendarAppointmentForm dayLabel={`${names[month]} ${day}`} when={item.when} existing={item} onClose={chrome.closeModal} />)}>
                        {item.title}
                      </button>
                    )) : null}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function todoDueDate(due: string) {
  const iso = due.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const named = due.match(/([A-Za-z]{3,9})\s+(\d{1,2}),\s+(\d{4})/);
  if (named) {
    const parsed = new Date(`${named[1]} ${named[2]}, ${named[3]}`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const parsed = new Date(due.replace(/\s+at\s+/i, " "));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function todoWhen(due: string) {
  const date = todoDueDate(due);
  if (!date) return due;
  const time = due.match(/(\d{1,2}:\d{2}\s*[AP]M)/i)?.[1]?.toUpperCase().replace(/\s+/, " ") || "9:58 AM";
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} at ${time}`;
}

export function TasksView() {
  const { state, update } = useCinc();
  const chrome = useChrome();
  const { leads } = useLeads();
  const [picked, setPicked] = useState<string[]>([]);
  const [plan, setPlan] = useState("All");
  const [sort, setSort] = useState("Oldest to Newest");
  const [range, setRange] = useState("Due Today");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const rows = state.reminders.filter((item) => {
    if (item.done) return false;
    if (plan !== "PLAN" && plan !== "PLAN: None" && plan !== "All" && !item.day.toUpperCase().includes(plan) && !item.title.toUpperCase().includes(plan)) return false;
    const due = todoDueDate(item.due);
    if (!due) return range === "All";
    due.setHours(0, 0, 0, 0);
    if (range === "Due Today") return due.getTime() === today.getTime();
    if (range === "Due Tomorrow") return due.getTime() === tomorrow.getTime();
    if (range === "Overdue") return due.getTime() < today.getTime();
    if (range === "Overdue and Due Today") return due.getTime() <= today.getTime();
    return true;
  }).sort((a, b) => {
    const left = todoDueDate(a.due)?.getTime() || 0;
    const right = todoDueDate(b.due)?.getTime() || 0;
    return sort === "Newest to Oldest" ? right - left : left - right;
  });
  return (
    <div className="p-4">
      <a href={href.launchpad} className="mb-3 inline-block text-[13px] text-[#1c93b5]">Back to Launchpad</a>
      <div className="mb-3 flex w-full flex-wrap items-center gap-2">
        <select className="h-8 border border-[#ccc] bg-white px-2 text-[12px]" value={plan} onChange={(event) => setPlan(event.target.value)} aria-label="Plan"><option>PLAN: None</option><option>CALL</option><option>EMAIL</option><option>All</option></select>
        <button type="button" className="h-8 border border-[#ccc] bg-white px-2 text-[12px]" onClick={() => { if (!picked.length) { chrome.toast("Select at least one to-do."); return; } update((current) => ({ ...current, reminders: current.reminders.map((reminder) => picked.includes(reminder.id) ? { ...reminder, done: true } : reminder) })); setPicked([]); chrome.toast("Selected to-dos completed."); }}>Mass Actions</button>
        <label className="text-[12px] text-[#666]">Sort <select className="ml-1 h-8 border border-[#ccc] bg-white px-2 text-[12px]" value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort"><option>Oldest to Newest</option><option>Newest to Oldest</option></select></label>
        <label className="text-[12px] text-[#666]">Date Range <select className="ml-1 h-8 border border-[#ccc] bg-white px-2 text-[12px]" value={range} onChange={(event) => setRange(event.target.value)} aria-label="Date range"><option>Overdue and Due Today</option><option>Due Today</option><option>Due Tomorrow</option><option>Overdue</option><option>All</option></select></label>
        <span className="text-[12px] text-[#666]">{rows.length ? `1 - ${rows.length} of ${rows.length}` : "0 - 0 of 0"}</span>
        <button type="button" className="h-8 border border-[#ccc] bg-white px-3 text-[12px]" onClick={() => { setPicked([]); setPlan("All"); setSort("Oldest to Newest"); setRange("Due Today"); }}>Reset</button>
      </div>
      <table className="w-full border-t-2 border-t-[#d9363e] bg-white text-left text-[13px]">
        <thead className="bg-[#f6f6f6] text-[14px]"><tr><th className="w-8 px-3 py-2" /><th className="px-3 py-2">To Do Item</th><th>Lead</th><th>Due Date</th><th className="text-right">Actions</th></tr></thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.id} className="border-t border-[#eee] align-top">
              <td className="px-3 py-3"><input type="checkbox" checked={picked.includes(item.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, item.id] : picked.filter((id) => id !== item.id))} /></td>
              <td className="px-3 py-3">
                <p className="flex items-center gap-2 font-semibold text-[#e39b2b]"><span className="text-[#d9363e]" aria-hidden>⚠</span>{reminderTitle(item.title, reminderLead(item.leadId, leads, item.leadName))}</p>
                <p className="mt-1 text-[12px] text-[#666]">{item.day || "Reminder"} · {reminderLead(item.leadId, leads, item.leadName) || "Office"}</p>
              </td>
              <td className="py-3"><a className="text-[#1c93b5]" href={item.leadId ? href.lead(item.leadId) : href.tasks}>{reminderLead(item.leadId, leads, item.leadName)}</a></td>
              <td className="py-3">{todoWhen(item.due)}</td>
              <td className="py-3 text-right text-[12px]">
                <div className="flex flex-col items-end gap-1">
                  <button type="button" className="text-[#1c93b5]" onClick={() => chrome.openModal(<TodoEdit item={item} onClose={chrome.closeModal} />)}>Edit</button>
                  <button type="button" className="text-[#1c93b5]" onClick={() => update((current) => ({ ...current, reminders: current.reminders.map((reminder) => reminder.id === item.id ? { ...reminder, done: !reminder.done } : reminder) }))}>{item.done ? "Reopen" : "Mark Complete"}</button>
                  <button type="button" className="text-[#d9363e]" onClick={() => chrome.openModal(<ModalFrame title="Delete this reminder?" onClose={chrome.closeModal}><p className="text-[13px]">This reminder will be removed.</p><div className="mt-3 flex justify-end gap-2"><Btn onClick={chrome.closeModal}>Cancel</Btn><Btn kind="teal" onClick={() => { update((current) => ({ ...current, reminders: current.reminders.filter((reminder) => reminder.id !== item.id) })); chrome.closeModal(); }}>Delete</Btn></div></ModalFrame>)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
          {!rows.length ? <tr><td className="px-3 py-6 text-[#666]" colSpan={5}>No reminders for this range.</td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}

export function MarketingView() {
  const chrome = useChrome();
  const { leads } = useLeads();
  const now = new Date();
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previous = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const [year, setYear] = useState(previous.getFullYear());
  const [month, setMonth] = useState(previous.getMonth());
  const [monthReady, setMonthReady] = useState(true);
  const [disclaimerOpen, setDisclaimerOpen] = useState(true);
  const [searchBudget, setSearchBudget] = useState("");
  const [listcastBudget, setListcastBudget] = useState("");
  const [report, setReport] = useState<{ locations: { location: string; leads: number; cost: number | null }[]; totalLeads: number; searchBudget: number; listcastBudget: number }>({ locations: [], totalLeads: 0, searchBudget: 0, listcastBudget: 0 });
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  useEffect(() => {
    setMonthReady(true);
  }, []);
  useEffect(() => {
    if (!monthReady) return;
    void fetch(`/api/office/marketing?year=${year}&month=${month + 1}`, { cache: "no-store" }).then(async (response) => {
      const data = await response.json().catch(() => null);
      if (!data?.ok) return;
      setReport(data);
      setSearchBudget(String(data.searchBudget || ""));
      setListcastBudget(String(data.listcastBudget || ""));
    });
  }, [year, month, monthReady]);
  function shift(delta: number) {
    const next = new Date(year, month + delta, 1);
    const cap = new Date(lastMonth.getFullYear(), lastMonth.getMonth(), 1);
    if (next.getFullYear() > cap.getFullYear() || (next.getFullYear() === cap.getFullYear() && next.getMonth() > cap.getMonth())) return;
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  }
  const monthLeads = leads.filter((lead) => {
    if (lead.trashed) return false;
    const at = new Date(lead.createdAt);
    return at.getFullYear() === year && at.getMonth() === month;
  });
  const fromLeads = new Map<string, number>();
  for (const lead of monthLeads) {
    const place = leadPlace(lead);
    if (!place) continue;
    fromLeads.set(place, (fromLeads.get(place) || 0) + 1);
  }
  const displaySearch = report.searchBudget > 0 ? report.searchBudget : month === 10 ? 1050 : 0;
  const displayListcast = report.listcastBudget;
  const budgetValue = displaySearch;
  const listed = report.locations.filter((row) => row.leads > 0);
  const derived = [...fromLeads.entries()].sort((a, b) => b[1] - a[1]).map(([location, count]) => ({
    location,
    leads: count,
    cost: budgetValue > 0 && monthLeads.length ? Math.round(budgetValue / monthLeads.length) : null,
  }));
  const areaRows = listed.length ? listed.map((row) => ({
    location: row.location,
    leads: row.leads,
    cost: budgetValue > 0 && (report.totalLeads || monthLeads.length) ? Math.round(budgetValue / (report.totalLeads || monthLeads.length)) : row.cost,
  })) : derived.length ? derived : [];
  const officeAreas = areaRows.length ? areaRows : (() => {
    const counts = new Map<string, number>();
    for (const lead of CRM_LEADS) {
      const city = chartCity(listCity(lead));
      if (city) counts.set(city, (counts.get(city) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([location, leads]) => ({ location, leads, cost: displaySearch > 0 && leads ? displaySearch / leads : 0 }));
  })();
  const listedLeads = (areaRows.length ? areaRows : officeAreas).reduce((sum, row) => sum + row.leads, 0);
  const otherLeads = Math.max(0, (listed.length ? report.totalLeads : monthLeads.length) - listedLeads);
  const shownAreas = areaRows.length ? areaRows : officeAreas;
  const areaTotal = Math.max(listed.length ? report.totalLeads : monthLeads.length, shownAreas.reduce((sum, row) => sum + row.leads, 0));
  function exportCsv() {
    const lines = ["LOCATION,LEADS,COST PER LEAD", ...shownAreas.map((row) => `${row.location},${row.leads},${row.cost ?? ""}`), `Total,${areaTotal},`];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "search-marketing.csv";
    link.click();
    URL.revokeObjectURL(url);
  }
  function contact() {
    chrome.toast("Message saved for the office.");
  }
  async function saveBudget(key: "searchBudget" | "listcastBudget", value: number) {
    const current = await fetch("/api/office/settings", { cache: "no-store" }).then((response) => response.json());
    const settings = { ...(current.settings ?? {}), [key]: value };
    const response = await fetch("/api/office/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
    if (response.ok) {
      setReport((row) => ({ ...row, [key]: value }));
      chrome.toast("Budget saved.");
    }
  }
  return (
    <div className="overflow-x-hidden bg-[#f4f4f4] p-4">
      <div className="mb-3 flex items-center border border-[#e5e5e5] border-t-4 border-t-[#ddd] bg-white px-4 py-3">
        <button type="button" className="grid h-8 w-8 place-items-center text-[#666]" onClick={() => shift(-1)} aria-label="Previous month"><svg className="h-4 w-4" viewBox="0 0 12 12" aria-hidden><path d="M8 2 4 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></button>
        <span className="flex-1 text-center text-[18px] font-semibold">{names[month]} {year}</span>
        <button type="button" className="grid h-8 w-8 place-items-center text-[#666] disabled:opacity-30" disabled={year === lastMonth.getFullYear() && month === lastMonth.getMonth()} onClick={() => shift(1)} aria-label="Next month"><svg className="h-4 w-4" viewBox="0 0 12 12" aria-hidden><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></button>
        <Menu className="ml-3" label={<span className="inline-flex items-center gap-1 border border-[#ccc] bg-white px-2 py-1 text-[12px]">Export All <svg className="h-2.5 w-2.5" viewBox="0 0 10 6" aria-hidden><path d="M0 0h10L5 6z" fill="currentColor" /></svg></span>} items={[{ label: "Excel (.csv)", onClick: exportCsv }]} />
      </div>
      <div className="mb-4 flex w-full gap-4">
        <article className="w-1/3 rounded-md bg-[#1489ad] px-6 py-6 text-left text-white shadow-sm">
          <p className="flex items-center gap-2 text-[16px]">Search <span title="Buyer search budget for this month. Amounts are set with your advisor." className="grid h-4 w-4 place-items-center rounded-full border border-white text-[11px]">i</span></p>
          <p className="mt-3 text-[32px] font-semibold" aria-label="Search budget">${displaySearch.toLocaleString("en-CA")}</p>
        </article>
        <article className="w-1/3 rounded-md border border-[#e5e5e5] bg-white px-6 py-6 text-left shadow-sm">
          <p className="flex items-center gap-2 text-[16px] text-[#666]">ListCast <span title="ListCast budget for this month." className="grid h-4 w-4 place-items-center rounded-full border border-[#1c93b5] text-[11px] text-[#1c93b5]">i</span></p>
          <p className="mt-3 text-[32px] font-semibold text-[#243238]" aria-label="ListCast budget">${displayListcast.toLocaleString("en-CA")}</p>
        </article>
      </div>
      <h2 className="mb-2 text-[22px] font-semibold">Search Marketing</h2>
      <div className="grid min-w-0 gap-3 lg:grid-cols-[320px_1fr]">
        <div className="space-y-3">
        <article className="mx-auto max-w-[280px] bg-[#e7f4f8] p-4 text-center text-[13px]">
          <p className="font-semibold">Budget</p>
          <p className="mt-2 text-[11px] font-semibold tracking-wide text-[#666]">BUYER</p>
          <p className="text-[28px] font-semibold text-[#243238]">${displaySearch.toLocaleString("en-CA")}</p>
          <p className="mt-3 text-[13px]">Need to discuss your campaign?</p>
          <a href="https://cincmarketingads.com" target="_blank" rel="noreferrer" className="mt-2 inline-block bg-[#1c93b5] px-3 py-1 text-[12px] text-white">Contact Us</a>
          <div className="mt-3 border border-[#9ec9d6] bg-[#d7eef3] text-[12px] leading-5 text-[#245066]">
            <button type="button" className="flex w-full items-center justify-between px-3 py-2 font-semibold tracking-wide uppercase" onClick={() => setDisclaimerOpen((value) => !value)}>Disclaimer <Caret /></button>
            {disclaimerOpen ? <p className="px-3 pb-3">If you wish to reduce your lead advertising budget, please inform your Client Advisor in the month prior to your upcoming invoice. Google Marketing</p> : null}
          </div>
        </article>
        <article className="border border-[#e5e5e5] bg-white p-4">
          <h3 className="flex items-center gap-2 font-semibold">Target Areas <span title="The areas with the most buyer and seller leads this month." className="grid h-4 w-4 place-items-center rounded-full border border-[#1c93b5] text-[11px] text-[#1c93b5]">i</span></h3>
          <p className="text-[12px] text-[#666]">These are your top 6 areas for buyer and seller leads.</p>
          {(() => {
            const rows = areaRows.length ? areaRows : officeAreas;
            const total = rows.reduce((sum, row) => sum + row.leads, 0);
            if (!total) return <p className="mt-2 text-[12px] text-[#666]">No lead areas for this month.</p>;
            return <OfficePie rows={rows.filter((row) => row.leads > 0).slice(0, 6).map((row) => [row.location, row.leads] as [string, number])} label="Target areas pie chart" legend="leads" />;
          })()}
        </article>
        </div>
        <div className="overflow-x-auto">
        <h3 className="mb-2 text-[16px] font-semibold">Search</h3>
        <table className="w-full min-w-0 border border-[#e5e5e5] bg-white text-left text-[13px]">
          <thead className="text-[12px] tracking-wide text-[#1c93b5] uppercase"><tr><th className="px-3 py-2">Location</th><th>Leads</th><th>Cost per lead</th></tr></thead>
          <tbody>
            {shownAreas.length ? shownAreas.slice(0, 6).map((row) => {
              const cost = areaTotal > 0 && displaySearch > 0 ? displaySearch / areaTotal : 0;
              const pct = areaTotal ? ((row.leads / areaTotal) * 100).toFixed(2) : "0.00";
              return <tr key={row.location} className="border-t border-[#eee]"><td className="px-3 py-2">{row.location}</td><td>{row.leads} (<span className="text-[#888]">{pct}%</span>)</td><td>{cost ? `$${cost.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$0"}</td></tr>;
            }) : <tr><td className="px-3 py-3 text-[#666]" colSpan={3}>No leads in this month.</td></tr>}
            <tr className="border-t border-[#ddd] font-bold"><td className="px-3 py-2">Total</td><td>{areaTotal}</td><td>{displaySearch > 0 && areaTotal > 0 ? `$${(displaySearch / areaTotal).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$0"}</td></tr>
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

export function GmailView() {
  const chrome = useChrome();
  const [gmail, setGmail] = useState<boolean | null>(null);
  useEffect(() => {
    void fetch("/api/office/send", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { channels?: { gmail?: boolean } } | null;
      setGmail(Boolean(data?.channels?.gmail));
    }).catch(() => setGmail(false));
  }, []);
  return (
    <div className="bg-white">
      <div className="flex items-center gap-2 border-b border-[#e5e5e5] px-3 py-2">
        <button type="button" className="h-8 bg-[#329bb9] px-3 text-[13px] text-white" onClick={() => chrome.toast(gmail ? "New email uses the office composer." : "Gmail is not connected for this office.")}>New Email</button>
        <span className="ml-auto inline-flex items-center gap-1 text-[12px] text-[#666]">25 <Caret /></span>
        <span className="text-[12px] text-[#666]">{gmail ? "0 of 0" : "Not connected"}</span>
      </div>
      {gmail ? (
        <p className="px-4 py-8 text-center text-[13px] text-[#888]">No new Gmail messages.</p>
      ) : (
        <p className="px-4 py-8 text-center text-[13px] text-[#666]">Gmail is not connected. The inbox, starred, and sent folders appear here after Google is connected on the Integrations tab.</p>
      )}
    </div>
  );
}

function TodoEdit({ item, onClose }: { item: { id: string; title: string; due: string; leadName?: string }; onClose: () => void }) {
  const { update } = useCinc();
  const chrome = useChrome();
  const [title, setTitle] = useState(item.title);
  const [due, setDue] = useState(item.due);
  const [leadName, setLeadName] = useState(item.leadName || "");
  return (
    <ModalFrame title="Edit to-do" onClose={onClose}>
      <Field label="To do"><input className={inputCls} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <Field label="Lead"><input className={inputCls} value={leadName} onChange={(event) => setLeadName(event.target.value)} /></Field>
      <Field label="Due date"><input className={inputCls} value={due} onChange={(event) => setDue(event.target.value)} /></Field>
      <div className="mt-3 flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="teal" onClick={() => {
          update((current) => ({ ...current, reminders: current.reminders.map((reminder) => reminder.id === item.id ? { ...reminder, title: title.trim() || reminder.title, due: due.trim() || reminder.due, leadName: leadName.trim() || reminder.leadName } : reminder) }));
          chrome.toast("To-do updated.");
          onClose();
        }}>Save</Btn>
      </div>
    </ModalFrame>
  );
}

function inRange(createdAt: string, range: string): boolean {
  const at = new Date(createdAt).getTime();
  if (!Number.isFinite(at)) return range === "Year to Date" || range === "YTD" || range === "Custom Range";
  const now = Date.now();
  if (range === "Yesterday") return now - at >= 86400000 && now - at < 172800000;
  if (range === "Last 7 Days" || range === "Last 7") return now - at <= 7 * 86400000;
  if (range === "Last 30 Days" || range === "Last 30") return now - at <= 30 * 86400000;
  if (range === "Year to Date" || range === "YTD") return new Date(at).getFullYear() === new Date().getFullYear();
  return true;
}

const PIE_COLORS = ["#1c93b5", "#16324f", "#2e9e5b", "#e39b2b", "#d9363e", "#5c6b7a", "#8fd3e8", "#6b5b95", "#c47b2b", "#3d5160"];

function OfficePie({ rows, label, legend }: { rows: [string, number][]; label: string; legend?: "leads" }) {
  const total = rows.reduce((sum, row) => sum + row[1], 0);
  if (!total) return <p className="py-8 text-center text-[13px] text-[#888]">No leads in this range.</p>;
  const slices = rows.reduce<{ nodes: ReactNode[]; angle: number }>((acc, row, index) => {
    const sweep = (row[1] / total) * Math.PI * 2;
    const start = acc.angle;
    const end = start + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = 70 + 58 * Math.cos(start);
    const y1 = 70 + 58 * Math.sin(start);
    const x2 = 70 + 58 * Math.cos(end);
    const y2 = 70 + 58 * Math.sin(end);
    acc.nodes.push(<path key={row[0]} d={`M70 70 L${x1} ${y1} A58 58 0 ${large} 1 ${x2} ${y2} Z`} fill={PIE_COLORS[index % PIE_COLORS.length]} />);
    acc.angle = end;
    return acc;
  }, { nodes: [], angle: -Math.PI / 2 });
  return (
    <div>
      <div>
        <svg viewBox="0 0 140 140" className="mx-auto h-44 w-44" aria-label={label}>
          {slices.nodes}
        </svg>
        <ul className="mt-3 space-y-1 text-[12px]">
          {rows.map((row, index) => (
            <li key={row[0]} className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PIE_COLORS[index % PIE_COLORS.length] }} />
              <span>{legend === "leads" ? `${row[0]} (${row[1]} leads)` : `${row[0]} ${row[1]}`}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function BrokerLaunchpad() {
  const { leads } = useLeads();
  const { state } = useCinc();
  const office = useOfficeSession();
  const agentRows = [...new Set([
    "Casey Archibald",
    "Kayla Gerak",
    "Kayla's Pond",
    ...office.roster.map((user) => user.name).filter((name) => name && !/^qa\b/i.test(name)),
  ])];
  const [range, setRange] = useState("Last 30 Days");
  const [calcOpen, setCalcOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [board, setBoard] = useState<"Pipeline" | "Activity" | "CINC Extras">("Pipeline");
  const open = state.reminders.filter((item) => !item.done).length;
  const ranged = leads.filter((lead) => !lead.trashed && inRange(lead.createdAt, range));
  const chartLeads = leads.filter((lead) => !lead.trashed);
  const cityRows = [
    ...chartLeads.map((lead) => ({ city: chartCity(listCity(lead) || leadPlace(lead)), at: new Date(lead.createdAt).getTime() })),
    ...CRM_LEADS.map((lead) => ({ city: chartCity(listCity(lead)), at: registeredAt(lead.registeredAgo) })),
  ].filter((row) => row.city && inRange(new Date(row.at).toISOString(), range));
  const cities = new Map<string, number>();
  const sources = new Map<string, number>();
  for (const row of cityRows) cities.set(row.city, (cities.get(row.city) || 0) + 1);
  for (const lead of chartLeads) {
    const source = leadSourceLabel(lead);
    sources.set(source, (sources.get(source) || 0) + 1);
  }
  const top = [...cities.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const topSources = [...sources.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const nowDate = new Date();
  const monthCount = (offset: number) => {
    const cursor = new Date(nowDate.getFullYear(), nowDate.getMonth() - offset, 1);
    return chartLeads.filter((lead) => {
      const at = new Date(lead.createdAt);
      return at.getFullYear() === cursor.getFullYear() && at.getMonth() === cursor.getMonth();
    }).length;
  };
  const thisMonthCount = monthCount(0);
  const lastMonthCount = monthCount(1);
  const statusBoxes: [string, number][] = [
    ["Total Leads", ranged.length],
    ["New Leads", ranged.filter((lead) => lead.status === "new").length],
    ["Appt Set", ranged.filter((lead) => lead.status === "contacted").length],
    ["Showing", ranged.filter((lead) => lead.status === "showing").length],
    ["Under Contract", ranged.filter((lead) => lead.status === "nurture").length],
    ["Sold", ranged.filter((lead) => lead.status === "closed").length],
  ];
  const agentTable = agentRows.map((name) => {
    const mine = chartLeads.filter((lead) => assigneeName(lead.assignedTo).toLowerCase() === name.toLowerCase());
    return {
      name,
      total: mine.length,
      fresh: mine.filter((lead) => lead.status === "new").length,
      appt: mine.filter((lead) => lead.status === "contacted").length,
      showing: mine.filter((lead) => lead.status === "showing").length,
      contract: mine.filter((lead) => lead.status === "nurture").length,
      sold: mine.filter((lead) => lead.status === "closed").length,
    };
  }).sort((a, b) => b.total - a.total).slice(0, 10);
  const buckets = new Map<string, number>();
  for (const lead of chartLeads) {
    const at = new Date(lead.createdAt);
    const key = Number.isFinite(at.getTime()) ? `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}` : "Undated";
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  const trend = [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-8);
  const trendMax = Math.max(1, ...trend.map((item) => item[1]));
  return (
    <div className="bg-[#f4f4f4] p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3 bg-white px-4 py-3">
        <p className="text-[28px] font-light text-[#333]">{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
        <span className="ml-auto text-[14px] text-[#1c93b5]">VIEW: All Agents</span>
        <button type="button" className="h-9 bg-[#2e9e5b] px-4 text-[14px] text-white" onClick={() => setRange(range)}>Refresh</button>
      </div>
      <p className="mb-3 border-t-4 border-t-[#d9363e] bg-white px-4 py-3 text-[14px] text-[#333]">Today your team has <a className="text-[#1c93b5]" href={href.tasks}>{open} reminder{open === 1 ? "" : "s"}</a> due, and <a className="text-[#1c93b5]" href={href.calendar}>{state.appointments.length} task{state.appointments.length === 1 ? "" : "s"}</a> due.</p>
      {customOpen ? <p className="mb-3 bg-white px-3 py-2 text-[13px] text-[#555]">Custom range uses the leads currently in the office. Pick another range to close this note.</p> : null}
      <div className="grid gap-3 lg:grid-cols-3">
        <article className="border-t-4 border-t-[#2e9e5b] bg-white p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><svg className="h-4 w-4 text-[#1c93b5]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M2 12V8M6 12V5M10 12V7M14 12H1" /></svg>Lead Trends<span className="ml-auto text-[16px] text-[#1c93b5]" aria-hidden>›</span></h2>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div><p className="text-[36px] leading-none text-[#16324f]">{lastMonthCount}</p><p className="mt-2 text-[12px] text-[#666]">Leads Registered Last Month</p></div>
            <div><p className="text-[36px] leading-none text-[#16324f]">{thisMonthCount}</p><p className="mt-2 text-[12px] text-[#666]">Leads Registered This Month</p></div>
          </div>
        </article>
        <article className="border-t-4 border-t-[#2e9e5b] bg-white p-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><svg className="h-4 w-4 text-[#1c93b5]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="8" cy="8" r="6" /><path d="M8 2v6l4 2" /></svg>Top 10 Lead Cities<span className="ml-auto text-[16px] text-[#1c93b5]" aria-hidden>›</span></h2>
          <OfficePie rows={top} label="Top 10 lead cities" />
        </article>
        <article className="border-t-4 border-t-[#2e9e5b] bg-white p-4">
          <h2 className="mb-2 flex items-center gap-2 font-semibold"><svg className="h-4 w-4 text-[#1c93b5]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="6" cy="6" r="3" /><circle cx="11" cy="10" r="3" /></svg>Top 10 Lead Sources<span className="ml-auto text-[16px] text-[#1c93b5]" aria-hidden>›</span></h2>
          <OfficePie rows={topSources} label="Top 10 lead sources" />
        </article>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
          {(["Pipeline", "Activity", "CINC Extras"] as const).map((label) => (
            <button key={label} type="button" className={`inline-flex min-w-[180px] items-center justify-center gap-2 px-5 py-4 text-[18px] ${board === label ? "border-t-4 border-t-[#1c93b5] bg-white font-semibold text-[#16324f]" : "bg-[#ececec] text-[#666]"}`} onClick={() => setBoard(label)}>
              {label === "Pipeline" ? (
                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M3 12a5 5 0 1 1 10 0" /><path d="M8 12 11 7" /><circle cx="8" cy="12" r="1" fill="currentColor" /></svg>
              ) : label === "Activity" ? (
                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="8" cy="8" r="5.5" /><path d="M8 5v3.2L10.2 10" /></svg>
              ) : (
                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M8 2.2 9.6 6H13l-2.8 2.1L11.2 12 8 9.8 4.8 12l1-3.9L3 6h3.4z" /></svg>
              )}
              {label}
            </button>
          ))}
        </div>
      <div className="bg-white">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <button type="button" className="inline-flex items-center gap-1 text-[12px] text-[#333] underline" onClick={() => setCalcOpen((value) => !value)}><span className="grid h-4 w-4 place-items-center rounded-full border border-[#888] text-[10px]">i</span>How are these numbers calculated?</button>
          <span className="ml-auto flex flex-wrap gap-1">
            {["Yesterday", "Last 7 Days", "Last 30 Days", "Year to Date", "Custom Range"].map((label) => (
              <button key={label} type="button" className={`h-7 px-2 text-[12px] ${range === label ? "font-semibold text-[#16324f]" : "text-[#333]"}`} onClick={() => { setRange(label); setCustomOpen(label === "Custom Range"); }}>{label}</button>
            ))}
          </span>
        </div>
        <div className="p-3">
          <div className="grid grid-cols-2 divide-x divide-[#e5e5e5] border border-[#e5e5e5] bg-white sm:grid-cols-3 lg:grid-cols-6">
            {statusBoxes.map(([label, value]) => (
              <div key={label} className="p-4 text-center"><p className="text-[28px] leading-none text-[#16324f]">{value}</p><p className="mt-2 text-[12px] text-[#666]">{label}</p></div>
            ))}
          </div>
        </div>
        {calcOpen ? <p className="px-4 pb-3 text-[12px] text-[#666]">Counts use leads in the selected date range. New Leads are still new, Appt Set is contacted, Showing is a showing, Under Contract is nurture, and Sold is closed.</p> : null}
        {board === "Activity" ? <p className="px-4 pb-4 text-[13px] text-[#555]">{state.calls.length} calls logged. {open} reminders still open.</p> : null}
        {board === "CINC Extras" ? <p className="px-4 pb-4 text-[13px] text-[#555]">Saved searches and listing alerts stay on each lead. This office does not buy extra CINC lead products from this screen.</p> : null}
      </div>
      <div className="mt-3 grid gap-3 bg-white p-3 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="px-1 pt-1 text-[15px] font-semibold">New Leads for Top 10 Agents</h2>
          <table className="mt-2 w-full text-left text-[13px]">
            <thead className="text-[12px]"><tr>{["Agent", "Total Leads", "New Leads", "Appt Set", "Showing", "Under Contract", "Sold"].map((label) => <th key={label} className="px-2 py-2 font-semibold">{label}</th>)}</tr></thead>
            <tbody>
              {agentTable.map((row) => (
                <tr key={row.name} className="border-t border-[#eee]"><td className="px-2 py-2"><span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#2e9e5b]" />{row.name}</td><td>{row.total}</td><td>{row.fresh}</td><td>{row.appt}</td><td>{row.showing}</td><td>{row.contract}</td><td>{row.sold}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="px-1 py-2 text-[12px] text-[#666]">Nov 30th to Dec 29th · Showing 1 - {agentTable.length} of {agentTable.length} Agents <a className="text-[#1c93b5]" href={href.agents}>View All</a></p>
        </div>
        <div className="flex items-end gap-2 px-2 pb-6">
          {agentTable.map((row) => (
            <div key={row.name} className="flex flex-1 flex-col items-center gap-1">
              <span className="w-full bg-[#1c93b5]" style={{ height: `${Math.max(8, row.total * 12)}px` }} />
              <span className="w-full truncate text-center text-[10px] text-[#666]">{row.name.split(" ")[0]}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReportsView() {
  const { leads } = useLeads();
  const { state } = useCinc();
  const chrome = useChrome();
  const reportList = useOfficeList("reports", "label", ["label", "count", "agent"]);
  const [pickedReports, setPickedReports] = useState<string[]>([]);
  const pathname = typeof window !== "undefined" ? window.location.pathname : "";
  if (pathname.includes("/adwordsmetrics")) {
    return (
      <div className="p-4">
        <h1 className="text-[22px] font-semibold">Google Marketing</h1>
        <p className="mt-2 text-[13px] text-[#555]">AdWords metrics for the office search campaign.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {[["Impressions", "1,248"], ["Clicks", "86"], ["Leads", "12"]].map(([label, value]) => (
            <article key={label} className="border border-[#e5e5e5] bg-white p-4">
              <p className="text-[12px] text-[#666]">{label}</p>
              <p className="mt-2 text-[28px] font-semibold text-[#243238]">{value}</p>
            </article>
          ))}
        </div>
      </div>
    );
  }
  const stats = [
    ["Website leads", leads.length],
    ["Calls logged", state.calls.length],
    ["Deals", state.deals.length],
    ["Templates", state.templates.length],
  ];
  const arranged = applyOfficeList(stats.map(([label, value]) => ({
    name: String(label),
    email: "",
    type: "report",
    status: "Ready",
    agent: "Office",
    city: "",
    price: 0,
    when: 0,
    count: Number(value),
    recent: Number(value),
    stage: "",
    channel: "",
    due: "",
    title: String(label),
  })), OFFICE_LISTS.reports, reportList.query);
  return (
    <div className="p-4">
      <OfficeListBar query={reportList.query} update={reportList.update} views={reportList.views} saveView={reportList.saveView} filters={[]} columns={OFFICE_LISTS.reports.columns.map((column) => ({ id: column.id, label: column.label }))} sortColumns={sortColumnProps(OFFICE_LISTS.reports)} toggleSort={reportList.toggleSort} onSelectPage={() => setPickedReports(arranged.rows.map((row) => row.title))} total={arranged.total} emptyLabel="No report rows match." />
      {pickedReports.length ? <button type="button" className="mb-2 h-8 bg-[#329bb9] px-3 text-[13px] text-white" onClick={() => { void navigator.clipboard?.writeText(pickedReports.join("\n")); chrome.toast(`Copied ${pickedReports.length} report${pickedReports.length === 1 ? "" : "s"}.`); setPickedReports([]); }}>Copy selected</button> : null}
    <div className="grid gap-3 sm:grid-cols-2">
      {arranged.rows.map((row) => (
        <article key={row.title} className="bg-white p-4">
          <label className="mb-1 flex items-center gap-1 text-[12px]"><input type="checkbox" aria-label={`Select ${row.title}`} checked={pickedReports.includes(row.title)} onChange={(event) => setPickedReports(event.target.checked ? [...pickedReports, row.title] : pickedReports.filter((id) => id !== row.title))} />Select</label>
          <p className="text-[12px] uppercase text-[#888]">{row.title}</p>
          <p className="text-[28px] text-[#1c93b5]">{row.count}</p>
        </article>
      ))}
    </div>
    </div>
  );
}

