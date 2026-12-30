import assert from "node:assert/strict";
import test from "node:test";
import { mergeCrm, sanitizeCrm } from "./office-crm.ts";

test("a note, reminder, appointment, and deal survive a fresh session merge", () => {
  const created = sanitizeCrm({
    notes: { "lead-cb20": [{ id: "note-cb20", body: "CB20 note", at: "Dec 30" }] },
    reminders: [{ id: "rem-cb20", leadId: "lead-cb20", title: "CB20 reminder", due: "2026-12-31" }],
    appointments: [{ id: "appt-cb20", leadId: "lead-cb20", title: "CB20 appointment", when: "2026-12-31T10:00" }],
    deals: [{ id: "deal-cb20", client: "CB20 Client", address: "CB20 Street" }],
    trashed: ["lead-cb20"],
    pipeline: { "lead-cb20": "Contacted" },
    labels: { "lead-cb20": ["CB20"] },
  });
  const fresh = mergeCrm(created, {});
  assert.equal(fresh.notes["lead-cb20"]?.[0]?.body, "CB20 note");
  assert.equal(fresh.reminders[0]?.title, "CB20 reminder");
  assert.equal(fresh.appointments[0]?.title, "CB20 appointment");
  assert.equal(fresh.deals[0]?.client, "CB20 Client");
  assert.deepEqual(fresh.trashed, ["lead-cb20"]);
  assert.equal(fresh.pipeline["lead-cb20"], "Contacted");
  assert.deepEqual(fresh.labels["lead-cb20"], ["CB20"]);
});

test("delete removes the saved records and a later load stays empty", () => {
  const saved = sanitizeCrm({
    notes: { "lead-cb20": [{ id: "note-cb20", body: "CB20 note", at: "Dec 30" }] },
    reminders: [{ id: "rem-cb20", leadId: "lead-cb20", title: "CB20 reminder", due: "2026-12-31" }],
    appointments: [{ id: "appt-cb20", title: "CB20 appointment", when: "2026-12-31T10:00" }],
    deals: [{ id: "deal-cb20", client: "CB20 Client" }],
    trashed: ["lead-cb20"],
  });
  const deleted = sanitizeCrm({
    ...saved,
    notes: { "lead-cb20": [] },
    reminders: [],
    appointments: [],
    deals: [],
    trashed: [],
  });
  const reloaded = mergeCrm(deleted, {});
  assert.deepEqual(reloaded.notes["lead-cb20"], []);
  assert.equal(reloaded.reminders.length, 0);
  assert.equal(reloaded.appointments.length, 0);
  assert.equal(reloaded.deals.length, 0);
  assert.deepEqual(reloaded.trashed, []);
});

test("first load keeps local records that the server does not have yet", () => {
  const merged = mergeCrm(
    { notes: {}, reminders: [], appointments: [], deals: [] },
    { notes: { "lead-cb20": [{ id: "note-local", body: "CB20 local", at: "Dec 30" }] }, reminders: [{ id: "rem-local", leadId: "lead-cb20", title: "CB20 local reminder", due: "2026-12-31" }] },
  );
  assert.equal(merged.notes["lead-cb20"]?.[0]?.body, "CB20 local");
  assert.equal(merged.reminders[0]?.id, "rem-local");
});
