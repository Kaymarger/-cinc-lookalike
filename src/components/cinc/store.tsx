"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AutoTrackStep } from "@/lib/autotrack";
import { TEMPLATE_GROUPS } from "@/lib/cinc-lists";
import { applyCrmWrite, crmSlice, EMPTY_CRM, loadCrm, sanitizeCrm, stampCrmChanges, type OfficeCrm } from "@/lib/office-crm";

const KEY = "gvhs-cinc-spa";

export type DealStage = "showing" | "offer" | "contract" | "closed" | "prelisting" | "active" | "pending";

export type Deal = {
  id: string;
  board: "purchases" | "listings";
  stage: DealStage;
  client: string;
  address: string;
  price: string;
  potential: string;
  status: "Active" | "Archived";
  createdAt: number;
  agent?: string;
  contractDate?: string;
  closingDate?: string;
  dealType?: string;
  owner?: string;
  mls?: string;
  commission?: string;
  closeDate?: string;
  description?: string;
  activity?: { id: string; kind: string; text: string; at: string }[];
};

export type Mail = {
  id: string;
  folder: "inbox" | "sent" | "drafts" | "trashed";
  kind: "email" | "text";
  from?: string;
  to: string;
  subject: string;
  body: string;
  at: string;
  unread?: boolean;
};

export type Template = {
  id: string;
  group: string;
  name: string;
  type: "Email" | "Text";
  createdBy: string;
  edited: string;
  body: string;
  audience?: string;
};

export type TrackStep = AutoTrackStep;

export type Track = {
  id: string;
  name: string;
  category: string;
  status: "active" | "paused" | "disabled" | "draft";
  trigger: string;
  stopTrigger?: string;
  steps?: AutoTrackStep[];
  leadTypes?: string[];
  hours?: string;
  includeWeekend?: boolean;
  skipHolidays?: boolean;
  startLabel?: string;
  startStage?: string;
  landing?: string;
  customField?: string;
  source?: string;
  sources?: string[];
  startNewLead?: boolean;
  owner?: string;
  visibility?: "public" | "private";
  captured?: boolean;
  completeTrack?: string;
  completeLabel?: string;
  stopLabel?: string;
  stopStage?: string;
  stopReply?: boolean;
  complete?: string;
  share?: boolean;
};

export type Pocket = {
  id: string;
  address: string;
  mls: string;
  status: string;
  price: string;
  beds: number;
  baths: number;
  sqft: number;
  feature: string;
};

export type Campaign = {
  id: string;
  name: string;
  message: string;
  active: boolean;
  number?: string;
  property?: string;
  code?: string;
};

export type LandingPage = {
  id: string;
  name: string;
  category: "buyers" | "sellers" | "contact";
  url: string;
  active: boolean;
};

export type Note = { id: string; body: string; at: string; kind?: "Call" | "General"; pinned?: boolean; by?: string };
export type Reminder = { id: string; leadId: string; title: string; due: string; done: boolean; day: string; leadName?: string; notify?: string; createdBy?: string };
export type Appt = {
  id: string;
  leadId: string;
  title: string;
  when: string;
  request?: boolean;
  agent?: string;
  eventType?: string;
  location?: string;
  end?: string;
  message?: string;
  isPrivate?: boolean;
};
export type CallLog = { id: string; leadId: string; name: string; at: string; kind: "call" | "text" | "voicemail" | "email"; body?: string };
export type Assign = { agent: string; partner: string; listing: string };

export type Profile = {
  email: string;
  cell: string;
  home: string;
  office: string;
  first: string;
  last: string;
  title: string;
  license: string;
  loan: string;
  bio: string;
  subdomain: string;
  facebook: string;
  google: string;
  pinterest: string;
  twitter: string;
  instagram: string;
  youtube: string;
  linkedin: string;
  signature: string;
  photoName: string;
};

export type NotifyPref = { cinc: boolean; email: boolean; text: boolean };

