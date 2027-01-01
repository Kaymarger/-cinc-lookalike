export type CrmNote = { id: string; body: string; at: string; kind?: string; pinned?: boolean; by?: string };
export type CrmReminder = { id: string; leadId: string; title: string; due: string; done?: boolean; [key: string]: unknown };
export type CrmAppointment = { id: string; title: string; when: string; leadId?: string; [key: string]: unknown };
export type CrmDeal = { id: string; client?: string; address?: string; [key: string]: unknown };
export type CrmTemplate = { id: string; group: string; name: string; type: "Email" | "Text"; createdBy: string; edited: string; body: string; audience?: string };

export type CrmStampMaps = {
  notes: Record<string, number>;
  reminders: Record<string, number>;
  appointments: Record<string, number>;
  deals: Record<string, number>;
  templates: Record<string, number>;
  trashed: Record<string, number>;
  pipeline: Record<string, number>;
  labels: Record<string, number>;
  stars: Record<string, number>;
  assigned: Record<string, number>;
  leadType: Record<string, number>;
  alertFreq: Record<string, number>;
  signInAlert: Record<string, number>;
  info: Record<string, number>;
  leadTracks: Record<string, number>;
};

export type OfficeCrm = {
  notes: Record<string, CrmNote[]>;
  reminders: CrmReminder[];
  appointments: CrmAppointment[];
  deals: CrmDeal[];
  templates: CrmTemplate[];
  templatesReady: boolean;
  trashed: string[];
  pipeline: Record<string, string>;
  labels: Record<string, string[]>;
  stars: Record<string, number>;
  assigned: Record<string, { agent: string; partner: string; listing: string }>;
  leadType: Record<string, string>;
  alertFreq: Record<string, string>;
  signInAlert: Record<string, boolean>;
  info: Record<string, Record<string, string>>;
  leadTracks: Record<string, { id: string; name: string; cancelled?: boolean; status?: string }[]>;
  tombstones: Record<string, number>;
  stamps: CrmStampMaps;
};

const EMPTY_STAMPS: CrmStampMaps = {
  notes: {},
  reminders: {},
  appointments: {},
  deals: {},
  templates: {},
  trashed: {},
  pipeline: {},
  labels: {},
  stars: {},
  assigned: {},
  leadType: {},
  alertFreq: {},
  signInAlert: {},
  info: {},
  leadTracks: {},
};

export const EMPTY_CRM: OfficeCrm = {
  notes: {},
  reminders: [],
  appointments: [],
  deals: [],
  templates: [],
  templatesReady: false,
  trashed: [],
  pipeline: {},
  labels: {},
  stars: {},
  assigned: {},
  leadType: {},
  alertFreq: {},
  signInAlert: {},
  info: {},
  leadTracks: {},
  tombstones: {},
  stamps: EMPTY_STAMPS,
};

const SAMPLE_LEAD = /^crm-/;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown, max = 400): string {
  return String(value ?? "").slice(0, max);
}

function stampMap(value: unknown): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [key, item] of Object.entries(record(value))) {
    const at = Number(item);
    if (key && Number.isFinite(at) && at > 0) next[key.slice(0, 80)] = at;
  }
  return next;
}

function sanitizeStamps(value: unknown): CrmStampMaps {
  const raw = record(value);
  return {
    notes: stampMap(raw.notes),
    reminders: stampMap(raw.reminders),
    appointments: stampMap(raw.appointments),
    deals: stampMap(raw.deals),
    templates: stampMap(raw.templates),
    trashed: stampMap(raw.trashed),
    pipeline: stampMap(raw.pipeline),
    labels: stampMap(raw.labels),
    stars: stampMap(raw.stars),
    assigned: stampMap(raw.assigned),
    leadType: stampMap(raw.leadType),
    alertFreq: stampMap(raw.alertFreq),
    signInAlert: stampMap(raw.signInAlert),
    info: stampMap(raw.info),
    leadTracks: stampMap(raw.leadTracks),
  };
}

function byId<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const next: T[] = [];
  for (const row of rows) {
    if (!row?.id || seen.has(row.id)) continue;
    seen.add(row.id);
    next.push(row);
  }
  return next;
}

function noteIds(notes: Record<string, CrmNote[]>): string[] {
  return Object.values(notes).flatMap((list) => list.map((note) => note.id));
}

