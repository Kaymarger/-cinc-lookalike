"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChromeContext } from "./chrome-context";
import { useOfficeSession } from "./office-session";
import { useLeads } from "@/lib/leads";
import { go, href, sectionOf, titleMenu, titleOf, type CincRoute, type NavSection } from "./route";
const NAV: {
  id: NavSection;
  label: string;
  href: string;
  badge?: boolean;
  children?: { label: string; href: string; group?: boolean }[];
}[] = [
  {
    id: "launchpad",
    label: "Launchpad",
    href: href.launchpad,
    children: [
      { label: "Agent", href: href.launchpad },
      { label: "Broker", href: href.broker },
      { label: "Call Summary", href: href.call },
    ],
  },
  { id: "leads", label: "Leads", href: href.leads },
  { id: "deals", label: "Deals", href: "/dashboard/spa/deals" },
  {
    id: "contacts",
    label: "Contacts",
    href: href.contacts,
    children: [
      { label: "Vendors", href: href.contacts },
      { label: "Contacts", href: href.contactList },
    ],
  },
  {
    id: "comms",
    label: "Communications",
    href: href.inbox,
    children: [
      { label: "CINC Inbox", href: "", group: true },
      { label: "Inbox", href: href.inbox },
      { label: "Sent", href: href.sent },
      { label: "Drafts", href: href.drafts },
      { label: "Trashed", href: href.trashed },
      { label: "Gmail Inbox", href: href.gmail },
      { label: "Templates", href: href.templates },
    ],
  },
  {
    id: "auto",
    label: "Automations",
    href: href.autotracks,
    children: [
      { label: "AutoTracks", href: href.autotracks },
      { label: "Behavioral Messaging", href: href.behavioral },
      { label: "CINC AI", href: href.ai },
    ],
  },
  { id: "calendar", label: "Calendar", href: href.calendar },
  {
    id: "props",
    label: "Properties",
    href: href.properties,
    children: [
      { label: "Listings Dashboard", href: href.properties },
      { label: "Text Responder", href: href.textResponder },
      { label: "Upcoming Open Houses", href: href.openHouses },
      { label: "Virtual Open Houses", href: href.virtualOpenHouses },
    ],
  },
  {
    id: "web",
    label: "Website",
    href: "/dashboard/pages/home",
    children: [
      { label: "Page Editor", href: "/dashboard/spa#website/pages/home" },
      { label: "Home", href: "/dashboard/spa#website/pages/home" },
      { label: "About", href: "/dashboard/spa#website/pages/about" },
      { label: "Branded Site", href: "/dashboard/spa#website/pages/branded" },
      { label: "Branded About", href: "/dashboard/spa#website/pages/branded-about" },
      { label: "Add Custom Page", href: "/dashboard/spa#website/pages/custom" },
      { label: "Seller Suite", href: href.seller },
      { label: "Landing Pages", href: href.landing },
      { label: "Theme Options", href: href.officeTheme },
      { label: "Agent Accelerator", href: "/dashboard/spa#website/accelerator" },
      { label: "My Site", href: "/dashboard/spa#website/accelerator/mysite" },
      { label: "All Sites", href: "/dashboard/spa#website/accelerator/sites" },
    ],
  },
  {
    id: "agents",
    label: "Agents",
    href: href.agents,
    children: [
      { label: "Manage Agents", href: href.agents },
      { label: "Lead Routing", href: href.leadRouting },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    href: href.officeGeneral,
    children: [
      { label: "General", href: href.officeGeneral },
      { label: "Search", href: href.officeSearch },
      { label: "Profile", href: href.profile },
      { label: "Dialer", href: href.officeDialer },
      { label: "Custom Fields", href: href.officeFields },
      { label: "Billing & Invoices", href: href.officeBilling },
    ],
  },
  { id: "marketing", label: "Marketing Dashboard", href: href.marketing },
];

function childOn(label: string, route: CincRoute) {
  if (label === "Agent") return route.view === "launchpad";
  if (label === "Broker") return route.view === "broker";
  if (label === "Call Summary") return route.view === "callsummary";
  if (label === "Vendors") return route.view === "contacts" && route.mode === "vendors";
  if (label === "Contacts") return route.view === "contacts" && route.mode === "people";
  if (label === "Gmail Inbox") return route.view === "gmail";
  if (label === "Manage Agents") return route.view === "users" && route.mode === "manage";
  if (label === "Lead Routing") return route.view === "users" && route.mode === "routing";
  if (label === "General") return route.view === "settings" && route.tab === "general";
  if (label === "Search") return route.view === "settings" && route.tab === "searchpage";
  if (label === "Profile") return route.view === "settings" && (route.tab === "profile" || route.tab === "settings" || route.tab === "integrations" || route.tab === "advanced" || route.tab === "notifications" || route.tab === "customlinks");
  if (label === "Dialer") return route.view === "settings" && route.tab === "dialer";
  if (label === "Custom Fields") return route.view === "settings" && route.tab === "fields";
  if (label === "Billing & Invoices") return route.view === "settings" && route.tab === "billing";
  if (label === "Theme Options") return route.view === "settings" && route.tab === "theme";
  if (label === "Page Editor") return route.view === "website" && route.page !== "accelerator" && route.page !== "mysite" && route.page !== "sites";
  if (label === "Agent Accelerator") return route.view === "website" && (route.page === "accelerator" || route.page === "mysite" || route.page === "sites");
  if (label === "My Site") return route.view === "website" && route.page === "mysite";
  if (label === "All Sites") return route.view === "website" && route.page === "sites";
  if (label === "Home") return route.view === "website" && route.page === "home";
  if (label === "About") return route.view === "website" && route.page === "about";
  if (label === "Seller Suite") return route.view === "seller";
  if (label === "Landing Pages") return route.view === "landing";
  if (label === "Listings Dashboard") return route.view === "properties" && (route.sub === "list" || route.sub === "add");
  if (route.view === "inbox") {
    if (label === "Inbox") return route.folder === "inbox";
    if (label === "Sent") return route.folder === "sent";
    if (label === "Drafts") return route.folder === "drafts";
    if (label === "Trashed") return route.folder === "trashed";
    if (label === "Templates") return route.folder === "templates";
  }
  if (label === "AutoTracks") return route.view === "autotracks";
  if (label === "Behavioral Messaging") return route.view === "behavioral";
  if (label === "CINC AI") return route.view === "ai";
  if (route.view === "properties") {
    if (label === "Properties") return route.sub === "list" || route.sub === "add";
    if (label === "Text Responder") return route.sub === "text";
    if (label === "Upcoming Open Houses") return route.sub === "open";
    if (label === "Virtual Open Houses") return route.sub === "virtual";
  }
  if (label === "Seller Suite") return route.view === "seller";
  if (route.view === "landing") {
    if (label === "Landing Pages") return route.category === "all";
    if (label === "Buyers Pages") return route.category === "buyers";
    if (label === "Sellers Pages") return route.category === "sellers";
    if (label === "Contact Pages") return route.category === "contact";
  }
  return false;
}

function SubIcon({ label }: { label: string }) {
  const common = "h-3 w-3 shrink-0";
  if (label === "Inbox") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M2 3h12v8H2zM2 8h3l1 2h4l1-2h3" />
      </svg>
    );
  }
  if (label === "Sent") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M2 8 14 2 9 14l-1.5-4.5L2 8z" />
      </svg>
    );
  }
  if (label === "Drafts") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3 13h7l3-3V3H3v10zM10 13v-3h3" />
      </svg>
    );
  }
  if (label === "Trashed") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3 4h10M6 4V3h4v1M5 4l.6 9h4.8L11 4" />
      </svg>
    );
  }
  if (label === "Home") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M2 7.5 8 3l6 4.5V13H2z" />
      </svg>
    );
  }
  if (label === "About") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="8" r="5.5" />
        <path d="M8 7.2V11M8 5.2v.2" />
      </svg>
    );
  }
  if (label === "Branded Site" || label === "Branded About") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <rect x="2.5" y="3" width="11" height="10" />
        <path d="M2.5 6h11" />
      </svg>
    );
  }
  if (label === "Add Custom Page") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M4 2.5h6l3 3V13.5H4z" />
        <path d="M8 7v4M6 9h4" />
      </svg>
    );
  }
  if (label === "My Site") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="6" r="2.2" />
        <path d="M3.5 13c.6-2 2.2-3 4.5-3s3.9 1 4.5 3" />
      </svg>
    );
  }
  if (label === "All Sites") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <rect x="2" y="3" width="5" height="5" />
        <rect x="9" y="3" width="5" height="5" />
        <rect x="2" y="9" width="5" height="5" />
        <rect x="9" y="9" width="5" height="5" />
      </svg>
    );
  }
  return null;
}

