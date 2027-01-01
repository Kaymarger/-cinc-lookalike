import postgres from "postgres";
import {
  attributionSummary,
  firstTouchAttribution,
  type LeadAttribution,
  type LeadIntent,
  type SanitizedLead,
} from "@/lib/lead-intake";
import { propertyNotesFromText } from "@/lib/account-merge";
import { exactEmail, preferredLeadName } from "@/lib/lead-match";
import type { OfficeRole } from "@/lib/office-access";
import { seesAllLeads } from "@/lib/office-access";

export type StoredLead = SanitizedLead & {
  status: "new" | "contacted" | "showing" | "nurture" | "closed";
  activityBody: string;
  assignedUserId: string | null;
  partnerName: string;
  partnerUserId: string | null;
  listingAgent: string;
  trashed?: boolean;
};

type LeadRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  sms_opt_in: boolean;
  source: SanitizedLead["source"];
  intent: LeadIntent | null;
  status: string;
  property_address: string | null;
  property_id: string | null;
  search_label: string | null;
  notes: string;
  consent: boolean;
  consent_text: string | null;
  attribution: LeadAttribution | string | null;
  assigned_to: string | null;
  assigned_user_id: string | null;
  partner_user_id: string | null;
  partner_name: string | null;
  listing_agent: string | null;
  created_at: Date | string;
};

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS captured_leads (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  sms_opt_in boolean NOT NULL DEFAULT false,
  source text NOT NULL,
  intent text,
  status text NOT NULL DEFAULT 'new',
  property_address text,
  property_id text,
  search_label text,
  notes text NOT NULL DEFAULT '',
  consent boolean NOT NULL DEFAULT false,
  consent_text text,
  attribution jsonb NOT NULL DEFAULT '{}'::jsonb,
  assigned_to text,
  assigned_user_id text,
  partner_user_id text,
  partner_name text,
  listing_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `ALTER TABLE captured_leads ADD COLUMN IF NOT EXISTS assigned_user_id text`,
  `ALTER TABLE captured_leads ADD COLUMN IF NOT EXISTS partner_user_id text`,
  `ALTER TABLE captured_leads ADD COLUMN IF NOT EXISTS partner_name text`,
  `ALTER TABLE captured_leads ADD COLUMN IF NOT EXISTS listing_agent text`,
  `CREATE TABLE IF NOT EXISTS office_users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL,
  first_name text NOT NULL DEFAULT '',
  last_name text NOT NULL DEFAULT '',
  cell text NOT NULL DEFAULT '',
  home_phone text NOT NULL DEFAULT '',
  office_phone text NOT NULL DEFAULT '',
  title text NOT NULL DEFAULT '',
  license_number text NOT NULL DEFAULT '',
  loan_url text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  signature text NOT NULL DEFAULT '',
  subdomain text NOT NULL DEFAULT '',
  facebook text NOT NULL DEFAULT '',
  google text NOT NULL DEFAULT '',
  pinterest text NOT NULL DEFAULT '',
  twitter text NOT NULL DEFAULT '',
  instagram text NOT NULL DEFAULT '',
  youtube text NOT NULL DEFAULT '',
  linkedin text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  bootstrap boolean NOT NULL DEFAULT false,
  must_set_password boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `ALTER TABLE office_users ADD COLUMN IF NOT EXISTS must_set_password boolean NOT NULL DEFAULT false`,
  `ALTER TABLE office_users ADD COLUMN IF NOT EXISTS preferences jsonb NOT NULL DEFAULT '{}'::jsonb`,
  `ALTER TABLE office_users ADD COLUMN IF NOT EXISTS routing_hidden boolean NOT NULL DEFAULT false`,
  `ALTER TABLE office_users ADD COLUMN IF NOT EXISTS in_office boolean NOT NULL DEFAULT true`,
  `ALTER TABLE office_users ADD COLUMN IF NOT EXISTS pond_owner text NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS office_notifications (
  id text PRIMARY KEY,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS office_access_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  kind text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS office_access_tokens_user_idx ON office_access_tokens (user_id)`,
  `CREATE TABLE IF NOT EXISTS lead_routing (
  id text PRIMARY KEY,
  mode text NOT NULL,
  fixed_user_id text,
  pool_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  rr_cursor integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS lead_saved_searches (
  id text PRIMARY KEY,
  lead_id text NOT NULL,
  lead_email text NOT NULL,
  name text NOT NULL,
  city text NOT NULL DEFAULT '',
  min_price integer,
  max_price integer,
  beds integer,
  baths integer,
  property_type text NOT NULL DEFAULT '',
  frequency text NOT NULL DEFAULT 'Daily',
  criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `ALTER TABLE lead_saved_searches ADD COLUMN IF NOT EXISTS criteria jsonb NOT NULL DEFAULT '{}'::jsonb`,
  `ALTER TABLE lead_saved_searches ADD COLUMN IF NOT EXISTS last_alert_at timestamptz`,
  `CREATE INDEX IF NOT EXISTS lead_saved_searches_email_idx ON lead_saved_searches (lower(lead_email))`,
  `CREATE INDEX IF NOT EXISTS lead_saved_searches_lead_idx ON lead_saved_searches (lead_id)`,
  `CREATE TABLE IF NOT EXISTS ddf_listings (
  listing_key text PRIMARY KEY,
  listing_id text NOT NULL,
  list_price integer,
  address text NOT NULL,
  city text NOT NULL DEFAULT '',
  province text NOT NULL DEFAULT 'BC',
  postal_code text NOT NULL DEFAULT '',
  beds integer,
  baths numeric,
  sqft integer,
  property_type text NOT NULL DEFAULT '',
  public_remarks text NOT NULL DEFAULT '',
  brokerage_name text NOT NULL DEFAULT '',
  realtor_url text NOT NULL DEFAULT '',
  latitude double precision,
  longitude double precision,
  listed_at timestamptz,
  photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  modification_timestamp timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS ddf_listings_city_idx ON ddf_listings (lower(city))`,
  `CREATE INDEX IF NOT EXISTS ddf_listings_price_idx ON ddf_listings (list_price)`,
  `CREATE INDEX IF NOT EXISTS ddf_listings_listed_idx ON ddf_listings (listed_at DESC NULLS LAST)`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS neighbourhood text NOT NULL DEFAULT ''`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS virtual_tour_url text NOT NULL DEFAULT ''`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT ''`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS floor_plans jsonb NOT NULL DEFAULT '[]'::jsonb`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS open_houses jsonb NOT NULL DEFAULT '[]'::jsonb`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS details_synced boolean NOT NULL DEFAULT false`,
  `CREATE INDEX IF NOT EXISTS ddf_listings_neighbourhood_idx ON ddf_listings (lower(neighbourhood))`,
  `ALTER TABLE ddf_listings ADD COLUMN IF NOT EXISTS building_type text NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS ddf_sync_state (
  id text PRIMARY KEY,
  detail_url text,
  master_url text,
  master_generation integer NOT NULL DEFAULT 1,
  master_complete boolean NOT NULL DEFAULT false,
  listing_count integer NOT NULL DEFAULT 0,
  mode text NOT NULL DEFAULT '',
  last_error text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS ddf_master_keys (
  generation integer NOT NULL,
  listing_key text NOT NULL,
  PRIMARY KEY (generation, listing_key)
)`,
  `CREATE TABLE IF NOT EXISTS saved_search_alert_hits (
  search_id text NOT NULL,
  property_id text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (search_id, property_id)
)`,
  `CREATE TABLE IF NOT EXISTS autotracks (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  status text NOT NULL,
  document jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS autotrack_files (
  id text PRIMARY KEY,
  track_id text NOT NULL,
  step_id text NOT NULL,
  name text NOT NULL,
  content_type text NOT NULL,
  size_bytes integer NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS autotrack_files_step_idx ON autotrack_files (step_id)`,
  `CREATE TABLE IF NOT EXISTS autotrack_hidden (
  id text PRIMARY KEY
)`,
  `CREATE TABLE IF NOT EXISTS office_settings (
  id text PRIMARY KEY,
  document jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS office_vendors (
  id text PRIMARY KEY,
  name text NOT NULL,
  vendor_type text NOT NULL DEFAULT '',
  preferred boolean NOT NULL DEFAULT false,
  phone text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS office_user_photos (
  user_id text PRIMARY KEY,
  content_type text NOT NULL,
  bytes bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE TABLE IF NOT EXISTS office_sends (
  id text PRIMARY KEY,
  channel text NOT NULL,
  status text NOT NULL,
  provider text NOT NULL DEFAULT '',
  to_address text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  autotrack_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS office_sends_track_idx ON office_sends (autotrack_id)`,
  `CREATE TABLE IF NOT EXISTS office_send_events (
  id text PRIMARY KEY,
  send_id text NOT NULL,
  kind text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
)`,
  `CREATE INDEX IF NOT EXISTS office_send_events_send_idx ON office_send_events (send_id)`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS first_name text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS last_name text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS company text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS cell_phone text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS office_phone text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS email2 text NOT NULL DEFAULT ''`,
  `ALTER TABLE office_vendors ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS office_lead_fields (
  lead_id text PRIMARY KEY,
  document jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
)`,
];

const globalSql = globalThis as unknown as {
  __gvhsSql?: ReturnType<typeof postgres>;
  __gvhsSchema?: Promise<void>;
};

export function databaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ""
  ).trim();
}

export function leadsDatabaseConfigured(): boolean {
  return databaseUrl().length > 0;
}

export type DatabaseStatus = {
  connected: boolean;
  configured: boolean;
  message: string;
};

export async function databaseStatus(): Promise<DatabaseStatus> {
  if (!leadsDatabaseConfigured()) {
    return {
      connected: false,
      configured: false,
      message:
        "Database is not connected. In Vercel, open Storage, create a Neon database, then redeploy. The app uses DATABASE_URL or POSTGRES_URL.",
    };
  }
  try {
    await listLeads(1);
    return {
      connected: true,
      configured: true,
      message: "Database connected. New leads from the public site are saved here.",
    };
  } catch {
    console.error("[leads] database status check failed");
    return {
      connected: false,
      configured: true,
      message:
        "A database URL is set, but the office could not reach it. Check DATABASE_URL or POSTGRES_URL in Vercel, then redeploy.",
    };
  }
}

function client() {
  const url = databaseUrl();
  if (!url) return null;
  if (!globalSql.__gvhsSql) {
    const local = /localhost|127\.0\.0\.1/.test(url);
    globalSql.__gvhsSql = postgres(url, {
      ssl: local ? false : "require",
      max: 1,
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false,
    });
  }
  return globalSql.__gvhsSql;
}

async function ready() {
  const sql = client();
  if (!sql) return null;
  if (!globalSql.__gvhsSchema) {
    const pending = (async () => {
      for (const statement of SCHEMA_STATEMENTS) {
        await sql.unsafe(statement);
      }
    })();
    globalSql.__gvhsSchema = pending;
    pending.catch(() => {
      if (globalSql.__gvhsSchema === pending) globalSql.__gvhsSchema = undefined;
    });
  }
  await globalSql.__gvhsSchema;
  return sql;
}

export async function officeDb() {
  return ready();
}

function asAttribution(value: LeadAttribution | string | null): LeadAttribution {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as LeadAttribution;
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return value;
}

function iso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export function rowToStoredLead(row: LeadRow): StoredLead {
  const attribution = asAttribution(row.attribution);
  const createdAt = iso(row.created_at);
  const notes = row.notes ?? "";
  const summary = attributionSummary(attribution);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone ?? "",
    smsOptIn: Boolean(row.sms_opt_in),
    source: row.source,
    intent: row.intent ?? "inquiry",
    propertyAddress: row.property_address ?? undefined,
    propertyId: row.property_id ?? undefined,
    searchLabel: row.search_label ?? undefined,
    notes,
    consent: Boolean(row.consent),
    consentText: row.consent_text ?? undefined,
    attribution,
    assignedTo: row.assigned_to || "Casey Archibald",
    assignedUserId: row.assigned_user_id,
    partnerName: row.partner_name || "Unassigned",
    partnerUserId: row.partner_user_id,
    listingAgent: row.listing_agent || "Unassigned",
    createdAt,
    status: row.status === "contacted" || row.status === "showing" || row.status === "nurture" || row.status === "closed" ? row.status : "new",
    trashed: row.status === "trashed",
    activityBody: [notes, summary].filter(Boolean).join("\n"),
  };
}

export async function insertLead(
  lead: SanitizedLead & { assignedUserId?: string | null }
): Promise<{ lead: StoredLead; created: boolean }> {
  const sql = await ready();
  if (!sql) throw new Error("database_unconfigured");
  const email = exactEmail(lead.email);
  const existing = await sql<LeadRow[]>`
    SELECT * FROM captured_leads
    WHERE lower(btrim(email)) = ${email}
    ORDER BY created_at ASC
    LIMIT 1
  `;
  if (existing[0]) {
    const prior = existing[0];
    const line = [
      new Date().toISOString().slice(0, 16),
      lead.source,
      lead.propertyAddress,
      lead.searchLabel,
      lead.notes,
    ].filter(Boolean).join(" · ");
    const attribution = firstTouchAttribution(asAttribution(prior.attribution), lead.attribution);
    const rows = await sql<LeadRow[]>`
      UPDATE captured_leads SET
        name = ${preferredLeadName(prior.name, lead.name, email)},
        phone = CASE WHEN btrim(phone) = '' THEN ${lead.phone} ELSE phone END,
        search_label = CASE WHEN search_label IS NULL OR btrim(search_label) = '' THEN ${lead.searchLabel ?? ""} ELSE search_label END,
        property_address = CASE WHEN property_address IS NULL OR btrim(property_address) = '' THEN ${lead.propertyAddress ?? ""} ELSE property_address END,
        notes = CASE WHEN btrim(notes) = '' THEN ${line} ELSE notes || ${"\n" + line} END,
        attribution = ${sql.json(attribution)},
        updated_at = now()
      WHERE id = ${prior.id}
      RETURNING *
    `;
    if (!rows[0]) throw new Error("lead_update_failed");
    return { lead: rowToStoredLead(rows[0]), created: false };
  }
  const rows = await sql<LeadRow[]>`
    INSERT INTO captured_leads (
      id, name, email, phone, sms_opt_in, source, intent, status,
      property_address, property_id, search_label, notes, consent, consent_text,
      attribution, assigned_to, assigned_user_id, partner_name, listing_agent,
      created_at, updated_at
    ) VALUES (
      ${lead.id},
      ${lead.name},
      ${email},
      ${lead.phone},
      ${lead.smsOptIn},
      ${lead.source},
      ${lead.intent},
      'new',
      ${lead.propertyAddress ?? null},
      ${lead.propertyId ?? null},
      ${lead.searchLabel ?? null},
      ${lead.notes},
      ${lead.consent},
      ${lead.consentText ?? null},
      ${sql.json(lead.attribution)},
      ${lead.assignedTo},
      ${lead.assignedUserId ?? null},
      'Unassigned',
      'Unassigned',
      ${lead.createdAt},
      ${lead.createdAt}
    )
    ON CONFLICT (id) DO NOTHING
    RETURNING *
  `;
  if (rows[0]) return { lead: rowToStoredLead(rows[0]), created: true };
  const again = await sql<LeadRow[]>`SELECT * FROM captured_leads WHERE id = ${lead.id} LIMIT 1`;
  if (again[0] && exactEmail(again[0].email) === email) {
    return { lead: rowToStoredLead(again[0]), created: false };
  }
  const freshId = `lead-${crypto.randomUUID()}`;
  const fresh = await sql<LeadRow[]>`
    INSERT INTO captured_leads (
      id, name, email, phone, sms_opt_in, source, intent, status,
      property_address, property_id, search_label, notes, consent, consent_text,
      attribution, assigned_to, assigned_user_id, partner_name, listing_agent,
      created_at, updated_at
    ) VALUES (
      ${freshId},
      ${lead.name},
      ${email},
      ${lead.phone},
      ${lead.smsOptIn},
      ${lead.source},
      ${lead.intent},
      'new',
      ${lead.propertyAddress ?? null},
      ${lead.propertyId ?? null},
      ${lead.searchLabel ?? null},
      ${lead.notes},
      ${lead.consent},
      ${lead.consentText ?? null},
      ${sql.json(lead.attribution)},
      ${lead.assignedTo},
      ${lead.assignedUserId ?? null},
      'Unassigned',
      'Unassigned',
      ${lead.createdAt},
      ${lead.createdAt}
    )
    RETURNING *
  `;
  if (!fresh[0]) throw new Error("lead_insert_failed");
  return { lead: rowToStoredLead(fresh[0]), created: true };
}

export type LeadScope = {
  role: OfficeRole;
  userId: string;
  name: string;
};

export async function getLead(id: string): Promise<StoredLead | null> {
  const sql = await ready();
  if (!sql) return null;
  const rows = await sql<LeadRow[]>`
    SELECT * FROM captured_leads WHERE id = ${id} LIMIT 1
  `;
  return rows[0] ? rowToStoredLead(rows[0]) : null;
}

export async function deleteLeadByEmail(email: string): Promise<number> {
  const sql = await ready();
  if (!sql) return 0;
  const normalized = email.trim().toLowerCase();
  await sql`
    DELETE FROM saved_search_alert_hits
    WHERE search_id IN (
      SELECT id FROM lead_saved_searches WHERE lower(lead_email) = ${normalized}
    )
  `;
  await sql`DELETE FROM lead_saved_searches WHERE lower(lead_email) = ${normalized}`;
  await sql`
    DELETE FROM office_notifications
    WHERE position(${normalized} in lower(body)) > 0
       OR position(${normalized} in lower(title)) > 0
  `;
  const rows = await sql<{ id: string }[]>`
    DELETE FROM captured_leads WHERE lower(email) = ${normalized} RETURNING id
  `;
  return rows.length;
}

export async function readFavouriteIds(email: string): Promise<string[]> {
  const sql = await ready();
  if (!sql) return [];
  const rows = await sql<{ notes: string | null }[]>`
    SELECT notes FROM captured_leads WHERE lower(email) = ${email.trim().toLowerCase()} ORDER BY created_at DESC LIMIT 1
  `;
  const match = (rows[0]?.notes || "").match(/^Favourites: (.*)$/m);
  return match ? match[1].split(",").map((id) => id.trim()).filter(Boolean).slice(0, 40) : [];
}

export async function writeFavouriteIds(email: string, ids: string[]): Promise<boolean> {
  const sql = await ready();
  if (!sql) return false;
  const normalized = email.trim().toLowerCase();
  const rows = await sql<{ id: string; notes: string | null }[]>`
    SELECT id, notes FROM captured_leads WHERE lower(email) = ${normalized} ORDER BY created_at DESC LIMIT 1
  `;
  if (!rows[0]) return false;
  const line = `Favourites: ${ids.slice(0, 40).join(",")}`;
  const notes = rows[0].notes || "";
  const next = /^Favourites: .*$/m.test(notes) ? notes.replace(/^Favourites: .*$/m, line) : notes ? `${notes}\n${line}` : line;
  await sql`UPDATE captured_leads SET notes = ${next}, updated_at = now() WHERE id = ${rows[0].id}`;
  return true;
}

export async function listPropertyNotes(email: string): Promise<{ propertyId: string; address: string; body: string }[]> {
  const sql = await ready();
  if (!sql) return [];
  const rows = await sql<{ notes: string | null }[]>`
    SELECT notes FROM captured_leads WHERE lower(email) = ${email.trim().toLowerCase()} ORDER BY created_at DESC LIMIT 1
  `;
  return propertyNotesFromText(rows[0]?.notes || "");
}

export async function deleteAuditTestLeads(): Promise<void> {
  const sql = await officeDb();
  if (!sql) return;
  await sql`
    DELETE FROM captured_leads
    WHERE lower(email) LIKE 'qa-probe-%@example.com'
       OR name ILIKE 'QA Probe%'
  `;
}

export async function listCapturedLeadIds(): Promise<string[]> {
  const sql = await ready();
  if (!sql) return [];
  const rows = await sql<{ id: string }[]>`SELECT id FROM captured_leads`;
  return rows.map((row) => row.id);
}

export async function listLeads(limit = 500, scope?: LeadScope | null): Promise<StoredLead[]> {
  const sql = await ready();
  if (!sql) return [];
  const name = (scope?.name || "").trim().toLowerCase();
  const rows = !scope || seesAllLeads(scope.role)
    ? await sql<LeadRow[]>`
        SELECT * FROM captured_leads ORDER BY created_at DESC LIMIT ${limit}
      `
    : scope.role === "agent"
      ? await sql<LeadRow[]>`
          SELECT * FROM captured_leads
          WHERE assigned_user_id = ${scope.userId} OR lower(assigned_to) = ${name}
          ORDER BY created_at DESC LIMIT ${limit}
        `
      : scope.role === "isa"
        ? await sql<LeadRow[]>`
            SELECT * FROM captured_leads
            WHERE assigned_user_id = ${scope.userId}
              OR lower(assigned_to) = ${name}
              OR assigned_to IS NULL
              OR btrim(assigned_to) = ''
              OR lower(assigned_to) = 'unassigned'
            ORDER BY created_at DESC LIMIT ${limit}
          `
        : scope.role === "lender"
          ? await sql<LeadRow[]>`
              SELECT * FROM captured_leads
              WHERE partner_user_id = ${scope.userId} OR lower(partner_name) = ${name}
              ORDER BY created_at DESC LIMIT ${limit}
            `
          : [];
  return rows.map(rowToStoredLead);
}

export async function assignCapturedLead(
  id: string,
  assign: {
    agent: string;
    agentUserId: string | null;
    partner: string;
    partnerUserId: string | null;
    listing: string;
  }
): Promise<StoredLead | null> {
  const sql = await ready();
  if (!sql) return null;
  const rows = await sql<LeadRow[]>`
    UPDATE captured_leads
    SET assigned_to = ${assign.agent},
        assigned_user_id = ${assign.agentUserId},
        partner_name = ${assign.partner},
        partner_user_id = ${assign.partnerUserId},
        listing_agent = ${assign.listing},
        updated_at = now()
    WHERE id = ${id}
    RETURNING *
  `;
  return rows[0] ? rowToStoredLead(rows[0]) : null;
}

export async function setCapturedLeadTrashed(id: string, trashed: boolean): Promise<boolean> {
  const sql = await ready();
  if (!sql || !id) return false;
  const rows = trashed
    ? await sql<{ id: string }[]>`
        UPDATE captured_leads SET status = 'trashed', updated_at = now()
        WHERE id = ${id}
        RETURNING id
      `
    : await sql<{ id: string }[]>`
        UPDATE captured_leads SET status = CASE WHEN status = 'trashed' THEN 'new' ELSE status END, updated_at = now()
        WHERE id = ${id}
        RETURNING id
      `;
  return rows.length > 0;
}

export async function purgeTrashedQaAuditLeads(): Promise<number> {
  const sql = await ready();
  if (!sql) return 0;
  const rows = await sql<{ id: string }[]>`
    DELETE FROM captured_leads
    WHERE name ~* '^qa([[:space:]]|$)'
       OR email ~* '^qa[-+.]'
       OR email ILIKE '%+qa%'
    RETURNING id
  `;
  return rows.length;
}

export async function deleteCapturedLead(id: string): Promise<boolean> {
  const sql = await ready();
  if (!sql) return false;
  const rows = await sql<{ id: string }[]>`DELETE FROM captured_leads WHERE id = ${id} RETURNING id`;
  return rows.length > 0;
}

export async function appendPropertyNote(email: string, line: string): Promise<number> {
  const sql = await ready();
  if (!sql) return 0;
  const rows = await sql<{ id: string }[]>`
    UPDATE captured_leads
    SET notes = CASE WHEN btrim(notes) = '' THEN ${line} ELSE notes || ${"\n" + line} END,
        updated_at = now()
    WHERE lower(email) = ${email.toLowerCase()}
    RETURNING id
  `;
  return rows.length;
}

export async function setLeadEmailSubscription(email: string, subscribed: boolean): Promise<number> {
  const sql = await ready();
  if (!sql) return 0;
  if (!subscribed) return unsubscribeLeadEmail(email);
  const rows = await sql<{ id: string }[]>`
    UPDATE captured_leads
    SET notes = regexp_replace(notes, 'Unsubscribed from email and text\\.?', '', 'gi'),
        updated_at = now()
    WHERE lower(email) = ${email.toLowerCase()}
    RETURNING id
  `;
  return rows.length;
}

export async function unsubscribeLeadEmail(email: string): Promise<number> {
  const sql = await ready();
  if (!sql) return 0;
  const rows = await sql<{ id: string }[]>`
    UPDATE captured_leads
    SET sms_opt_in = false,
        notes = CASE
          WHEN notes ILIKE '%Unsubscribed%' THEN notes
          ELSE concat_ws(E'\n', NULLIF(notes, ''), 'Unsubscribed from email and text.')
        END,
        updated_at = now()
    WHERE lower(email) = ${email.toLowerCase()}
    RETURNING id
  `;
  return rows.length;
}