function dropTombstoned(crm: OfficeCrm): OfficeCrm {
  const dead = crm.tombstones;
  const notes: Record<string, CrmNote[]> = {};
  for (const [leadId, list] of Object.entries(crm.notes)) {
    notes[leadId] = list.filter((note) => !dead[note.id]);
  }
  return {
    ...crm,
    notes,
    reminders: crm.reminders.filter((row) => !dead[row.id]),
    appointments: crm.appointments.filter((row) => !dead[row.id]),
    deals: crm.deals.filter((row) => !dead[row.id]),
    templates: crm.templates.filter((row) => !dead[row.id] && !/^qa\b/i.test(row.name)),
  };
}

export function sanitizeCrm(input: unknown): OfficeCrm {
  const raw = record(input);
  const notes: Record<string, CrmNote[]> = {};
  for (const [leadId, list] of Object.entries(record(raw.notes))) {
    if (!Array.isArray(list)) continue;
    notes[leadId.slice(0, 80)] = list.flatMap((item) => {
      const row = record(item);
      const id = text(row.id, 80);
      if (!id) return [];
      return [{ id, body: text(row.body, 4000), at: text(row.at, 80), kind: text(row.kind, 40) || undefined, pinned: Boolean(row.pinned), by: text(row.by, 80) || undefined }];
    });
  }
  const reminders = Array.isArray(raw.reminders) ? raw.reminders.flatMap((item) => {
    const row = record(item);
    const id = text(row.id, 80);
    if (!id) return [];
    return [{ ...row, id, leadId: text(row.leadId, 80), title: text(row.title, 200), due: text(row.due, 80), done: Boolean(row.done) }];
  }) : [];
  const appointments = Array.isArray(raw.appointments) ? raw.appointments.flatMap((item) => {
    const row = record(item);
    const id = text(row.id, 80);
    if (!id) return [];
    return [{ ...row, id, title: text(row.title, 200), when: text(row.when, 80), leadId: text(row.leadId, 80) || undefined }];
  }) : [];
  const deals = Array.isArray(raw.deals) ? raw.deals.flatMap((item) => {
    const row = record(item);
    const id = text(row.id, 80);
    if (!id) return [];
    return [{ ...row, id, client: text(row.client, 120), address: text(row.address, 200) }];
  }) : [];
  const templates = Array.isArray(raw.templates) ? raw.templates.flatMap((item) => {
    const row = record(item);
    const id = text(row.id, 80);
    if (!id) return [];
    const type = row.type === "Text" ? "Text" as const : "Email" as const;
    return [{ id, group: text(row.group, 80) || "Uncategorized", name: text(row.name, 160), type, createdBy: text(row.createdBy, 80), edited: text(row.edited, 40), body: text(row.body, 20000), audience: text(row.audience, 40) || undefined }];
  }) : [];
  const trashed = Array.isArray(raw.trashed) ? [...new Set(raw.trashed.map((id) => text(id, 80)).filter(Boolean))] : [];
  const stringMap = (value: unknown) => Object.fromEntries(Object.entries(record(value)).map(([key, item]) => [key.slice(0, 80), text(item, 200)]));
  const labels: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(record(raw.labels))) {
    labels[key.slice(0, 80)] = Array.isArray(list) ? list.map((item) => text(item, 40)).filter(Boolean).slice(0, 40) : [];
  }
  const stars: Record<string, number> = {};
  for (const [key, value] of Object.entries(record(raw.stars))) {
    const score = Number(value);
    if (Number.isFinite(score)) stars[key.slice(0, 80)] = score;
  }
  const assigned: OfficeCrm["assigned"] = {};
  for (const [key, value] of Object.entries(record(raw.assigned))) {
    const row = record(value);
    assigned[key.slice(0, 80)] = { agent: text(row.agent, 80), partner: text(row.partner, 80), listing: text(row.listing, 80) };
  }
  const signInAlert: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(record(raw.signInAlert))) signInAlert[key.slice(0, 80)] = Boolean(value);
  const info: Record<string, Record<string, string>> = {};
  for (const [key, value] of Object.entries(record(raw.info))) info[key.slice(0, 80)] = stringMap(value);
  const leadTracks: OfficeCrm["leadTracks"] = {};
  for (const [key, list] of Object.entries(record(raw.leadTracks))) {
    leadTracks[key.slice(0, 80)] = Array.isArray(list) ? list.flatMap((item) => {
      const row = record(item);
      const id = text(row.id, 80);
      if (!id) return [];
      return [{ id, name: text(row.name, 120), cancelled: Boolean(row.cancelled), status: text(row.status, 20) || undefined }];
    }) : [];
  }
  return dropTombstoned({
    notes,
    reminders: byId(reminders),
    appointments: byId(appointments),
    deals: byId(deals),
    templates: byId(templates),
    templatesReady: Boolean(raw.templatesReady) || Array.isArray(raw.templates),
    trashed,
    pipeline: stringMap(raw.pipeline),
    labels,
    stars,
    assigned,
    leadType: stringMap(raw.leadType),
    alertFreq: stringMap(raw.alertFreq),
    signInAlert,
    info,
    leadTracks,
    tombstones: stampMap(raw.tombstones),
    stamps: sanitizeStamps(raw.stamps),
  });
}

