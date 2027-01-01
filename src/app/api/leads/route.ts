import {
  attributionSummary,
  sanitizeAttribution,
  sanitizeLeadInput,
  type SanitizedLead,
} from "@/lib/lead-intake";
import { cookies } from "next/headers";
import { COOKIE_NAME, verifySession } from "@/lib/agent-auth";
import { databaseStatus, insertLead, leadsDatabaseConfigured, listLeads, type StoredLead } from "@/lib/leads-db";
import { resolveNewLeadAssignee } from "@/lib/lead-routing";
import { insertSearch, listSearchCriteriaForLeads } from "@/lib/lead-searches-db";
import { assignedAgentName, notifyAssignedAgent, sendWelcomeAndAlert } from "@/lib/notify-lead";
import { publicSavedSearch } from "@/lib/saved-search-alerts";
import { after } from "next/server";
import { preferredLeadName, WELCOME_SOURCES } from "@/lib/lead-match";
import { scheduleMetaLead } from "@/lib/meta-capi-send";
import { isTestLeadEmail } from "@/lib/test-lead";
import { currentActor } from "@/lib/office-actor";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hits = new Map<string, number[]>();

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((at) => now - at < 60_000);
  if (recent.length >= 8) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function activityTitle(source: string, notes = "") {
  if (notes.startsWith("Added by an agent") || notes.startsWith("Added by the office")) return "Added by the office";
  if (/contact inquiry/i.test(notes)) return "Contact inquiry";
  if (source === "registration" || source === "buyer_signup" || source === "seller_signup") return "Signed up for home search";
  if (source === "search_alert") return "Saved a search";
  if (source === "showing_request") return "Requested a showing";
  if (source === "ask_question") return "Asked about a home";
  if (source === "home_valuation" || /home estimate/i.test(notes)) return "Requested a home value";
  if (source === "general") return "Sent a message";
  return "Updated their record";
}

function leadActivities(lead: SanitizedLead | StoredLead) {
  const notes = lead.notes || "";
  const lines = notes.split("\n").map((line) => line.trim()).filter(Boolean);
  const sourceOf = (line: string) => line.split(" · ")[1] || lead.source;
  const rows = (lines.length ? lines : [""]).map((line, index) => ({
    id: `${lead.id}-n${index}`,
    at: /^\d{4}-\d{2}-\d{2}T/.test(line) ? line.slice(0, 16) : lead.createdAt,
    kind: lead.source === "registration" || lead.source === "buyer_signup" ? "signup" as const : "system" as const,
    title: activityTitle(sourceOf(line), line),
    body: line || undefined,
  }));
  return rows;
}

function publicLead(lead: SanitizedLead | StoredLead) {
  const summary =
    "activityBody" in lead && lead.activityBody
      ? lead.activityBody
      : [lead.notes, attributionSummary(lead.attribution)].filter(Boolean).join("\n");
  return {
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    smsOptIn: lead.smsOptIn,
    source: lead.source,
    intent: lead.intent,
    status: "status" in lead && ["new", "contacted", "showing", "nurture", "closed"].includes(String(lead.status)) ? lead.status : "new",
    propertyAddress: lead.propertyAddress,
    propertyId: lead.propertyId,
    searchLabel: lead.searchLabel,
    notes: lead.notes,
    consent: lead.consent,
    attribution: lead.attribution,
    assignedTo: lead.assignedTo,
    assignedUserId: "assignedUserId" in lead ? lead.assignedUserId : null,
    partnerName: "partnerName" in lead ? lead.partnerName : "Unassigned",
    partnerUserId: "partnerUserId" in lead ? lead.partnerUserId : null,
    listingAgent: "listingAgent" in lead ? lead.listingAgent : "Unassigned",
    trashed: "trashed" in lead ? Boolean(lead.trashed) : false,
    createdAt: lead.createdAt,
    updatedAt: lead.createdAt,
    activity: leadActivities(lead).map((item, index) => index === 0 ? { ...item, body: item.body || summary || undefined } : item),
  };
}

