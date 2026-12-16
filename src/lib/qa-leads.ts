import { deleteAuditTestLeads, deleteLeadByEmail, officeDb } from "@/lib/leads-db";

const MARKER = "qa-leads-1127-once";

const QA_EMAILS = [
  "admin+qalead1127@caseyarchibald.com",
  "admin+qalead1127b@caseyarchibald.com",
  "admin+qalead1127c@caseyarchibald.com",
];

const MARKER_1214 = "qa-leads-1214-once";
const MARKER_PROBES = "qa-probes-once";

/** Delete probe rows once. Later startups see the marker and leave the lead table alone. */
export async function deleteAuditProbesOnce(): Promise<void> {
  const sql = await officeDb();
  if (!sql) return;
  const done = await sql<{ id: string }[]>`SELECT id FROM office_settings WHERE id = ${MARKER_PROBES} LIMIT 1`;
  if (done[0]) return;
  await deleteAuditTestLeads();
  await sql`
    INSERT INTO office_settings (id, document, updated_at)
    VALUES (${MARKER_PROBES}, ${sql.json({ once: true })}, now())
    ON CONFLICT (id) DO NOTHING
  `;
}

/** Delete the December 14 QA journey leads once, including their saved homes, notes, and alerts. */
export async function deleteQa1214LeadsOnce(): Promise<void> {
  const sql = await officeDb();
  if (!sql) return;
  const done = await sql<{ id: string }[]>`SELECT id FROM office_settings WHERE id = ${MARKER_1214} LIMIT 1`;
  if (done[0]) return;
  const rows = await sql<{ email: string }[]>`
    SELECT DISTINCT lower(email) AS email
    FROM captured_leads
    WHERE lower(email) LIKE 'admin+qalead1214%@caseyarchibald.com'
  `;
  let removed = 0;
  for (const row of rows) {
    const ids = await sql<{ id: string }[]>`SELECT id FROM captured_leads WHERE lower(email) = ${row.email}`;
    for (const lead of ids) {
      await sql`DELETE FROM office_lead_fields WHERE lead_id = ${lead.id}`;
    }
    removed += await deleteLeadByEmail(row.email);
  }
  await sql`
    INSERT INTO office_settings (id, document, updated_at)
    VALUES (${MARKER_1214}, ${sql.json({ removed })}, now())
    ON CONFLICT (id) DO NOTHING
  `;
  if (removed) console.log("[leads] removed QA 1214 test leads", removed);
}

/** Delete the November QA leads once. Later startups see the marker and leave the database alone. */
export async function deleteQaRetestLeadsOnce(): Promise<void> {
  const sql = await officeDb();
  if (!sql) return;
  const done = await sql<{ id: string }[]>`SELECT id FROM office_settings WHERE id = ${MARKER} LIMIT 1`;
  if (done[0]) return;
  let removed = 0;
  for (const email of QA_EMAILS) {
    removed += await deleteLeadByEmail(email);
  }
  await sql`
    INSERT INTO office_settings (id, document, updated_at)
    VALUES (${MARKER}, ${sql.json({ removed })}, now())
    ON CONFLICT (id) DO NOTHING
  `;
  if (removed) console.log("[leads] removed QA test leads", removed);
}
