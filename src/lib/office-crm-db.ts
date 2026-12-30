import { listCapturedLeadIds, officeDb } from "@/lib/leads-db";
import { EMPTY_CRM, pruneCrmToLeads, sanitizeCrm, type OfficeCrm } from "@/lib/office-crm";

async function pruneLive(crm: OfficeCrm): Promise<OfficeCrm> {
  const ids = await listCapturedLeadIds().catch(() => null);
  if (!ids) return crm;
  return pruneCrmToLeads(crm, ids);
}

export async function readOfficeCrm(): Promise<OfficeCrm> {
  const sql = await officeDb();
  if (!sql) return EMPTY_CRM;
  const rows = await sql<{ document: unknown }[]>`SELECT document FROM office_settings WHERE id = 'crm'`;
  return pruneLive(sanitizeCrm(rows[0]?.document ?? {}));
}

export async function writeOfficeCrm(input: unknown): Promise<OfficeCrm> {
  const sql = await officeDb();
  if (!sql) throw new Error("database_unconfigured");
  const document = await pruneLive(sanitizeCrm(input));
  await sql`
    INSERT INTO office_settings (id, document, updated_at)
    VALUES ('crm', ${sql.json(JSON.parse(JSON.stringify(document)))}, now())
    ON CONFLICT (id) DO UPDATE SET document = EXCLUDED.document, updated_at = now()
  `;
  return document;
}
