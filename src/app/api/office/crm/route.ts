import { currentActor } from "@/lib/office-actor";
import { applyCrmWrite, mergeCrm } from "@/lib/office-crm";
import { readOfficeCrm, writeOfficeCrm } from "@/lib/office-crm-db";
import { setCapturedLeadTrashed } from "@/lib/leads-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await currentActor();
  if (!actor) return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  if (!actor.database.connected) return Response.json({ ok: true, crm: null, database: actor.database });
  return Response.json({ ok: true, crm: await readOfficeCrm(), database: actor.database });
}

export async function PUT(request: Request) {
  const actor = await currentActor();
  if (!actor) return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  if (!actor.database.connected) return Response.json({ ok: false, message: actor.database.message }, { status: 409 });
  const body = (await request.json().catch(() => null)) as { crm?: unknown; migrate?: unknown } | null;
  if (!body || typeof body !== "object") return Response.json({ ok: false, message: "Nothing to save." }, { status: 400 });
  const current = await readOfficeCrm();
  const next = body.migrate ? mergeCrm(current, body.crm) : applyCrmWrite(current, body.crm ?? body);
  const saved = await writeOfficeCrm(next);
  const before = new Set(current.trashed);
  const after = new Set(saved.trashed);
  for (const id of after) {
    if (!before.has(id)) await setCapturedLeadTrashed(id, true).catch(() => false);
  }
  for (const id of before) {
    if (!after.has(id)) await setCapturedLeadTrashed(id, false).catch(() => false);
  }
  return Response.json({ ok: true, crm: saved });
}