export type AdvancedForm = {
  timeZone: string;
  duplicates: "Merge" | "Keep both" | "Reject";
  defaultPipeline: string;
  forwardEmail: string;
  status: string;
  userLevel: string;
  dialerSummary: string;
  featured: string;
  featuredOrder: string;
  blogging: string;
  licenseNumber: string;
  leadAlertCc: string;
  listingAlertCc: string;
  companyName: string;
  canadawestId: string;
  assignedPond: string;
  birthdate: string;
};

export type SettingsForm = {
  leadTextAlerts: "Disabled" | "Enabled";
  plainText: "No" | "Yes";
  chat: "Disabled" | "Enabled";
  contactInfo: "No" | "Yes";
  leadSummary: "No" | "Yes";
  summaryOften: "Daily" | "Weekly" | "Monthly";
  landing: "Leads Dashboard" | "Launchpad";
  usageReport: "Off" | "On";
  viewReport: "Off" | "On";
  viewCount: string;
  viewNotes: "Off" | "On";
};

export type SpaState = {
  pipeline: Record<string, string>;
  labels: Record<string, string[]>;
  stars: Record<string, number>;
  assigned: Record<string, Assign>;
  leadType: Record<string, string>;
  trashed: string[];
  alertFreq: Record<string, string>;
  signInAlert: Record<string, boolean>;
  notes: Record<string, Note[]>;
  reminders: Reminder[];
  appointments: Appt[];
  calls: CallLog[];
  deals: Deal[];
  mail: Mail[];
  templates: Template[];
  groups: string[];
  tracks: Track[];
  hiddenTracks: string[];
  pocket: Pocket[];
  campaigns: Campaign[];
  openHouses: { id: string; address: string; when: string; virtual?: boolean }[];
  landingPages: LandingPage[];
  sites: { id: string; name: string }[];
  profile: Profile;
  settings: SettingsForm;
  advanced: AdvancedForm;
  notifications: Record<string, NotifyPref>;
  integrations: Record<string, boolean>;
  customLinks: { id: string; label: string; url: string }[];
  behavioral: Record<string, boolean>;
  plan: "agent" | "team";
  requests: Record<string, "awaiting" | "acted" | "dismissed">;
  savedSearches: Record<string, string[]>;
  info: Record<string, Record<string, string>>;
  buyerMatches: Record<string, boolean>;
  customFilters: string[];
  leadTracks: Record<string, { id: string; name: string; cancelled?: boolean; status?: "active" | "paused" | "stopped" }[]>;
  leadSubs: Record<string, { email: boolean; text: boolean; alerts: boolean; favorite: boolean; ai: boolean; property: boolean; signIn: boolean }>;
  verify: Record<string, "verified" | "unlocked" | "locked">;
  dataVersion: number;
};

const PROFILE: Profile = {
  email: "agent@example.com",
  cell: "(604) 363-7858",
  home: "",
  office: "(604) 363-7858",
  first: "Kayla",
  last: "Gerak",
  title: "Realtor",
  license: "",
  loan: "",
  bio: "Archibald Real Estate Group — Greater Vancouver homes.",
  subdomain: "casey",
  facebook: "https://www.facebook.com/caseyarchibaldvancouverrealtor",
  google: "",
  pinterest: "",
  twitter: "",
  instagram: "https://www.instagram.com/caseyarchibald",
  youtube: "https://www.youtube.com/@caseyarchibaldvancouverrealtor",
  linkedin: "https://www.linkedin.com/in/casey-archibald-06836730",
  signature: "Kayla Gerak · Archibald Real Estate Group · (604) 363-7858",
  photoName: "",
};

const SETTINGS: SettingsForm = {
  leadTextAlerts: "Enabled",
  plainText: "No",
  chat: "Enabled",
  contactInfo: "Yes",
  leadSummary: "No",
  summaryOften: "Daily",
  landing: "Launchpad",
  usageReport: "Off",
  viewReport: "Off",
  viewCount: "5",
  viewNotes: "Off",
};

export const ADVANCED: AdvancedForm = {
  timeZone: "America/Vancouver",
  duplicates: "Merge",
  defaultPipeline: "New Lead",
  forwardEmail: "",
  status: "Active",
  userLevel: "Broker",
  dialerSummary: "Enabled",
  featured: "No",
  featuredOrder: "",
  blogging: "No",
  licenseNumber: "",
  leadAlertCc: "",
  listingAlertCc: "",
  companyName: "",
  canadawestId: "",
  assignedPond: "--None--",
  birthdate: "",
};