function mergeNotes(server: Record<string, CrmNote[]>, local: Record<string, CrmNote[]>, tombstones: Record<string, number>) {
  const next = { ...server };
  for (const [leadId, notes] of Object.entries(local)) {
    const have = new Set((next[leadId] ?? []).map((note) => note.id));
    next[leadId] = [...(next[leadId] ?? []), ...notes.filter((note) => !have.has(note.id) && !tombstones[note.id])];
  }
  return next;
}

function mergeTombstones(server: Record<string, number>, local: Record<string, number>) {
  const next = { ...server };
  for (const [id, at] of Object.entries(local)) next[id] = Math.max(next[id] ?? 0, at);
  return next;
}

/** One-time migration only. Server records win. Local-only records are kept unless tombstoned. */
export function mergeCrm(serverInput: unknown, localInput: unknown): OfficeCrm {
  const server = sanitizeCrm(serverInput);
  const local = sanitizeCrm(localInput);
  const tombstones = mergeTombstones(server.tombstones, local.tombstones);
  return sanitizeCrm({
    notes: mergeNotes(server.notes, local.notes, tombstones),
    reminders: byId([...server.reminders, ...local.reminders.filter((row) => !tombstones[row.id])]),
    appointments: byId([...server.appointments, ...local.appointments.filter((row) => !tombstones[row.id])]),
    deals: byId([...server.deals, ...local.deals.filter((row) => !tombstones[row.id])]),
    templates: byId([...(server.templatesReady ? server.templates : []), ...local.templates.filter((row) => !tombstones[row.id] && (!server.templatesReady || !server.templates.some((item) => item.id === row.id)))]),
    templatesReady: true,
    trashed: [...new Set([...server.trashed, ...local.trashed])],
    pipeline: { ...local.pipeline, ...server.pipeline },
    labels: { ...local.labels, ...server.labels },
    stars: { ...local.stars, ...server.stars },
    assigned: { ...local.assigned, ...server.assigned },
    leadType: { ...local.leadType, ...server.leadType },
    alertFreq: { ...local.alertFreq, ...server.alertFreq },
    signInAlert: { ...local.signInAlert, ...server.signInAlert },
    info: { ...local.info, ...server.info },
    leadTracks: { ...local.leadTracks, ...server.leadTracks },
    tombstones,
    stamps: {
      notes: { ...local.stamps.notes, ...server.stamps.notes },
      reminders: { ...local.stamps.reminders, ...server.stamps.reminders },
      appointments: { ...local.stamps.appointments, ...server.stamps.appointments },
      deals: { ...local.stamps.deals, ...server.stamps.deals },
      templates: { ...local.stamps.templates, ...server.stamps.templates },
      trashed: { ...local.stamps.trashed, ...server.stamps.trashed },
      pipeline: { ...local.stamps.pipeline, ...server.stamps.pipeline },
      labels: { ...local.stamps.labels, ...server.stamps.labels },
      stars: { ...local.stamps.stars, ...server.stamps.stars },
      assigned: { ...local.stamps.assigned, ...server.stamps.assigned },
      leadType: { ...local.stamps.leadType, ...server.stamps.leadType },
      alertFreq: { ...local.stamps.alertFreq, ...server.stamps.alertFreq },
      signInAlert: { ...local.stamps.signInAlert, ...server.stamps.signInAlert },
      info: { ...local.stamps.info, ...server.stamps.info },
      leadTracks: { ...local.stamps.leadTracks, ...server.stamps.leadTracks },
    },
  });
}

