/** Why a delete must be refused. Null means an explicit delete may proceed. */
export function officeUserDeleteRefusal(
  actorId: string,
  target: { id: string; role: string; active: boolean },
  otherActiveAdmins: number
): "self" | "last_admin" | null {
  if (!actorId || actorId === target.id) return "self";
  if (target.role === "admin" && target.active && otherActiveAdmins < 1) return "last_admin";
  return null;
}
