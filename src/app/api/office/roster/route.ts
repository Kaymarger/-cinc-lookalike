import { isQaTestAgent } from "@/lib/lead-routing-pick";
import { currentActor } from "@/lib/office-actor";
import { listUsers } from "@/lib/office-users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const actor = await currentActor();
  if (!actor) {
    return Response.json({ ok: false, message: "Sign in required." }, { status: 401 });
  }
  if (!actor.database.connected) {
    return Response.json({
      ok: true,
      users: [
        { id: "office-casey", name: "Casey Archibald", role: "admin", email: "office-owner@archibald.local" },
        { id: "pond-kayla", name: "Kayla's Pond", role: "isa", email: "kaylas.pond@archibald.local" },
      ],
      database: actor.database,
    });
  }
  const users = await listUsers();
  const visible = users
    .filter((user) => user.active && !isQaTestAgent(user) && (!user.routingHidden || user.role === "isa"))
    .map((user) => ({ id: user.id, name: user.name, role: user.role, email: user.email }));
  const names = new Set(visible.map((user) => user.name.toLowerCase()));
  if (!names.has("casey archibald")) visible.unshift({ id: "office-casey", name: "Casey Archibald", role: "admin", email: "office-owner@archibald.local" });
  if (!names.has("kayla's pond")) visible.push({ id: "pond-kayla", name: "Kayla's Pond", role: "isa", email: "kaylas.pond@archibald.local" });
  return Response.json({
    ok: true,
    database: actor.database,
    users: visible,
  });
}
