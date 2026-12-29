import { currentActor } from "@/lib/office-actor";
import { readUserPhoto, saveUserPhoto } from "@/lib/office-live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  const photo = await readUserPhoto(id);
  if (!photo) {
    const avatar = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="46" fill="#ffffff" stroke="#d0d0d0" stroke-width="2"/><circle cx="48" cy="38" r="14" fill="none" stroke="#9aa0a6" stroke-width="3"/><path d="M22 80c5-16 14-24 26-24s21 8 26 24" fill="none" stroke="#9aa0a6" stroke-width="3"/></svg>`;
    return new Response(avatar, { headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=300" } });
  }
  return new Response(new Uint8Array(photo.bytes), { headers: { "content-type": photo.contentType, "cache-control": "private, max-age=60" } });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  if (!actor.database.connected) return Response.json({ ok: false, message: actor.database.message }, { status: 409 });
  const { id } = await context.params;
  if (actor.user.id !== id && !actor.canManageUsers) {
    return Response.json({ ok: false, message: "You can only change your own photo." }, { status: 403 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ ok: false, message: "Choose a photo." }, { status: 400 });
  try {
    await saveUserPhoto(id, file.type || "image/jpeg", Buffer.from(await file.arrayBuffer()));
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ ok: false, message: error instanceof Error ? error.message : "Could not store that photo." }, { status: 400 });
  }
}