function Logo() {
  return (
    <span className="flex items-center gap-2 text-white">
      <svg width="34" height="34" viewBox="0 0 28 28" aria-hidden>
        <rect width="28" height="28" rx="7" fill="#2f9bb8" />
        <path d="M6 19V11M11 19V7M16 19V10M22 19H5" stroke="#fff" strokeWidth="2.2" />
      </svg>
      <span className="text-[26px] leading-none font-semibold tracking-tight uppercase">CINC</span>
    </span>
  );
}

function NavIcon({ id }: { id: NavSection }) {
  const common = "h-[22px] w-[22px]";
  if (id === "launchpad") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <circle cx="8" cy="8" r="5.6" />
        <path d="M8 2.4a5.6 5.6 0 1 1-4 1.7" />
        <circle cx="8" cy="8" r="1.6" />
        <path d="M8 8 11.2 5.2" />
      </svg>
    );
  }
  if (id === "leads") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <circle cx="5.5" cy="5" r="1.7" />
        <path d="M2.2 12.5c.4-1.7 1.6-2.6 3.3-2.6s2.9.9 3.3 2.6" />
        <circle cx="11" cy="5.4" r="1.5" />
        <path d="M9.4 12.5c.3-1.2 1.1-1.9 2.2-1.9 1.2 0 2 .7 2.3 1.9" />
      </svg>
    );
  }
  if (id === "deals") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <circle cx="8" cy="8" r="5.2" />
        <path d="M8 4.6v6.8M9.7 6.1c-.3-.5-.9-.8-1.7-.8-1.1 0-1.8.6-1.8 1.4S7 8.2 8 8.2s1.9.5 1.9 1.4-.8 1.5-1.9 1.5c-.8 0-1.4-.3-1.8-.8" />
      </svg>
    );
  }
  if (id === "contacts") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <path d="M4 2.5h7.2v11H4z" />
        <path d="M6 2.5v11M6.8 5.2h3M6.8 7.4h3" />
      </svg>
    );
  }
  if (id === "agents") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <circle cx="8" cy="8" r="5.2" />
        <circle cx="8" cy="6.4" r="1.5" />
        <path d="M5 11.4c.5-1.4 1.5-2 3-2s2.5.6 3 2" />
      </svg>
    );
  }
  if (id === "marketing") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <path d="M3 12V8M7 12V5M11 12V7M14 12H2" />
      </svg>
    );
  }
  if (id === "settings") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="8" r="2" />
        <path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4" />
      </svg>
    );
  }
  if (id === "comms") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <path d="M2 10h12l-1.2 3H3.2z" />
        <path d="M3 10 4.2 4h7.6L13 10" />
      </svg>
    );
  }
  if (id === "auto") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <circle cx="8" cy="8" r="5.2" />
        <path d="M6.2 11 8 4.8 9.8 11M6.8 9h2.4" />
      </svg>
    );
  }
  if (id === "props") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
        <path d="M2 7.5 8 3l6 4.5V13H2z" />
      </svg>
    );
  }
  if (id === "calendar") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <rect x="2" y="3" width="12" height="11" />
        <path d="M2 6h12M5 2v2M11 2v2" />
      </svg>
    );
  }
  return (
    <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.55">
      <rect x="2" y="3" width="12" height="10" rx="1" />
      <path d="M2 6h12" />
    </svg>
  );
}

