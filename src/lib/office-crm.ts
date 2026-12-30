export type CrmNote = { id: string; body: string; at: string; kind?: string; pinned?: boolean; by?: string };
export type CrmReminder = { id: string; leadId: string; title: string; due: string; done?: boolean; [key: string]: unknown };
export type CrmAppointment = { id: string; title: string; when: string; leadId?: string; [key: string]: unknown };
export type CrmDeal = { id: string; client?: string; address?: string; [key: string]: unknown };

export type OfficeCrm = {
  notes: Record<string, CrmNote[]>;
  reminders: CrmReminder[];
  appointments: CrmAppointment[];
  deals: CrmDeal[];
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
};

export const EMPTY_CRM: OfficeCrm = {
  notes: {},
  reminders: [],
  appointments: [],
  deals: [],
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
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown, max = 400): string {
  return String(value ?? "").slice(0, max);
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
  return {
    notes,
    reminders: byId(reminders),
    appointments: byId(appointments),
    deals: byId(deals),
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
  };
}

function mergeNotes(server: Record<string, CrmNote[]>, local: Record<string, CrmNote[]>) {
  const next = { ...server };
  for (const [leadId, notes] of Object.entries(local)) {
    const have = new Set((next[leadId] ?? []).map((note) => note.id));
    next[leadId] = [...(next[leadId] ?? []), ...notes.filter((note) => !have.has(note.id))];
  }
  return next;
}

/** Server records win. Local-only records are kept so a first load does not drop them. */
export function mergeCrm(serverInput: unknown, localInput: unknown): OfficeCrm {
  const server = sanitizeCrm(serverInput);
  const local = sanitizeCrm(localInput);
  return sanitizeCrm({
    notes: mergeNotes(server.notes, local.notes),
    reminders: byId([...server.reminders, ...local.reminders]),
    appointments: byId([...server.appointments, ...local.appointments]),
    deals: byId([...server.deals, ...local.deals]),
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
  });
}

export function crmSlice(state: Partial<OfficeCrm>): OfficeCrm {
  return sanitizeCrm(state);
}