export const NOTIFY_GROUPS: { title: string; items: { id: string; description: string; channels?: ("cinc" | "email" | "text")[] }[] }[] = [
  {
    title: "ESSENTIAL ALERTS",
    items: [
      { id: "New Leads", description: "Notification when a new lead is assigned to you." },
      { id: "Reminders", description: "Notification when a reminder is due." },
      { id: "New Note", description: "Notification when a teammate adds a note on your lead." },
      { id: "Request Showing", description: "Notification when a lead requests a showing." },
      { id: "New Task", description: "Notification when a task is assigned to you." },
    ],
  },
  {
    title: "LEAD ALERTS",
    items: [
      { id: "Contact Change Alert", description: "When a lead updates their phone or email." },
      { id: "High Property View", description: "When a lead views several listings in a short time." },
      { id: "Lead Login Alert", description: "When a lead signs in to the site." },
      { id: "Unsubscribed Alert", description: "A notification to alert you to the fact that a lead has unsubscribed from communications." },
      { id: "Inquiry", description: "When a lead sends a property inquiry." },
      { id: "Existing Lead Home Value Request", description: "When an existing lead asks for a home value." },
    ],
  },
  {
    title: "AGENT ALERTS",
    items: [
      { id: "Lead Reassign", description: "When a lead is reassigned to you." },
      { id: "Appointment Request", description: "When a lead requests an appointment." },
      { id: "Direct Mail Activity", description: "When a lead scans a direct-mail piece." },
    ],
  },
  {
    title: "AI ALERTS",
    items: [
      { id: "AI Disposition Conversation Alert", description: "Notification when a Lead is AI Agent Ready.", channels: ["cinc", "email", "text"] },
      { id: "AI Interested Lead", description: "Notification when AI is conversing with an interested lead.", channels: ["cinc", "email", "text"] },
    ],
  },
  {
    title: "COMMUNICATION ALERTS",
    items: [
      { id: "Mass Action Confirmation", description: "", channels: ["email", "text"] },
      { id: "Mass Email Confirmation", description: "", channels: ["email", "text"] },
      { id: "Mass Text Confirmation", description: "", channels: ["email", "text"] },
      { id: "Chat", description: "", channels: ["cinc", "email", "text"] },
      { id: "Text", description: "New Text Message Notification.", channels: ["cinc"] },
    ],
  },
  {
    title: "BEHAVIORAL MESSAGE ALERTS",
    items: [
      { id: "Lead Viewed Same Property", description: "3 times within 5 days", channels: ["email", "text"] },
      { id: "Lead Viewed Any Property", description: "10 times within 7 days", channels: ["email", "text"] },
      { id: "Lead Updated CellPhone", description: "", channels: ["email", "text"] },
      { id: "Lead Property Inquiry", description: "", channels: ["email", "text"] },
      { id: "Lead Logs In", description: "not logged in 30 days", channels: ["email", "text"] },
      { id: "Lead Favorited Properties", description: "3 within 14 days", channels: ["email", "text"] },
      { id: "Lead Opened Email", description: "after 30 days inactivity", channels: ["email", "text"] },
      { id: "Sold Lead Activity", description: "after a year+", channels: ["email", "text"] },
      { id: "Contacted Lead Activity", description: "after 30+ days", channels: ["email", "text"] },
      { id: "Home Evaluation Submitted", description: "after 7+ days", channels: ["email", "text"] },
    ],
  },
];

function defaultNotify(): Record<string, NotifyPref> {
  const all: Record<string, NotifyPref> = {};
  for (const group of NOTIFY_GROUPS) {
    for (const item of group.items) {
      const emailOn = item.id === "New Leads" || item.id === "Inquiry" || item.id === "Existing Lead Home Value Request";
      all[item.id] = { cinc: item.id === "New Leads", email: emailOn, text: false };
    }
  }
  return all;
}