/** After migration the server document is the only source of truth. */
export function loadCrm(serverInput: unknown, localInput: unknown, migrated: boolean): OfficeCrm {
  return migrated ? sanitizeCrm(serverInput) : mergeCrm(serverInput, localInput);
}

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function changedIds<T extends { id: string }>(previous: T[], next: T[]) {
  const before = new Map(previous.map((row) => [row.id, row]));
  const changed = new Set<string>();
  for (const row of next) {
    if (!same(before.get(row.id), row)) changed.add(row.id);
  }
  return changed;
}

function removedIds<T extends { id: string }>(previous: T[], next: T[]) {
  const have = new Set(next.map((row) => row.id));
  return previous.filter((row) => !have.has(row.id)).map((row) => row.id);
}

/** Stamp only the fields this client actually changed, and tombstone deleted ids. */
export function stampCrmChanges(previousInput: unknown, nextInput: unknown, now = Date.now()): OfficeCrm {
  const previous = sanitizeCrm(previousInput);
  const next = sanitizeCrm(nextInput);
  const tombstones = { ...previous.tombstones, ...next.tombstones };
  const stamps: CrmStampMaps = {
    notes: { ...previous.stamps.notes, ...next.stamps.notes },
    reminders: { ...previous.stamps.reminders, ...next.stamps.reminders },
    appointments: { ...previous.stamps.appointments, ...next.stamps.appointments },
    deals: { ...previous.stamps.deals, ...next.stamps.deals },
    templates: { ...previous.stamps.templates, ...next.stamps.templates },
    trashed: { ...previous.stamps.trashed, ...next.stamps.trashed },
    pipeline: { ...previous.stamps.pipeline, ...next.stamps.pipeline },
    labels: { ...previous.stamps.labels, ...next.stamps.labels },
    stars: { ...previous.stamps.stars, ...next.stamps.stars },
    assigned: { ...previous.stamps.assigned, ...next.stamps.assigned },
    leadType: { ...previous.stamps.leadType, ...next.stamps.leadType },
    alertFreq: { ...previous.stamps.alertFreq, ...next.stamps.alertFreq },
    signInAlert: { ...previous.stamps.signInAlert, ...next.stamps.signInAlert },
    info: { ...previous.stamps.info, ...next.stamps.info },
    leadTracks: { ...previous.stamps.leadTracks, ...next.stamps.leadTracks },
  };

  const prevNotes = Object.values(previous.notes).flat();
  const nextNotes = Object.values(next.notes).flat();
  for (const id of changedIds(prevNotes, nextNotes)) stamps.notes[id] = now;
  for (const id of removedIds(prevNotes, nextNotes)) tombstones[id] = now;

  for (const id of changedIds(previous.reminders, next.reminders)) stamps.reminders[id] = now;
  for (const id of removedIds(previous.reminders, next.reminders)) tombstones[id] = now;
  for (const id of changedIds(previous.appointments, next.appointments)) stamps.appointments[id] = now;
  for (const id of removedIds(previous.appointments, next.appointments)) tombstones[id] = now;
  for (const id of changedIds(previous.deals, next.deals)) stamps.deals[id] = now;
  for (const id of removedIds(previous.deals, next.deals)) tombstones[id] = now;
  for (const id of changedIds(previous.templates, next.templates)) stamps.templates[id] = now;
  for (const id of removedIds(previous.templates, next.templates)) tombstones[id] = now;

  const leadIds = new Set([
    ...Object.keys(previous.pipeline), ...Object.keys(next.pipeline),
    ...Object.keys(previous.labels), ...Object.keys(next.labels),
    ...Object.keys(previous.stars), ...Object.keys(next.stars),
    ...Object.keys(previous.assigned), ...Object.keys(next.assigned),
    ...Object.keys(previous.leadType), ...Object.keys(next.leadType),
    ...Object.keys(previous.alertFreq), ...Object.keys(next.alertFreq),
    ...Object.keys(previous.signInAlert), ...Object.keys(next.signInAlert),
    ...Object.keys(previous.info), ...Object.keys(next.info),
    ...Object.keys(previous.leadTracks), ...Object.keys(next.leadTracks),
    ...previous.trashed, ...next.trashed,
  ]);
  const prevTrash = new Set(previous.trashed);
  const nextTrash = new Set(next.trashed);
  for (const id of leadIds) {
    if (prevTrash.has(id) !== nextTrash.has(id)) stamps.trashed[id] = now;
    if (!same(previous.pipeline[id], next.pipeline[id])) stamps.pipeline[id] = now;
    if (!same(previous.labels[id], next.labels[id])) stamps.labels[id] = now;
    if (!same(previous.stars[id], next.stars[id])) stamps.stars[id] = now;
    if (!same(previous.assigned[id], next.assigned[id])) stamps.assigned[id] = now;
    if (!same(previous.leadType[id], next.leadType[id])) stamps.leadType[id] = now;
    if (!same(previous.alertFreq[id], next.alertFreq[id])) stamps.alertFreq[id] = now;
    if (!same(previous.signInAlert[id], next.signInAlert[id])) stamps.signInAlert[id] = now;
    if (!same(previous.info[id], next.info[id])) stamps.info[id] = now;
    if (!same(previous.leadTracks[id], next.leadTracks[id])) stamps.leadTracks[id] = now;
  }

  return sanitizeCrm({ ...next, tombstones, stamps });
}