function ActivityGlyph({ kind, title }: { kind?: string; title?: string }) {
  const label = `${kind || ""} ${title || ""}`.toLowerCase();
  const event = /favorit|saved a (home|search)|saved home/.test(label)
    ? "fav"
    : /click/.test(label)
      ? "click"
      : /viewed|property view|viewed a|showing/.test(label) || kind === "showing"
        ? "view"
        : /open/.test(label) || kind === "email" || /sent a message|asked about/.test(label)
          ? "open"
          : kind === "text"
            ? "text"
            : kind === "call"
              ? "call"
              : kind === "note"
                ? "note"
                : kind === "signup" || /signed up|added by the office/.test(label)
                  ? "signup"
                  : kind === "task"
                    ? "task"
                    : "other";
  const tone = event === "open" || event === "click" ? "bg-[#2e9e5b]" : event === "view" ? "bg-[#e39b2b]" : event === "fav" ? "bg-[#6b5b95]" : event === "text" ? "bg-[#1c93b5]" : event === "signup" ? "bg-[#2e9e5b]" : event === "call" || event === "task" ? "bg-[#d97706]" : event === "note" ? "bg-[#6b5b95]" : "bg-[#5c6b7a]";
  return (
    <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-white ${tone}`} aria-hidden>
      <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        {event === "open" ? <path d="M2 5.5 8 9.5 14 5.5V12H2zM2 5.5 8 2l6 3.5" /> : event === "click" ? <path d="M5 3.2 12.4 8.4 9.2 9.1 10.8 13.2 9.2 13.8 7.6 9.6 5.4 11.4z" fill="currentColor" stroke="none" /> : event === "view" ? <><ellipse cx="8" cy="8" rx="6" ry="3.6" /><circle cx="8" cy="8" r="1.7" fill="currentColor" stroke="none" /></> : event === "fav" ? <path d="M2 7.5 8 3l6 4.5V13H2z" /> : event === "text" ? <path d="M3 3h10v8H6l-3 2z" /> : event === "call" ? <path d="M4 3h2l1 3-1.5 1a7 7 0 0 0 3.5 3.5L10 9l3 1v2a1 1 0 0 1-1 1A9 9 0 0 1 3 4a1 1 0 0 1 1-1z" /> : event === "note" ? <path d="M4 2h8v12H4zM6 5h4M6 8h4" /> : event === "signup" ? <><circle cx="8" cy="6" r="2.2" /><path d="M3.5 13c.6-2 2.2-3 4.5-3s3.9 1 4.5 3" /></> : event === "task" ? <path d="M3 8.5 6.2 12 13 4" /> : <><circle cx="8" cy="6" r="2" /><path d="M4 13c.5-2 2-3 4-3s3.5 1 4 3" /></>}
      </svg>
    </span>
  );
}

function TitleIcon({ label }: { label: string }) {
  const common = "h-4 w-4 shrink-0 text-[#1c93b5]";
  if (label.includes("Export")) {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3 13h10M8 2v8M5 7l3 3 3-3" />
      </svg>
    );
  }
  if (label.includes("Dialer") || label.includes("Call")) {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M4 3h2l1 3-1.5 1a7 7 0 0 0 3.5 3.5L10 9l3 1v2a1 1 0 0 1-1 1A9 9 0 0 1 3 4a1 1 0 0 1 1-1z" />
      </svg>
    );
  }
  if (label.includes("Text")) {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M3 3h10v8H6l-3 2z" />
      </svg>
    );
  }
  if (label.includes("Open") || label.includes("Virtual")) {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M2 7 8 3l6 4v6H2z" />
      </svg>
    );
  }
  if (label.includes("Broker")) {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M2 12V8M6 12V5M10 12V7M14 12H1" />
      </svg>
    );
  }
  if (label.includes("Launchpad") || label.includes("Agent")) {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="6" r="2.2" />
        <path d="M3.5 13c.6-2 2.2-3 4.5-3s3.9 1 4.5 3" />
      </svg>
    );
  }
  return (
    <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M3 4h10v8H3z" />
    </svg>
  );
}

const ROSTER = [
  ["Casey Archibald", "Agent"],
  ["Kayla Gerak", "Agent"],
  ["Anastasiia Borovyk", "Agent"],
  ["Kevin Barrett", "Broker"],
];

export function Shell({ route, children }: { route: CincRoute; children: ReactNode }) {
  const office = useOfficeSession();
  const section = sectionOf(route);
  const menu = titleMenu(route);
  const [titleOpen, setTitleOpen] = useState(false);
  const titleRef = useRef<HTMLDivElement>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [leadSearch, setLeadSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMiss, setSearchMiss] = useState(false);
  const [rail, setRail] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [feed, setFeed] = useState("All");
  const { leads } = useLeads();
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest("a");
      if (!anchor || anchor.target === "_blank") return;
      const raw = anchor.getAttribute("href") || "";
      if (!raw.includes("#")) return;
      const url = new URL(raw.startsWith("dashboard/") ? `/${raw}` : raw, window.location.origin);
      if (!raw.startsWith("/") && !raw.startsWith("dashboard/")) return;
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
      event.preventDefault();
      go(`${url.pathname}${url.search}${url.hash}`);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  const activities = leads
    .flatMap((lead) => {
      const items = (lead.activity ?? []).map((item) => ({ ...item, leadId: lead.id, leadName: lead.name }));
      for (const [index, address] of (lead.viewedProperties ?? []).slice(0, 2).entries()) {
        items.push({ id: `${lead.id}-view-${index}`, at: lead.updatedAt || lead.createdAt, kind: "system", title: `Viewed a property: ${address}`, leadId: lead.id, leadName: lead.name });
      }
      for (const [index, search] of (lead.savedSearches ?? []).slice(0, 1).entries()) {
        items.push({ id: `${lead.id}-fav-${index}`, at: lead.updatedAt || lead.createdAt, kind: "system", title: `Favorited a search: ${search}`, leadId: lead.id, leadName: lead.name });
      }
      return items;
    })
    .filter((item) => {
      if (feed === "Notes") return item.kind === "note";
      if (feed === "Agent Actions") return (item.kind === "call" || item.kind === "task" || item.kind === "system") && !/view|favorit|saved|click/i.test(item.title);
      if (feed === "Communications") return item.kind === "email" || item.kind === "text";
      if (feed === "Views & Favorites") return /view|favorit|saved|click/i.test(`${item.kind} ${item.title}`);
      return true;
    })
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 20);
  function activityWhen(at: string) {
    const date = new Date(at);
    if (Number.isNaN(date.getTime())) return at;
    return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function activityTitle(title: string) {
    if (title === "Free Access signup") return "Signed up for home search";
    if (title === "Lead captured") return "Sent a message";
    return title;
  }
  const [modal, setModal] = useState<ReactNode>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!searchOpen || !leadSearch.trim()) setSearchMiss(false);
  }, [searchOpen, leadSearch]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [message]);

  const routeKey = JSON.stringify(route);
  useEffect(() => {
    document.title = `${titleOf(route) || "CINC"} · CINC`;
    setModal(null);
    setNavOpen(false);
  }, [routeKey]);

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setRail(false);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setHelpOpen(false);
      setAccountOpen(false);
      setTitleOpen(false);
      setModal(null);
      setRail(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!titleOpen) return;
    const close = (event: MouseEvent) => {
      if (!titleRef.current?.contains(event.target as Node)) setTitleOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [titleOpen]);

  const api = useMemo(
    () => ({
      leadSearch,
      setLeadSearch,
      searchOpen,
      setSearchOpen,
      rail,
      setRail,
      toast: (value: string) => setMessage(value),
      openModal: (node: ReactNode) => setModal(node),
      closeModal: () => setModal(null),
    }),
    [leadSearch, searchOpen, rail],
  );

  const showSearch = route.view === "leads" || route.view === "inbox" || route.view === "autotracks" || route.view === "behavioral" || route.view === "ai" || route.view === "properties" || route.view === "landing" || route.view === "contacts" || route.view === "users";

  return (
    <ChromeContext.Provider value={api}>
      <div className={`cinc-root relative flex overflow-hidden bg-[#f5f5f5] font-[family-name:var(--font-sans)] text-[13px] text-[#333] ${office.impersonating ? "mt-10 h-[calc(100vh-2.5rem)]" : "h-screen"}`}>
        <aside className={`flex w-[220px] shrink-0 flex-col bg-[#2d3e4c] text-white max-md:fixed max-md:inset-y-0 max-md:z-40 max-md:transition-transform ${navOpen ? "max-md:translate-x-0" : "max-md:-translate-x-full"}`}>
          <div className="flex h-[60px] items-center bg-[#24313c] px-4">
            <a href="/dashboard/spa#leads" aria-label="Leads"><Logo /></a>
          </div>
          <nav className="pt-1" onClick={() => setNavOpen(false)}>
            {NAV.map((item) => {
              const active = section === item.id;
              const kids = item.children ?? [];
              return (
                <div key={item.id}>
                  <a
                    href={item.href}
                    className={`flex h-[46px] items-center gap-3 px-4 text-[14px] whitespace-nowrap ${active ? "bg-[#263644] text-[#329bb9]" : "text-[#f4f7f8] hover:bg-[#36485a]"}`}
                  >
                    <span className="relative grid h-6 w-6 shrink-0 place-items-center">
                      <NavIcon id={item.id} />
                      {item.id === "leads" || item.id === "comms" ? <span className="absolute -right-1 -bottom-1 h-2.5 w-2.5 rounded-full bg-[#d9363e]" aria-hidden /> : null}
                    </span>
                    <span className="text-[13px]">{item.label}</span>
                  </a>
                  {active && kids.length ? (
                    <div className="relative bg-[#12161a] py-0.5">
                      <span className="absolute top-1 bottom-1 left-[22px] w-px bg-[#4d6270]" aria-hidden />
                      {kids.map((child) => {
                        if (child.group || !child.href) {
                          return <p key={child.label} className="px-5 py-1 pl-10 text-[11px] font-bold text-[#9fd7ea]">{child.label}</p>;
                        }
                        const on = childOn(child.label, route);
                        const websiteIcon = item.id === "web" && ["Home", "About", "Branded Site", "Branded About", "Add Custom Page", "My Site", "All Sites"].includes(child.label);
                        return (
                          <a key={child.label} href={child.href} className={`relative flex h-7 items-center gap-2 pr-2 pl-10 text-[13px] whitespace-nowrap ${on ? "text-[#329bb9]" : "text-[#d5dde1] hover:text-white"}`} onClick={(event) => {
                            if (child.label === "Agent") window.dispatchEvent(new Event("cinc-launchpad-home"));
                            if (child.label === "Add Custom Page") {
                              event.preventDefault();
                              window.dispatchEvent(new Event("cinc-add-custom-page"));
                            }
                          }}>
                            {item.id === "comms" && child.label !== "Templates" ? <SubIcon label={child.label} /> : websiteIcon ? <SubIcon label={child.label} /> : <span className={`relative z-10 h-[7px] w-[7px] shrink-0 rounded-full ${on ? "bg-[#329bb9]" : "bg-[#8aa]"}`} />}
                            {child.label}
                          </a>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="relative z-50 flex h-[60px] shrink-0 items-center gap-3 border-b border-[#e6e6e6] bg-white pr-4 pl-5">
            <button
              type="button"
              className="grid h-11 w-11 place-items-center text-[#2d3c4b] md:hidden"
              aria-label={navOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={navOpen}
              onClick={() => setNavOpen((value) => !value)}
            >
              <svg className="h-5 w-5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <path d="M2 4h12M2 8h12M2 12h12" />
              </svg>
            </button>
            <div className="relative" ref={titleRef}>
              <button
                type="button"
                className="flex items-center gap-2 text-[22px] leading-none font-light text-[#7ec8de]"
                onClick={() => menu.length && setTitleOpen((value) => !value)}
              >
                <span>{titleOf(route)}</span>
                {menu.length ? (
                  <svg width="12" height="10" viewBox="0 0 12 10" className="mt-1 text-[#2a9bb8]" aria-hidden>
                    <path d="M0 0h12L6 10z" fill="currentColor" />
                  </svg>
                ) : null}
              </button>
              {titleOpen && menu.length ? (
                <div className="absolute top-[calc(100%+10px)] left-0 z-50 w-max min-w-[240px] bg-white py-2 shadow-[0_8px_24px_rgba(15,23,28,0.16)]">
                  {menu.map((item) => (
                    <a
                      key={item.label}
                      href={item.href}
                      className="flex items-center gap-3 px-4 py-[10px] text-[15px] leading-5 font-normal text-[#2c2c2c] hover:bg-[#f5f5f5]"
                      onClick={() => setTitleOpen(false)}
                    >
                      <TitleIcon label={item.label} />
                      {item.label}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
            {showSearch ? (
              <div className="ml-3 flex items-center gap-2">
                <button type="button" className="grid h-8 w-8 place-items-center text-[#329bb9]" aria-label="Search" onClick={() => setSearchOpen((value) => !value)}>
                  <svg className="h-5 w-5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="7" cy="7" r="4.2" /><path d="M10.5 10.5 14 14" /></svg>
                </button>
                {searchOpen ? (
                  <span className="relative">
                    <input className="h-[30px] w-52 rounded border border-[#d5e8ee] px-2 text-[14px] shadow-sm" placeholder="Search" value={leadSearch} onChange={(event) => { setLeadSearch(event.target.value); if (!event.target.value.trim()) setSearchMiss(false); }} onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      const q = leadSearch.trim().toLowerCase();
                      if (!q) return;
                      const digits = q.replace(/\D/g, "");
                      const match = leads.find((lead) => lead.email.toLowerCase().includes(q) || lead.name.toLowerCase().includes(q) || (digits.length >= 7 && lead.phone.replace(/\D/g, "").includes(digits)));
                      if (!match) {
                        setSearchMiss(true);
                        return;
                      }
                      setSearchMiss(false);
                      go(href.lead(match.id));
                    }} />
                    {searchMiss ? <span className="absolute top-8 left-0 z-20 bg-white px-2 py-1 text-[12px] text-[#8a2430] shadow">No lead matches that search.</span> : null}
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="ml-auto flex items-center gap-3">
              {office.impersonating ? (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-[2px] bg-[#d9363e] px-1.5 py-[3px] text-[10px] leading-none font-semibold tracking-wide text-white uppercase"
                  title="Stop viewing the office as this user"
                  onClick={office.endImpersonation}
                >
                  End Become User
                </button>
              ) : null}
              <a href={process.env.NEXT_PUBLIC_GET_LEADS_URL || "https://docs.google.com/forms/d/e/1FAIpQLSfSnHeQQQOwKpBUTYMD_4eDUlfCOA1nD0nJLrmB_a-J6rBnzA/viewform?embedded=true"} target="_blank" rel="noreferrer" className="text-[12px] font-medium tracking-wide text-[#1b9cb8] uppercase">Get Leads</a>
              <button type="button" className="text-[12px] font-medium tracking-wide text-[#1b9cb8] uppercase" onClick={() => setHelpOpen(true)}>
                Help
              </button>
              <div className="relative">
                <button type="button" className="flex items-center gap-1 text-[11px] font-medium text-[#333]" onClick={() => setAccountOpen((value) => !value)} title={`${office.user?.name || "QA Audit"} Profile and Settings`} aria-label="CINC Account Profile and Settings">
                  <span>CA</span>
                  <svg width="8" height="6" viewBox="0 0 8 6" aria-hidden><path d="M0 0h8L4 6z" fill="#666" /></svg>
                </button>
                {accountOpen ? (
                  <div className="absolute top-9 right-0 z-40 w-64 border border-[#e5e5e5] bg-white py-1 shadow-md">
                    <a href={href.publicSite} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-3 py-2 text-[13px] text-[#1c93b5] hover:bg-[#f6f6f6]"><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M2 7.5 8 3l6 4.5V13H2z" /></svg> Public Website</a>
                    <a href={href.profile} className="flex items-center gap-2 px-3 py-2 text-[13px] text-[#1c93b5] hover:bg-[#f6f6f6]"><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="8" cy="8" r="2" /><path d="M8 2v2M8 12v2M2 8h2M12 8h2" /></svg> Profile & Settings</a>
                    <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-[#1c93b5] hover:bg-[#f6f6f6]" onClick={() => { setAccountOpen(false); setMessage("Referrals are saved with the office. Nothing was sent."); }}><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><circle cx="6" cy="6" r="2.2" /><path d="M2.5 13c.4-2.2 1.8-3.4 3.5-3.4S9.1 10.8 9.5 13M11 6h3M12.5 4.5v3" /></svg> Refer CINC</button>
                    <a href="https://docs.google.com/forms/" target="_blank" rel="noreferrer" className="flex items-center gap-2 border-b border-[#eee] px-3 py-2 text-[13px] text-[#1c93b5] hover:bg-[#f6f6f6]"><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M8 2.2 9.6 6H13l-2.8 2.1L11.2 12 8 9.8 4.8 12l1-3.9L3 6h3.4z" /></svg> Share a Success Story</a>
                    <a href="https://agentpronto.com/app/login" target="_blank" rel="noreferrer" className="flex items-center gap-2 px-3 py-2 text-[13px] text-[#1c93b5] hover:bg-[#f6f6f6]"><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M3 8h9M9 4l4 4-4 4" /></svg> PROLINC Account</a>
                    <a href="https://help.cincpro.com/s/" target="_blank" rel="noreferrer" className="flex items-center gap-2 border-b border-[#eee] px-3 py-2 text-[13px] text-[#1c93b5] hover:bg-[#f6f6f6]"><svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M4 3h2l1 3-1.5 1a7 7 0 0 0 3.5 3.5L10 9l3 1v2a1 1 0 0 1-1 1A9 9 0 0 1 3 4a1 1 0 0 1 1-1z" /></svg> Telecom Registration</a>
                    <p className="px-3 pt-2 pb-1 text-[13px] font-semibold text-[#333]">Contact Us</p>
                    <details className="px-3 py-1 text-[13px]">
                      <summary className="flex cursor-pointer list-none items-center justify-between text-[#333]">Tech Support <svg className="h-3 w-3 text-[#888]" viewBox="0 0 8 12" aria-hidden><path d="M2 1.5 6.5 6 2 10.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg></summary>
                      <a className="mt-1 block py-1 pl-1 text-[#333]" href="mailto:support@cincpro.com">support@cincpro.com</a>
                    </details>
                    <details className="px-3 py-1 text-[13px]">
                      <summary className="flex cursor-pointer list-none items-center justify-between text-[#333]">Account Manager <svg className="h-3 w-3 text-[#888]" viewBox="0 0 8 12" aria-hidden><path d="M2 1.5 6.5 6 2 10.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg></summary>
                      <a className="mt-1 block py-1 pl-1 text-[#333]" href="https://help.cincpro.com/s/" target="_blank" rel="noreferrer">Schedule Appointment</a>
                    </details>
                    <details className="px-3 py-1 text-[13px]">
                      <summary className="flex cursor-pointer list-none items-center justify-between text-[#333]">Billing Support <svg className="h-3 w-3 text-[#888]" viewBox="0 0 8 12" aria-hidden><path d="M2 1.5 6.5 6 2 10.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg></summary>
                      <a className="mt-1 block py-1 pl-1 text-[#333]" href="mailto:automated_billing@commissionsinc.com">automated_billing@commissionsinc.com</a>
                    </details>
                    <details className="border-b border-[#eee] px-3 py-1 pb-2 text-[13px]">
                      <summary className="flex cursor-pointer list-none items-center justify-between text-[#333]">Renewals/Cancelations <svg className="h-3 w-3 text-[#888]" viewBox="0 0 8 12" aria-hidden><path d="M2 1.5 6.5 6 2 10.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg></summary>
                      <a className="mt-1 block py-1 pl-1 text-[#333]" href="https://help.cincpro.com/s/" target="_blank" rel="noreferrer">Schedule Appointment</a>
                    </details>
                    <a href="https://www.cincpro.com/terms-conditions" target="_blank" rel="noreferrer" className="block px-3 py-2 text-[13px] text-[#333] hover:bg-[#f6f6f6]">Terms and Conditions</a>
                    <a href="https://www.cincpro.com/privacy-policy" target="_blank" rel="noreferrer" className="block px-3 py-2 text-[13px] text-[#333] hover:bg-[#f6f6f6]">Privacy Policy</a>
                    <form action="/api/agent/logout" method="post">
                      <button type="submit" className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-[#666] hover:bg-[#f6f6f6]">
                        <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden><path d="M6 3H3v10h3M7 8h7M11 5l3 3-3 3" /></svg>
                        Sign Out
                      </button>
                    </form>
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                title="Activity"
                aria-label="Activity"
                aria-expanded={rail}
                className={`grid h-8 w-8 place-items-center ${rail ? "text-[#1c93b5]" : "text-[#666]"}`}
                onClick={() => setRail((value) => !value)}
              >
                <svg className="h-[18px] w-[18px]" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
                  <rect x="2.5" y="3" width="11" height="10" rx="1" />
                  <path d="M5 6.5h6M5 9h4" />
                </svg>
              </button>
            </div>
          </header>
          <div className="relative flex min-h-0 flex-1 max-md:overflow-x-hidden">
            <main className="min-w-0 flex-1 overflow-auto px-[30px] py-4 max-md:overflow-x-hidden max-md:px-3">{children}</main>
            {rail && route.view !== "website" && route.view !== "settings" && route.view !== "seller" && route.view !== "landing" && route.view !== "leadsearch" && route.view !== "broker" && route.view !== "callsummary" ? (
              <aside className="absolute inset-y-0 right-0 z-30 flex w-[300px] flex-col border-l border-[#e5e5e5] bg-[#f4f4f4] shadow-[-8px_0_18px_rgba(0,0,0,0.08)] max-md:hidden">
                <div className="flex items-center justify-between border-b-2 border-[#1c93b5] bg-white px-3 py-2">
                  <span className="text-[13px] font-semibold text-[#1c93b5]">Activity</span>
                  <select aria-label="Activity filter" className="h-7 rounded border border-[#ccc] bg-white px-2 text-[12px] text-[#333]" value={feed} onChange={(event) => setFeed(event.target.value)}>
                    {["All", "Notes", "Views & Favorites", "Agent Actions", "Communications"].map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </div>
                <div className="min-h-0 flex-1 overflow-auto px-2 py-2 [scrollbar-color:#c5c5c5_transparent]">
                  {activities.length ? activities.map((item) => (
                    <a key={`${item.leadId}-${item.id}`} href={href.lead(item.leadId)} className="mb-2 flex gap-2 border border-[#e5e5e5] bg-white px-3 py-3 text-[12px] hover:border-[#1c93b5]">
                      <ActivityGlyph kind={item.kind} title={item.title} />
                      <span className="min-w-0">
                        <span className="font-semibold text-[#1c93b5]">{item.leadName}</span>
                        <span className="mt-0.5 block text-[#333]">{activityTitle(item.title)}</span>
                        <span className="text-[11px] text-[#888]">{activityWhen(item.at)}</span>
                      </span>
                    </a>
                  )) : <p className="px-1 py-6 text-center text-[12px] text-[#888]">No new activities</p>}
                </div>
                <div className="border-t border-[#e5e5e5] bg-white">
                  <p className="px-2 py-1 text-[10px] font-bold tracking-wide text-[#888] uppercase">Staff logins</p>
                  {ROSTER.map(([name, role], index) => (
                    <div key={name} className="flex items-center gap-1 px-2 py-1 text-[12px] text-[#333]">
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      <span className="text-[10px] text-[#999]">({role})</span>
                      <span className="font-semibold text-[#1c93b5]">{[11, 7, 4, 2][index] ?? 1}</span>
                    </div>
                  ))}
                </div>
              </aside>
            ) : null}
          </div>
        </div>
      </div>
      {modal}
      {helpOpen ? (
        <div className="fixed inset-0 z-[70]" onMouseDown={() => setHelpOpen(false)}>
          <aside role="dialog" aria-label="Resource Center" className="absolute top-[58px] right-[88px] w-[300px] border border-[#d5d5d5] border-t-4 border-t-[#1c93b5] bg-white shadow-[0_8px_24px_rgba(15,23,28,0.18)]" onMouseDown={(event) => event.stopPropagation()}>
            <div className="relative border-b border-[#eee] px-4 py-3 text-center">
              <h2 className="text-[18px] font-normal text-[#888]">Resource Center</h2>
              <button type="button" aria-label="Close" className="absolute top-2 right-3 text-[18px] leading-none text-[#888]" onClick={() => setHelpOpen(false)}>×</button>
            </div>
            <button type="button" className="flex w-full items-center justify-between border-b border-[#eee] px-4 py-4 text-left hover:bg-[#f6f6f6]" onClick={() => window.open("https://support.cincpro.com", "_blank", "noreferrer")}>
              <span><span className="block text-[14px] text-[#333]">CINC Help Center</span><span className="block text-[11px] tracking-wide text-[#888] uppercase">Articles, Videos & webinars</span></span>
              <svg className="h-3 w-3 text-[#999]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M4 2.5 8 6 4 9.5" /></svg>
            </button>
            {[
              ["CINC Product Testing", "view current tests"],
              ["CINC Live Team Events", "register here for all live events"],
              ["CINC Success Playbook", "Your guide to success"],
              ["Upcoming Webinars", "Register Now"],
            ].map(([label, caption]) => (
              <button key={label} type="button" className="flex w-full items-center justify-between border-b border-[#eee] px-4 py-4 text-left hover:bg-[#f6f6f6]" onClick={() => window.open("https://support.cincpro.com", "_blank", "noreferrer")}>
                <span><span className="block text-[14px] text-[#333]">{label}</span><span className="block text-[11px] tracking-wide text-[#888] uppercase">{caption}</span></span>
                <svg className="h-3 w-3 text-[#999]" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M4 2.5 8 6 4 9.5" /></svg>
              </button>
            ))}
          </aside>
        </div>
      ) : null}
      {navOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
        />
      ) : null}
      {message ? (
        <div role="status" aria-live="polite" className="fixed bottom-4 left-1/2 z-[90] max-w-[90vw] -translate-x-1/2 rounded bg-[#243238] px-4 py-3 text-[14px] text-white shadow-lg">
          {message}
        </div>
      ) : null}
    </ChromeContext.Provider>
  );
}