export const INTEGRATIONS = [
  "Flair",
  "Follow Up Boss",
  "Google",
  "Zapier",
  "CRM Connect",
  "Slack",
  "BrokerMint",
  "Zillow Tech Connect",
  "Zillow Contact API",
  "Dotloop",
  "Mojo",
  "ProLinc",
  "API Nation",
  "External Email Tracking",
];

const DATA_VERSION = 10;

function templateBody(name: string, text: boolean, index: number) {
  const texts = [
    `Hi, it's Casey Archibald. Just checking in about ${name}. Want me to send a couple of homes that fit? Reply STOP to opt out.`,
    `Casey at Archibald Real Estate Group here. ${name} is the note I saved for you. Call (604) 363-7858 if today is better. Reply STOP to opt out.`,
    `Quick text from Casey Archibald. I can walk through ${name} whenever you are free. Reply STOP to opt out.`,
    `Following up on ${name}. I am around this afternoon if you want a short call. Reply STOP to opt out.`,
    `Casey Archibald, Archibald Real Estate Group. ${name} is still on my list for you. Reply STOP to opt out.`,
  ];
  const emails = [
    `Hello,\n\nI wanted to send a proper note about ${name}.\n\nIf you tell me the neighbourhood and price range, I will pull a short list.\n\nCasey Archibald\n(604) 363-7858`,
    `Hi,\n\n${name} usually means it is time for a quick market check.\n\nReply with the address and I will look at recent sales nearby.\n\nCasey Archibald\nArchibald Real Estate Group`,
    `Hello,\n\nThis is the ${name} message from our office.\n\nYou can book a time at (604) 363-7858 or just reply to this email.\n\nCasey`,
    `Hi,\n\nI am writing about ${name}.\n\nThe useful next step is a 10-minute call so I am not guessing at what you need.\n\nCasey Archibald\n300 - 1195 W Broadway, Vancouver`,
    `Hello,\n\n${name} is ready when you are.\n\nI will keep this short: tell me if you are buying, selling, or just watching the market.\n\nCasey Archibald`,
  ];
  return (text ? texts : emails)[index % 5];
}

function buildTemplates(): Template[] {
  const rows: Template[] = [];
  for (const [group, names] of Object.entries(TEMPLATE_GROUPS)) {
    names.forEach((name, index) => {
      const text = /text|sms/i.test(name);
      rows.push({
        id: `tpl-${group.slice(0, 3).toLowerCase()}-${index + 1}`,
        group,
        name,
        type: text ? "Text" : "Email",
        createdBy: group === "CINC Templates" ? "CINC" : "Kayla Gerak",
        edited: "10-30-2026",
        body: templateBody(name, text, index),
      });
    });
  }
  return rows;
}

function buildMail(): Mail[] {
  return [
    { id: "mail-1", folder: "inbox", kind: "email", from: "Office", to: "agent", subject: "Mailbox ready", body: "Your office mailbox is ready for sample messages.", at: "Dec 29, 2026", unread: true },
    { id: "mail-2", folder: "inbox", kind: "text", from: "System", to: "agent", subject: "Text", body: "A text thread was logged in the office.", at: "Dec 28, 2026", unread: false },
    { id: "mail-3", folder: "inbox", kind: "email", from: "Alerts", to: "agent", subject: "Saved search", body: "A saved search finished with no new matches.", at: "Dec 27, 2026", unread: false },
    { id: "mail-4", folder: "inbox", kind: "email", from: "Office", to: "agent", subject: "Reminder", body: "One office reminder is still open.", at: "Dec 26, 2026", unread: true },
  ];
}