function mergeRows<T extends { id: string }>(
  serverRows: T[],
  incomingRows: T[],
  serverStamps: Record<string, number>,
  incomingStamps: Record<string, number>,
  tombstones: Record<string, number>,
  now: number,
): { rows: T[]; stamps: Record<string, number> } {
  const rows = new Map(serverRows.map((row) => [row.id, row]));
  const stamps = { ...serverStamps };
  const incomingIds = new Set(incomingRows.map((row) => row.id));

  for (const row of incomingRows) {
    if (tombstones[row.id]) continue;
    const serverAt = stamps[row.id] ?? 0;
    const incomingAt = incomingStamps[row.id] ?? 0;
    if (!rows.has(row.id) || incomingAt >= serverAt) {
      rows.set(row.id, row);
      if (incomingAt) stamps[row.id] = incomingAt;
    }
  }

  for (const row of serverRows) {
    if (incomingIds.has(row.id) || tombstones[row.id]) continue;
    const incomingAt = incomingStamps[row.id];
    const serverAt = serverStamps[row.id] ?? 0;
    if (incomingAt != null && incomingAt >= serverAt) {
      rows.delete(row.id);
      tombstones[row.id] = Math.max(tombstones[row.id] ?? 0, now);
    }
  }

  for (const id of Object.keys(tombstones)) rows.delete(id);
  return { rows: [...rows.values()], stamps };
}

function pickField<T>(
  serverValue: T | undefined,
  incomingValue: T | undefined,
  serverAt: number,
  incomingAt: number,
  incomingHas: boolean,
): { value: T | undefined; at: number } {
  if (incomingAt > serverAt) return { value: incomingHas || incomingAt > 0 ? incomingValue : serverValue, at: incomingAt };
  if (serverAt > incomingAt) return { value: serverValue, at: serverAt };
  if (incomingHas && incomingAt > 0) return { value: incomingValue, at: incomingAt };
  return { value: serverValue ?? incomingValue, at: serverAt || incomingAt };
}

