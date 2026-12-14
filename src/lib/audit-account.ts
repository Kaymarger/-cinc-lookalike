import { isQaTestAgent } from "./lead-routing-pick";

export const AUDIT_EMAIL_DEFAULT = "audit@cinc-lookalike.local";

/** Email of the daily QA audit login. The password stays in AUDIT_PASSWORD. */
export function auditLoginEmail(): string {
  return (process.env.AUDIT_EMAIL?.trim() || AUDIT_EMAIL_DEFAULT).toLowerCase();
}

export function isAuditLoginUser(user: { email?: string | null }): boolean {
  const email = (user.email || "").trim().toLowerCase();
  return email.length > 0 && email === auditLoginEmail();
}

/**
 * Leftover QA test agents are deactivated. The audit login keeps the password
 * from AUDIT_PASSWORD and stays active so the daily audit can sign in.
 */
export function shouldRetireOfficeUser(user: {
  name?: string;
  firstName?: string;
  lastName?: string;
  bootstrap?: boolean;
  email?: string | null;
}): boolean {
  if (user.bootstrap) return false;
  if (isAuditLoginUser(user)) return false;
  return isQaTestAgent(user);
}