const DEFAULT: SpaState = {
  pipeline: {},
  labels: { "crm-1": ["H"], "crm-2": ["N", "B"], "crm-5": ["R"] },
  stars: {},
  assigned: {},
  leadType: {},
  trashed: [],
  alertFreq: {},
  signInAlert: {},
  notes: {
    "crm-1": [{ id: "note-pin", body: "Already in contact with an agent.", at: "10/18/2026 at 2:10 PM" }],
  },
  reminders: [
    {
      id: "rem-1",
      leadId: "crm-1",
      title: "Call about the Kitchener inquiry",
      due: "Oct 20, 2026",
      done: false,
      day: "DAY 1 (CALL)",
      leadName: "Morgan Ellis",
    },
    {
      id: "rem-today",
      leadId: "crm-1",
      title: "Follow up on today's showing",
      due: "Dec 29, 2026 at 9:58 AM",
      done: false,
      day: "CALL",
      leadName: "Morgan Ellis",
    },
  ],
  appointments: [],
  calls: [],
  deals: [],
  mail: buildMail(),
  templates: buildTemplates(),
  groups: ["Uncategorized", "Shared Templates", "CINC Templates"],
  tracks: [],
  hiddenTracks: [],
  pocket: [],
  campaigns: [],
  openHouses: [],
  landingPages: [
    { id: "lp-b1", name: "Buyer Guide", category: "buyers", url: "/info/buyer-guide", active: false },
    { id: "lp-s1", name: "Get More Money When You Sell", category: "sellers", url: "/info/get-more-money", active: true },
    { id: "lp-s2", name: "What's My Home Worth", category: "sellers", url: "/info/home-worth", active: false },
    { id: "lp-s3", name: "Seller Checklist", category: "sellers", url: "/info/seller-checklist", active: true },
    { id: "lp-s4", name: "Market Update", category: "sellers", url: "/info/market-update", active: false },
    { id: "lp-c1", name: "Contact the Team", category: "contact", url: "/info/contact", active: true },
    { id: "lp-c2", name: "Book a Call", category: "contact", url: "/info/book-a-call", active: false },
    { id: "lp-c3", name: "Office Hours", category: "contact", url: "/info/office-hours", active: false },
    { id: "lp-c4", name: "About the Team", category: "contact", url: "/info/team", active: true },
    { id: "lp-c5", name: "Careers", category: "contact", url: "/info/careers", active: false },
    { id: "lp-c6", name: "Newsletter", category: "contact", url: "/info/newsletter", active: false },
  ],
  sites: [],
  profile: PROFILE,
  settings: SETTINGS,
  advanced: ADVANCED,
  notifications: defaultNotify(),
  integrations: {},
  customLinks: [],
  behavioral: {},
  plan: "agent",
  requests: {},
  savedSearches: {},
  info: {},
  buyerMatches: {},
  customFilters: [],
  leadTracks: {},
  leadSubs: {},
  verify: {},
  dataVersion: DATA_VERSION,
};

function cleanNotes(notes: SpaState["notes"]): SpaState["notes"] {
  const next: SpaState["notes"] = {};
  for (const [id, list] of Object.entries(notes || {})) {
    next[id] = (list || [])
      .filter((note) => !/QA Test note 1124/i.test(note.body || ""))
      .map((note) => ({ ...note, body: (note.body || "").replace(/^(?:Call|General|Email|Other):\s+/, "") }));
  }
  return next;
}

