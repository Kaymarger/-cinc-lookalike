export async function register() {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { ensureAuditAdmin } = await import("./lib/audit-user");
    const result = await ensureAuditAdmin();
    if (result === "ready") console.log("[audit] QA admin is ready");
    const { retireQaOfficeOnce } = await import("./lib/qa-office");
    await retireQaOfficeOnce();
    const { deleteQaRetestLeadsOnce, deleteQa1214LeadsOnce, deleteAuditProbesOnce } = await import("./lib/qa-leads");
    await deleteQaRetestLeadsOnce();
    await deleteQa1214LeadsOnce();
    await deleteAuditProbesOnce();
    const { ensureOfficeRoster } = await import("./lib/office-users");
    await ensureOfficeRoster();
  } catch (error) {
    console.error("[audit] seed failed", error instanceof Error ? error.name : "error");
  }
}