function mergeLeadMaps(server: OfficeCrm, incoming: OfficeCrm) {
  const stamps = sanitizeStamps(server.stamps);
  const trashed = new Set(server.trashed);
  const pipeline = { ...server.pipeline };
  const labels = { ...server.labels };
  const stars = { ...server.stars };
  const assigned = { ...server.assigned };
  const leadType = { ...server.leadType };
  const alertFreq = { ...server.alertFreq };
  const signInAlert = { ...server.signInAlert };
  const info = { ...server.info };
  const leadTracks = { ...server.leadTracks };
  const incomingTrash = new Set(incoming.trashed);

  const ids = new Set([
    ...Object.keys(server.stamps.trashed), ...Object.keys(incoming.stamps.trashed),
    ...Object.keys(server.pipeline), ...Object.keys(incoming.pipeline),
    ...Object.keys(server.labels), ...Object.keys(incoming.labels),
    ...Object.keys(server.stars), ...Object.keys(incoming.stars),
    ...Object.keys(server.assigned), ...Object.keys(incoming.assigned),
    ...Object.keys(server.leadType), ...Object.keys(incoming.leadType),
    ...Object.keys(server.alertFreq), ...Object.keys(incoming.alertFreq),
    ...Object.keys(server.signInAlert), ...Object.keys(incoming.signInAlert),
    ...Object.keys(server.info), ...Object.keys(incoming.info),
    ...Object.keys(server.leadTracks), ...Object.keys(incoming.leadTracks),
    ...server.trashed, ...incoming.trashed,
  ]);

  for (const id of ids) {
    const trash = pickField(trashed.has(id), incomingTrash.has(id), server.stamps.trashed[id] ?? 0, incoming.stamps.trashed[id] ?? 0, true);
    if (trash.value) trashed.add(id);
    else trashed.delete(id);
    if (trash.at) stamps.trashed[id] = trash.at;

    const pipe = pickField(server.pipeline[id], incoming.pipeline[id], server.stamps.pipeline[id] ?? 0, incoming.stamps.pipeline[id] ?? 0, id in incoming.pipeline);
    if (pipe.value != null) pipeline[id] = pipe.value;
    else delete pipeline[id];
    if (pipe.at) stamps.pipeline[id] = pipe.at;

    const label = pickField(server.labels[id], incoming.labels[id], server.stamps.labels[id] ?? 0, incoming.stamps.labels[id] ?? 0, id in incoming.labels);
    if (label.value) labels[id] = label.value;
    else delete labels[id];
    if (label.at) stamps.labels[id] = label.at;

    const star = pickField(server.stars[id], incoming.stars[id], server.stamps.stars[id] ?? 0, incoming.stamps.stars[id] ?? 0, id in incoming.stars);
    if (star.value != null) stars[id] = star.value;
    else delete stars[id];
    if (star.at) stamps.stars[id] = star.at;

    const assign = pickField(server.assigned[id], incoming.assigned[id], server.stamps.assigned[id] ?? 0, incoming.stamps.assigned[id] ?? 0, id in incoming.assigned);
    if (assign.value) assigned[id] = assign.value;
    else delete assigned[id];
    if (assign.at) stamps.assigned[id] = assign.at;

    const type = pickField(server.leadType[id], incoming.leadType[id], server.stamps.leadType[id] ?? 0, incoming.stamps.leadType[id] ?? 0, id in incoming.leadType);
    if (type.value != null) leadType[id] = type.value;
    else delete leadType[id];
    if (type.at) stamps.leadType[id] = type.at;

    const freq = pickField(server.alertFreq[id], incoming.alertFreq[id], server.stamps.alertFreq[id] ?? 0, incoming.stamps.alertFreq[id] ?? 0, id in incoming.alertFreq);
    if (freq.value != null) alertFreq[id] = freq.value;
    else delete alertFreq[id];
    if (freq.at) stamps.alertFreq[id] = freq.at;

    const alert = pickField(server.signInAlert[id], incoming.signInAlert[id], server.stamps.signInAlert[id] ?? 0, incoming.stamps.signInAlert[id] ?? 0, id in incoming.signInAlert);
    if (alert.value != null) signInAlert[id] = alert.value;
    else delete signInAlert[id];
    if (alert.at) stamps.signInAlert[id] = alert.at;

    const leadInfo = pickField(server.info[id], incoming.info[id], server.stamps.info[id] ?? 0, incoming.stamps.info[id] ?? 0, id in incoming.info);
    if (leadInfo.value) info[id] = leadInfo.value;
    else delete info[id];
    if (leadInfo.at) stamps.info[id] = leadInfo.at;

    const tracks = pickField(server.leadTracks[id], incoming.leadTracks[id], server.stamps.leadTracks[id] ?? 0, incoming.stamps.leadTracks[id] ?? 0, id in incoming.leadTracks);
    if (tracks.value) leadTracks[id] = tracks.value;
    else delete leadTracks[id];
    if (tracks.at) stamps.leadTracks[id] = tracks.at;
  }

  return { trashed: [...trashed], pipeline, labels, stars, assigned, leadType, alertFreq, signInAlert, info, leadTracks, stamps };
}