function load(raw: string | null): SpaState {
  if (!raw) return DEFAULT;
  try {
    const parsed = JSON.parse(raw) as Partial<SpaState>;
    const fresh = parsed.dataVersion !== DATA_VERSION;
    return {
      ...DEFAULT,
      ...parsed,
      profile: fresh ? DEFAULT.profile : { ...DEFAULT.profile, ...parsed.profile },
      settings: fresh ? DEFAULT.settings : { ...DEFAULT.settings, ...parsed.settings },
      advanced: fresh ? DEFAULT.advanced : { ...DEFAULT.advanced, ...parsed.advanced },
      notifications: fresh ? DEFAULT.notifications : { ...DEFAULT.notifications, ...parsed.notifications },
      behavioral: fresh ? DEFAULT.behavioral : { ...DEFAULT.behavioral, ...parsed.behavioral },
      labels: { ...DEFAULT.labels, ...parsed.labels },
      stars: { ...DEFAULT.stars, ...(parsed.stars ?? {}) },
      mail: fresh ? DEFAULT.mail : parsed.mail ?? DEFAULT.mail,
      templates: fresh ? DEFAULT.templates : parsed.templates ?? DEFAULT.templates,
      groups: (fresh ? DEFAULT.groups : parsed.groups ?? DEFAULT.groups).filter((name) => !/QA 1125/i.test(name)),
      campaigns: fresh ? DEFAULT.campaigns : parsed.campaigns ?? DEFAULT.campaigns,
      customFilters: (parsed.customFilters ?? []).filter((name) => !/QA 1125|QA 1215/i.test(name)),
      pocket: (parsed.pocket ?? []).filter((item) => !/QA 1125/i.test(item.address || "")),
      landingPages: (() => {
        const saved = (fresh ? DEFAULT.landingPages : parsed.landingPages ?? DEFAULT.landingPages).filter((page) => !/QA 1125/i.test(page.name || ""));
        const urls = new Set(saved.map((page) => page.url));
        return [...saved, ...DEFAULT.landingPages.filter((page) => !urls.has(page.url))];
      })(),
      notes: cleanNotes(fresh ? DEFAULT.notes : { ...DEFAULT.notes, ...parsed.notes }),
      reminders: (() => {
        const saved = fresh ? DEFAULT.reminders : parsed.reminders ?? DEFAULT.reminders;
        const ids = new Set(saved.map((item) => item.id));
        return [...saved, ...DEFAULT.reminders.filter((item) => !ids.has(item.id))];
      })(),
      appointments: (parsed.appointments ?? []).filter((item) => !/qa audit appt/i.test(item.title || "") && !/^QA Test Event$/i.test(item.title || "")),
      deals: parsed.deals ?? [],
      leadTracks: parsed.leadTracks ?? {},
      leadSubs: parsed.leadSubs ?? {},
      verify: parsed.verify ?? {},
      dataVersion: DATA_VERSION,
    };
  } catch {
    return DEFAULT;
  }
}

type Ctx = {
  ready: boolean;
  state: SpaState;
  patch: (partial: Partial<SpaState>) => void;
  update: (fn: (state: SpaState) => SpaState) => void;
  flushCrm: () => Promise<void>;
};

const CincStoreContext = createContext<Ctx | null>(null);
const MIGRATE_KEY = "gvhs-cinc-spa-migrated";

function migrationDone(userId?: string) {
  if (typeof localStorage === "undefined") return false;
  if (userId && localStorage.getItem(`${MIGRATE_KEY}:${userId}`) === "1") return true;
  if (localStorage.getItem(MIGRATE_KEY) === "1") return true;
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(`${MIGRATE_KEY}:`) && localStorage.getItem(key) === "1") return true;
  }
  return false;
}

function markMigrated(userId?: string) {
  localStorage.setItem(MIGRATE_KEY, "1");
  if (userId) localStorage.setItem(`${MIGRATE_KEY}:${userId}`, "1");
}

function applyCrm(state: SpaState, crm: OfficeCrm): SpaState {
  return {
    ...state,
    notes: crm.notes as SpaState["notes"],
    reminders: crm.reminders as SpaState["reminders"],
    appointments: crm.appointments as SpaState["appointments"],
    deals: crm.deals as SpaState["deals"],
    trashed: crm.trashed,
    pipeline: crm.pipeline,
    labels: crm.labels,
    stars: crm.stars,
    assigned: crm.assigned,
    leadType: crm.leadType,
    alertFreq: crm.alertFreq,
    signInAlert: crm.signInAlert,
    info: crm.info,
    leadTracks: crm.leadTracks as SpaState["leadTracks"],
  };
}

function persistLocal(state: SpaState, migrated: boolean) {
  if (!migrated) {
    localStorage.setItem(KEY, JSON.stringify(state));
    return;
  }
  localStorage.setItem(KEY, JSON.stringify({
    ...state,
    notes: {},
    reminders: [],
    appointments: [],
    deals: [],
    trashed: [],
    pipeline: {},
    labels: {},
    stars: {},
    assigned: {},
    leadType: {},
    alertFreq: {},
    signInAlert: {},
    info: {},
    leadTracks: {},
  }));
}