export async function GET() {
  const jar = await cookies();
  if (!(await verifySession(jar.get(COOKIE_NAME)?.value))) {
    return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  }
  const actor = await currentActor();
  if (!actor) {
    return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  }
  const database = actor.database.configured ? actor.database : await databaseStatus();
  if (!database.connected) {
    return Response.json({
      ok: true,
      configured: database.configured,
      database,
      viewer: actor.publicUser,
      seesAll: actor.seesAll,
      leads: [],
    });
  }
  try {
    const leads = await listLeads(2000, {
      role: actor.user.role,
      userId: actor.user.id,
      name: actor.user.name,
    });
    const searches = await listSearchCriteriaForLeads(leads.map((lead) => lead.id)).catch(() => ({} as Record<string, { city: string; minPrice: number | null; maxPrice: number | null; beds: number | null }[]>));
    return Response.json({
      ok: true,
      configured: true,
      database,
      viewer: actor.publicUser,
      seesAll: actor.seesAll,
      leads: leads.map((lead) => ({ ...publicLead(lead), searchCriteria: searches[lead.id] ?? [] })),
    });
  } catch (error) {
    console.error("[leads] read failed", error instanceof Error ? error.name : "error");
    return Response.json(
      {
        ok: false,
        configured: true,
        database: {
          connected: false,
          configured: true,
          message:
            "A database URL is set, but the office could not reach it. Check DATABASE_URL or POSTGRES_URL in Vercel, then redeploy.",
        },
        leads: [],
        message: "Leads are temporarily unavailable.",
      },
      { status: 503 }
    );
  }
}

function wantsHtml(request: Request) {
  const type = request.headers.get("content-type") || "";
  return type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data");
}

function htmlRedirect(request: Request, params: Record<string, string>, hash = "buyer") {
  const url = new URL("/start", request.url);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.hash = hash;
  return Response.redirect(url, 303);
}

function cookieAttribution(request: Request) {
  const header = request.headers.get("cookie") || "";
  const match = header.match(/(?:^|;\s*)gvhs_attr=([^;]*)/);
  if (!match?.[1]) return {};
  try {
    return sanitizeAttribution(JSON.parse(decodeURIComponent(match[1])));
  } catch {
    return {};
  }
}

function attributionFromReferer(request: Request) {
  const referer = request.headers.get("referer");
  if (!referer) return undefined;
  try {
    const url = new URL(referer);
    return sanitizeAttribution({
      utmSource: url.searchParams.get("utm_source") ?? undefined,
      utmMedium: url.searchParams.get("utm_medium") ?? undefined,
      utmCampaign: url.searchParams.get("utm_campaign") ?? undefined,
      utmTerm: url.searchParams.get("utm_term") ?? undefined,
      utmContent: url.searchParams.get("utm_content") ?? undefined,
      gclid: url.searchParams.get("gclid") ?? undefined,
      gbraid: url.searchParams.get("gbraid") ?? undefined,
      wbraid: url.searchParams.get("wbraid") ?? undefined,
      fbclid: url.searchParams.get("fbclid") ?? undefined,
      landingPath: `${url.pathname}${url.search}`,
      landingUrl: url.href,
    });
  } catch {
    return undefined;
  }
}

async function readPayload(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) return request.json();
  const form = await request.formData();
  const consent = form.get("consent");
  const agreed = consent === "on" || consent === "true";
  return {
    name: form.get("name"),
    email: form.get("email"),
    phone: form.get("phone"),
    source: form.get("source"),
    intent: form.get("intent"),
    propertyAddress: form.get("address"),
    notes: form.get("notes"),
    searchLabel: form.get("source") === "buyer_signup" ? form.get("notes") : undefined,
    consent: agreed,
    smsOptIn: agreed,
    website: form.get("website"),
    attribution: attributionFromReferer(request),
  };
}