/** Server write merge: tombstones win, newer updatedAt wins, stale upserts are ignored. */
export function applyCrmWrite(serverInput: unknown, incomingInput: unknown, now = Date.now()): OfficeCrm {
  const server = sanitizeCrm(serverInput);
  const incoming = sanitizeCrm(incomingInput);
  const tombstones = mergeTombstones(server.tombstones, incoming.tombstones);

  const notes = mergeRows(
    Object.entries(server.notes).flatMap(([leadId, list]) => list.map((note) => ({ ...note, leadId }))),
    Object.entries(incoming.notes).flatMap(([leadId, list]) => list.map((note) => ({ ...note, leadId }))),
    server.stamps.notes,
    incoming.stamps.notes,
    tombstones,
    now,
  );
  const reminders = mergeRows(server.reminders, incoming.reminders, server.stamps.reminders, incoming.stamps.reminders, tombstones, now);
  const appointments = mergeRows(server.appointments, incoming.appointments, server.stamps.appointments, incoming.stamps.appointments, tombstones, now);
  const deals = mergeRows(server.deals, incoming.deals, server.stamps.deals, incoming.stamps.deals, tombstones, now);
  const templates = mergeRows(server.templates, incoming.templates, server.stamps.templates, incoming.stamps.templates, tombstones, now);
  const maps = mergeLeadMaps(server, incoming);

  const grouped: Record<string, CrmNote[]> = {};
  for (const note of notes.rows) {
    const leadId = note.leadId;
    grouped[leadId] = [...(grouped[leadId] ?? []), { id: note.id, body: note.body, at: note.at, kind: note.kind, pinned: note.pinned, by: note.by }];
  }

  return sanitizeCrm({
    notes: grouped,
    reminders: reminders.rows,
    appointments: appointments.rows,
    deals: deals.rows,
    templates: templates.rows,
    templatesReady: server.templatesReady || incoming.templatesReady || incoming.templates.length > 0,
    trashed: maps.trashed,
    pipeline: maps.pipeline,
    labels: maps.labels,
    stars: maps.stars,
    assigned: maps.assigned,
    leadType: maps.leadType,
    alertFreq: maps.alertFreq,
    signInAlert: maps.signInAlert,
    info: maps.info,
    leadTracks: maps.leadTracks,
    tombstones,
    stamps: {
      ...maps.stamps,
      notes: notes.stamps,
      reminders: reminders.stamps,
      appointments: appointments.stamps,
      deals: deals.stamps,
      templates: templates.stamps,
    },
  });
}

/** Drop CRM leftovers for captured leads that no longer exist. Sample crm-* leads stay. */
export function pruneCrmToLeads(input: unknown, liveLeadIds: Iterable<string>): OfficeCrm {
  const crm = sanitizeCrm(input);
  const live = new Set(liveLeadIds);
  const keep = (id: string) => SAMPLE_LEAD.test(id) || live.has(id);
  const notes: Record<string, CrmNote[]> = {};
  for (const [leadId, list] of Object.entries(crm.notes)) {
    if (keep(leadId)) notes[leadId] = list;
  }
  const pruneMap = <T,>(map: Record<string, T>) => Object.fromEntries(Object.entries(map).filter(([id]) => keep(id)));
  return sanitizeCrm({
    ...crm,
    notes,
    reminders: crm.reminders.filter((row) => !row.leadId || keep(row.leadId)),
    appointments: crm.appointments.filter((row) => !row.leadId || keep(row.leadId)),
    trashed: crm.trashed.filter(keep),
    pipeline: pruneMap(crm.pipeline),
    labels: pruneMap(crm.labels),
    stars: pruneMap(crm.stars),
    assigned: pruneMap(crm.assigned),
    leadType: pruneMap(crm.leadType),
    alertFreq: pruneMap(crm.alertFreq),
    signInAlert: pruneMap(crm.signInAlert),
    info: pruneMap(crm.info),
    leadTracks: pruneMap(crm.leadTracks),
  });
}

export function crmSlice(state: Partial<OfficeCrm>): OfficeCrm {
  return sanitizeCrm(state);
}

export function crmNoteIds(crm: OfficeCrm): string[] {
  return noteIds(crm.notes);
}
