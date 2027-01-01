import assert from "node:assert/strict";
import test from "node:test";
import { applyCrmWrite, loadCrm, mergeCrm, pruneCrmToLeads, sanitizeCrm, stampCrmChanges } from "./office-crm.ts";

const lead = "lead-cb20";

function seeded() {
  return sanitizeCrm({
    notes: { [lead]: [{ id: "note-cb20", body: "CB20 note", at: "Dec 30" }] },
    reminders: [{ id: "rem-cb20", leadId: lead, title: "CB20 reminder", due: "2026-12-31" }],
    appointments: [{ id: "appt-cb20", leadId: lead, title: "CB20 appointment", when: "2026-12-31T10:00" }],
    deals: [{ id: "deal-cb20", client: "CB20 Client", address: "CB20 Street" }],
    trashed: [lead],
    pipeline: { [lead]: "Contacted" },
    labels: { [lead]: ["CB20"] },
    assigned: { [lead]: { agent: "Casey", partner: "", listing: "" } },
    leadType: { [lead]: "Buyer" },
    stamps: {
      notes: { "note-cb20": 10 },
      reminders: { "rem-cb20": 10 },
      appointments: { "appt-cb20": 10 },
      deals: { "deal-cb20": 10 },
      trashed: { [lead]: 10 },
      pipeline: { [lead]: 10 },
      labels: { [lead]: 10 },
      assigned: { [lead]: 10 },
      leadType: { [lead]: 10 },
    },
  });
}

test("a note, reminder, appointment, and deal survive a fresh session merge", () => {
  const created = seeded();
  const fresh = mergeCrm(created, {});
  assert.equal(fresh.notes[lead]?.[0]?.body, "CB20 note");
  assert.equal(fresh.reminders[0]?.title, "CB20 reminder");
  assert.equal(fresh.appointments[0]?.title, "CB20 appointment");
  assert.equal(fresh.deals[0]?.client, "CB20 Client");
  assert.deepEqual(fresh.trashed, [lead]);
  assert.equal(fresh.pipeline[lead], "Contacted");
  assert.deepEqual(fresh.labels[lead], ["CB20"]);
});

test("delete removes the saved records and a later load stays empty", () => {
  const saved = seeded();
  const deleted = sanitizeCrm({
    ...saved,
    notes: { [lead]: [] },
    reminders: [],
    appointments: [],
    deals: [],
    trashed: [],
  });
  const reloaded = mergeCrm(deleted, {});
  assert.deepEqual(reloaded.notes[lead], []);
  assert.equal(reloaded.reminders.length, 0);
  assert.equal(reloaded.appointments.length, 0);
  assert.equal(reloaded.deals.length, 0);
  assert.deepEqual(reloaded.trashed, []);
});

test("first load keeps local records that the server does not have yet", () => {
  const merged = mergeCrm(
    { notes: {}, reminders: [], appointments: [], deals: [] },
    { notes: { [lead]: [{ id: "note-local", body: "CB20 local", at: "Dec 30" }] }, reminders: [{ id: "rem-local", leadId: lead, title: "CB20 local reminder", due: "2026-12-31" }] },
  );
  assert.equal(merged.notes[lead]?.[0]?.body, "CB20 local");
  assert.equal(merged.reminders[0]?.id, "rem-local");
});

test("after migration a reload uses the server and ignores the local copy", () => {
  const server = sanitizeCrm({ notes: {}, reminders: [], appointments: [], deals: [] });
  const local = seeded();
  const loaded = loadCrm(server, local, true);
  assert.equal(loaded.notes[lead], undefined);
  assert.equal(loaded.reminders.length, 0);
  assert.equal(loaded.appointments.length, 0);
  assert.equal(loaded.deals.length, 0);
});

function deletedByB(kind: "note" | "reminder" | "appointment" | "deal") {
  const server = seeded();
  const browserA = loadCrm(server, server, true);
  const next = {
    ...server,
    notes: kind === "note" ? { [lead]: [] } : server.notes,
    reminders: kind === "reminder" ? [] : server.reminders,
    appointments: kind === "appointment" ? [] : server.appointments,
    deals: kind === "deal" ? [] : server.deals,
  };
  const saved = applyCrmWrite(server, stampCrmChanges(server, next, 20), 20);
  const browserAReload = loadCrm(saved, browserA, true);
  const staleSave = applyCrmWrite(saved, stampCrmChanges(browserA, browserA, 30), 30);
  return { saved, browserAReload, staleSave };
}

test("A loads, B deletes a note, A reloads, and the note stays deleted", () => {
  const { saved, browserAReload, staleSave } = deletedByB("note");
  assert.equal(saved.notes[lead]?.length ?? 0, 0);
  assert.equal(saved.tombstones["note-cb20"], 20);
  assert.equal(browserAReload.notes[lead]?.length ?? 0, 0);
  assert.equal(staleSave.notes[lead]?.length ?? 0, 0);
});