export function CincStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SpaState>(DEFAULT);
  const [ready, setReady] = useState(false);
  const ack = useRef<OfficeCrm>(EMPTY_CRM);
  const migrated = useRef(false);
  const synced = useRef(false);
  const stateRef = useRef(state);
  const saveTimer = useRef(0);
  const inflight = useRef(Promise.resolve());
  stateRef.current = state;

  const persistCrm = useCallback(async (keepalive = false) => {
    if (!synced.current) return;
    const outgoing = stampCrmChanges(ack.current, crmSlice(stateRef.current));
    const response = await fetch("/api/office/crm", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ crm: outgoing }),
      keepalive,
    }).catch(() => null);
    if (!response?.ok) return;
    const data = (await response.json().catch(() => null)) as { crm?: OfficeCrm } | null;
    if (!data?.crm) return;
    const saved = sanitizeCrm(data.crm);
    ack.current = saved;
    if (keepalive) return;
    setState((current) => {
      const next = applyCrm(current, applyCrmWrite(saved, stampCrmChanges(saved, crmSlice(current))));
      return JSON.stringify(crmSlice(current)) === JSON.stringify(crmSlice(next)) ? current : next;
    });
  }, []);

  const flushCrm = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    inflight.current = inflight.current.then(() => persistCrm(false)).catch(() => undefined);
    return inflight.current;
  }, [persistCrm]);

  useEffect(() => {
    const local = load(localStorage.getItem(KEY));
    const already = migrationDone();
    migrated.current = already;
    setState(already ? applyCrm(local, EMPTY_CRM) : local);
    void Promise.all([
      fetch("/api/office/me", { cache: "no-store" }).then(async (response) => {
        const data = (await response.json().catch(() => null)) as { user?: { id?: string } } | null;
        return data?.user?.id ?? "";
      }).catch(() => ""),
      fetch("/api/office/crm", { cache: "no-store" }).then(async (response) => {
        const data = (await response.json().catch(() => null)) as { crm?: OfficeCrm } | null;
        return response.ok ? data?.crm : null;
      }).catch(() => null),
    ]).then(async ([id, server]) => {
      if (!server) {
        setReady(true);
        return;
      }
      synced.current = true;
      const done = migrationDone(id);
      migrated.current = done;
      const next = loadCrm(server, crmSlice(local), done);
      ack.current = sanitizeCrm(next);
      setState((current) => applyCrm(current, next));
      if (!done) {
        const saved = await fetch("/api/office/crm", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ crm: next, migrate: true }),
        }).then(async (response) => {
          const data = (await response.json().catch(() => null)) as { crm?: OfficeCrm } | null;
          return data?.crm ? sanitizeCrm(data.crm) : next;
        }).catch(() => next);
        ack.current = saved;
        setState((current) => applyCrm(current, saved));
        markMigrated(id);
        migrated.current = true;
      } else {
        markMigrated(id);
      }
      persistLocal(applyCrm(local, next), true);
      setReady(true);
    }).catch(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    persistLocal(state, migrated.current);
    if (!synced.current) return;
    saveTimer.current = window.setTimeout(() => {
      inflight.current = inflight.current.then(() => persistCrm(false)).catch(() => undefined);
    }, 120);
    return () => window.clearTimeout(saveTimer.current);
  }, [ready, state, persistCrm]);

  useEffect(() => {
    const flush = () => {
      window.clearTimeout(saveTimer.current);
      void persistCrm(true);
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [persistCrm]);

  const patch = useCallback((partial: Partial<SpaState>) => {
    const next = { ...stateRef.current, ...partial };
    stateRef.current = next;
    setState(next);
  }, []);

  const update = useCallback((fn: (state: SpaState) => SpaState) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
    if (!synced.current) return;
    window.clearTimeout(saveTimer.current);
    inflight.current = inflight.current.then(() => persistCrm(false)).catch(() => undefined);
  }, [persistCrm]);

  const value = useMemo(() => ({ ready, state, patch, update, flushCrm }), [ready, state, patch, update, flushCrm]);
  return <CincStoreContext.Provider value={value}>{children}</CincStoreContext.Provider>;
}

export function useCinc() {
  const ctx = useContext(CincStoreContext);
  if (!ctx) throw new Error("useCinc must be used within CincStoreProvider");
  return ctx;
}

export function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function nowLabel() {
  return new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