export async function POST(request: Request) {
  const html = wantsHtml(request);
  const hash = "buyer";
  if (rateLimited(clientIp(request))) {
    const message = "Too many requests. Please wait a minute and try again.";
    if (html) return htmlRedirect(request, { error: "1" }, hash);
    return Response.json({ ok: false, message }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await readPayload(request);
  } catch {
    const message = "Enter your contact details to continue.";
    if (html) return htmlRedirect(request, { error: "1" }, hash);
    return Response.json({ ok: false, message }, { status: 400 });
  }

  const formHash =
    body && typeof body === "object" && "source" in body
      ? String((body as { source?: string }).source) === "seller_signup"
        ? "seller"
        : String((body as { source?: string }).source) === "home_valuation"
          ? "valuation"
          : "buyer"
      : hash;

  const parsed = sanitizeLeadInput(body, { assignedTo: assignedAgentName() });
  if (!parsed.ok) {
    if (parsed.message === "honeypot") {
      if (html) return htmlRedirect(request, { sent: "1" }, formHash);
      return Response.json({ ok: true, persisted: false, alerts: { email: "skipped", sms: "skipped" } });
    }
    if (html) return htmlRedirect(request, { error: "1" }, formHash);
    return Response.json({ ok: false, message: parsed.message }, { status: 400 });
  }

  const testLead = isTestLeadEmail(parsed.lead.email);
  const assignee = testLead ? { name: "Unassigned", userId: null } : await resolveNewLeadAssignee();
  const lead = {
    ...parsed.lead,
    assignedTo: assignee.name,
    attribution: sanitizeAttribution({
      ...attributionFromReferer(request),
      ...cookieAttribution(request),
      ...parsed.lead.attribution,
    }),
  };
  const alerts = testLead
    ? { email: "skipped" as const, sms: "skipped" as const }
    : { email: "queued" as const, sms: "queued" as const };
  if (!leadsDatabaseConfigured()) {
    if (html) return htmlRedirect(request, { sent: "1" }, formHash);
    return Response.json({
      ok: true,
      persisted: false,
      storage: "unconfigured",
      alerts,
      lead: publicLead(lead),
    });
  }

  try {
    const result = await insertLead({ ...lead, assignedUserId: assignee.userId });
    const saved = result.lead;
    const followUp = lead.source === "showing_request" || lead.source === "search_alert" || lead.source === "ask_question" || lead.source === "general" || lead.source === "photo_gate";
    const alertLead = {
      ...lead,
      id: saved.id,
      name: preferredLeadName(saved.name, lead.name, saved.email || lead.email),
      email: saved.email || lead.email,
      phone: lead.phone.trim() || saved.phone || "",
    };
    if (!testLead) {
      after(() => {
        if (!result.created || followUp) {
          void notifyAssignedAgent(alertLead, { activity: true }).catch(() => undefined);
          return;
        }
        void notifyAssignedAgent(alertLead).catch(() => undefined);
        if (WELCOME_SOURCES.has(lead.source)) void sendWelcomeAndAlert(alertLead).catch(() => undefined);
      });
      if (result.created && !followUp) scheduleMetaLead(request, { ...alertLead, id: saved.id });
    }
    if (!testLead && lead.source === "search_alert" && body && typeof body === "object") {
      const search = publicSavedSearch(
        lead.email,
        lead.searchLabel || "Saved search",
        (body as { savedSearch?: unknown }).savedSearch
      );
      if (search) {
        await insertSearch(saved.id, search).catch((error) => {
          console.error("[leads] saved search", error instanceof Error ? error.name : "error");
        });
      }
    }
    if (html) return htmlRedirect(request, { sent: "1" }, formHash);
    return Response.json({
      ok: true,
      persisted: true,
      existing: !result.created,
      storage: "postgres",
      alerts,
      lead: publicLead(saved),
    });
  } catch (error) {
    console.error("[leads] insert failed", error instanceof Error ? error.name : "error");
    const message = "We could not save your request just now. Please call (604) 363-7858.";
    if (html) return htmlRedirect(request, { error: "1" }, formHash);
    return Response.json(
      {
        ok: false,
        persisted: false,
        alerts,
        message,
      },
      { status: 503 }
    );
  }
}