test("A loads, B deletes a reminder, A reloads, and the reminder stays deleted", () => {
  const { saved, browserAReload, staleSave } = deletedByB("reminder");
  assert.equal(saved.reminders.length, 0);
  assert.equal(browserAReload.reminders.length, 0);
  assert.equal(staleSave.reminders.length, 0);
});

test("A loads, B deletes an appointment, A reloads, and the appointment stays deleted", () => {
  const { saved, browserAReload, staleSave } = deletedByB("appointment");
  assert.equal(saved.appointments.length, 0);
  assert.equal(browserAReload.appointments.length, 0);
  assert.equal(staleSave.appointments.length, 0);
});

test("A loads, B deletes a deal, A reloads, and the deal stays deleted", () => {
  const { saved, browserAReload, staleSave } = deletedByB("deal");
  assert.equal(saved.deals.length, 0);
  assert.equal(browserAReload.deals.length, 0);
  assert.equal(staleSave.deals.length, 0);
});

test("a stale tab edit cannot recreate a deleted note or revert pipeline, labels, trash, assignment, or lead type", () => {
  const server = seeded();
  const browserA = loadCrm(server, server, true);
  const bNext = {
    ...server,
    notes: { [lead]: [] },
    trashed: [],
    pipeline: { [lead]: "Nurture" },
    labels: { [lead]: ["Hot"] },
    assigned: { [lead]: { agent: "Jordan", partner: "", listing: "" } },
    leadType: { [lead]: "Seller" },
  };
  const afterB = applyCrmWrite(server, stampCrmChanges(server, bNext, 40), 40);
  const staleEdit = stampCrmChanges(browserA, {
    ...browserA,
    notes: { [lead]: [{ id: "note-cb20", body: "CB20 stale edit", at: "Dec 30" }] },
  }, 50);
  const afterStale = applyCrmWrite(afterB, staleEdit, 50);
  assert.equal(afterStale.notes[lead]?.length ?? 0, 0);
  assert.equal(afterStale.tombstones["note-cb20"], 40);
  assert.deepEqual(afterStale.trashed, []);
  assert.equal(afterStale.pipeline[lead], "Nurture");
  assert.deepEqual(afterStale.labels[lead], ["Hot"]);
  assert.equal(afterStale.assigned[lead]?.agent, "Jordan");
  assert.equal(afterStale.leadType[lead], "Seller");
});

test("a deleted template stays deleted after reload and a stale save", () => {
  const server = sanitizeCrm({
    templates: [{ id: "tpl-qa", group: "Uncategorized", name: "Office Follow Up", type: "Email", createdBy: "Casey Archibald", edited: "01-01-2027", body: "Hello" }],
    templatesReady: true,
    stamps: { templates: { "tpl-qa": 10 } },
  });
  const browserA = loadCrm(server, server, true);
  const saved = applyCrmWrite(server, stampCrmChanges(server, { ...server, templates: [] }, 20), 20);
  const browserAReload = loadCrm(saved, browserA, true);
  const staleSave = applyCrmWrite(saved, stampCrmChanges(browserA, browserA, 30), 30);
  assert.equal(saved.templates.length, 0);
  assert.equal(saved.tombstones["tpl-qa"], 20);
  assert.equal(browserAReload.templates.length, 0);
  assert.equal(staleSave.templates.length, 0);
});

test("QA test templates are dropped from the office document", () => {
  const crm = sanitizeCrm({
    templates: [
      { id: "tpl-keep", group: "Uncategorized", name: "Day 12 - Email", type: "Email", createdBy: "Kayla Gerak", edited: "10-30-2026", body: "" },
      { id: "tpl-qa", group: "Uncategorized", name: "QA Audit Template", type: "Email", createdBy: "QA Audit", edited: "01-01-2027", body: "" },
    ],
    templatesReady: true,
  });
  assert.deepEqual(crm.templates.map((item) => item.id), ["tpl-keep"]);
});

test("prune removes leftover trash and pipeline for a purged lead", () => {
  const leftover = sanitizeCrm({
    trashed: ["lead-qa-cb20", "crm-1"],
    pipeline: { "lead-qa-cb20": "Contacted", "crm-1": "New" },
    labels: { "lead-qa-cb20": ["QA CB20 Reliability Test"] },
  });
  const pruned = pruneCrmToLeads(leftover, ["lead-live"]);
  assert.deepEqual(pruned.trashed, ["crm-1"]);
  assert.equal(pruned.pipeline["lead-qa-cb20"], undefined);
  assert.equal(pruned.pipeline["crm-1"], "New");
  assert.equal(pruned.labels["lead-qa-cb20"], undefined);
});
