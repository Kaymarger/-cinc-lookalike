"use client";

import { useEffect, useMemo, useState } from "react";
import { isQaTestAgent } from "@/lib/lead-routing-pick";
import { type OfficeRole } from "@/lib/office-access";
import { useOfficeSession, type OfficeProfile } from "./office-session";
import { loadOfficePrefs, saveOfficePrefs } from "./office-prefs";
import { inputCls } from "./ui";

const ROUTABLE: OfficeRole[] = ["admin", "broker", "agent", "isa"];

type Mode = "default" | "fixed" | "round_robin" | "source";
type WeightRow = { weight: string; min: string; max: string; status?: string; reassign?: string; auto?: string; cap?: string; available?: string; include?: string; exclude?: string; exclusive?: string; city?: string; stateId?: string; switchboard?: string };
type RosterUser = OfficeProfile & { routingHidden?: boolean };

function money(value: string, empty: string) {
  return Number(String(value).replace(/\D/g, "")) ? `$${Number(String(value).replace(/\D/g, "")).toLocaleString("en-US")}` : empty;
}

function Help() {
  return <span className="ml-1 inline-grid h-3.5 w-3.5 place-items-center rounded-full border border-[#1c93b5] text-[10px] text-[#1c93b5]" title="Help">?</span>;
}

function AgentTable({
  rows,
  heading,
  fallback,
  tab,
  rowOf,
  setRow,
}: {
  rows: RosterUser[];
  heading: string;
  fallback: string;
  tab: "Basic" | "Advanced";
  rowOf: (id: string, fallback?: string) => WeightRow;
  setRow: (id: string, key: keyof WeightRow, value: string, fallback?: string) => void;
}) {
  const total = rows.reduce((sum, user) => sum + (Number(rowOf(user.id, fallback).weight) || 0), 0) || 1;
  const fields: { key: keyof WeightRow | "status"; label: string }[] = tab === "Advanced"
    ? [
        { key: "status", label: "Status" },
        { key: "weight", label: "Weight" },
        { key: "min", label: "Min Price" },
        { key: "max", label: "Max Price" },
        { key: "cap", label: "Lead Cap" },
        { key: "reassign", label: "Reassign" },
        { key: "auto", label: "Auto-Reassign" },
        { key: "available", label: "Available" },
        { key: "exclude", label: "Excluded" },
        { key: "include", label: "Included" },
        { key: "exclusive", label: "Exclusive" },
        { key: "city", label: "City/ZIP" },
        { key: "stateId", label: "State ID" },
        { key: "switchboard", label: "Switchboard" },
      ]
    : [
        { key: "status", label: "Status" },
        { key: "weight", label: "Weight" },
        { key: "min", label: "Min Price" },
        { key: "max", label: "Max Price" },
      ];
  return (
    <div className="w-full min-w-0">
      <h3 className="mb-2 text-[13px] font-semibold">{heading === "AGENT" ? "Agents" : heading === "LOAN OFFICER" ? "Loan Officers" : "Listing Agents"}</h3>
      <div className="grid gap-3">
        {rows.map((user) => {
          const row = rowOf(user.id, fallback);
          const pct = Math.round(((Number(row.weight) || 0) / total) * 100);
          return (
            <article key={user.id} className="w-full min-w-0 border border-[#eee] bg-white p-3">
              <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <a href="/dashboard/spa#settings/profile/profile" className="text-[13px] text-[#1c93b5]">{user.name}</a>
                <span className="text-[11px] text-[#888]">{user.role === "broker" || user.role === "admin" ? "Broker" : user.role === "lender" ? "Loan Officer" : "Agent"}</span>
                <span className="text-[11px] italic text-[#666]">{pct}%</span>
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
                {fields.map((field) => (
                  <label key={field.key} className="min-w-0 text-[11px] text-[#666]">
                    <span className="mb-1 flex items-center">{field.label}<Help /></span>
                    {field.key === "status" || field.key === "reassign" || field.key === "auto" || field.key === "available" ? (
                      <select className={`${inputCls} w-full`} value={field.key === "status" ? (row.status || (user.active ? "YES" : "NO")) : (row[field.key] || (field.key === "available" ? "Yes" : "No"))} onChange={(event) => setRow(user.id, field.key, event.target.value, fallback)} aria-label={`${user.name} ${field.label}`}>
                        {field.key === "status" ? <><option>YES</option><option>NO</option></> : <><option>Yes</option><option>No</option></>}
                      </select>
                    ) : (
                      <input
                        className={`${inputCls} w-full`}
                        value={field.key === "min" ? money(row.min, "$0") : field.key === "max" ? money(row.max, "$999,999,999") : (row[field.key] || "")}
                        onChange={(event) => setRow(user.id, field.key, field.key === "min" || field.key === "max" ? event.target.value.replace(/\D/g, "") : event.target.value, fallback)}
                      />
                    )}
                  </label>
                ))}
              </div>
            </article>
          );
        })}
        {!rows.length ? <div className="h-10 bg-[#f3f3f3]" /> : null}
      </div>
    </div>
  );
}

export function RoutingPanel({ users }: { users: RosterUser[] }) {
  const office = useOfficeSession();
  const roster: RosterUser[] = (users.length ? users : office.user ? [{ ...office.user }] : []).filter((user) => user.active && user.role !== "isa" && !isQaTestAgent(user));
  const eligible = roster.filter((user) => user.active && ROUTABLE.includes(user.role) && !user.routingHidden);
  const agents = roster.filter((user) => user.role === "admin" || user.role === "broker" || user.role === "agent");
  const lenders = roster.filter((user) => user.role === "lender");
  const listingAgents = roster.filter((user) => user.role === "agent" || user.role === "broker" || user.role === "admin");
  const [mode, setMode] = useState<Mode>("default");
  const [fixedUserId, setFixedUserId] = useState("");
  const [poolIds, setPoolIds] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<"Basic" | "Advanced">("Basic");
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [weights, setWeights] = useState<Record<string, WeightRow>>({});
  const [savedWeights, setSavedWeights] = useState("{}");
  const [normalized, setNormalized] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [pond, setPond] = useState(false);
  const [overflowAgent, setOverflowAgent] = useState("");
  const [pondAgent, setPondAgent] = useState("");
  const dirty = useMemo(() => JSON.stringify({ weights, normalized, overflow, pond, overflowAgent, pondAgent }) !== savedWeights, [weights, savedWeights, normalized, overflow, pond, overflowAgent, pondAgent]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/office/routing", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json().catch(() => null)) as {
          routing?: { mode: Mode; fixedUserId: string | null; poolIds: string[] };
        } | null;
        if (cancelled || !response.ok || !data?.routing) return;
        setMode(data.routing.mode);
        setFixedUserId(data.routing.fixedUserId || "");
        setPoolIds(data.routing.poolIds);
        void loadOfficePrefs().then((prefs) => {
          const saved = prefs.routingWeights;
          if (saved && typeof saved === "object") {
            setWeights(saved as Record<string, WeightRow>);
          }
          const extra = prefs.routingAdvanced as { normalized?: boolean; overflow?: boolean; pond?: boolean; overflowAgent?: string; pondAgent?: string } | undefined;
          if (extra) {
            setNormalized(Boolean(extra.normalized));
            setOverflow(Boolean(extra.overflow));
            setPond(Boolean(extra.pond));
            setOverflowAgent(extra.overflowAgent || "");
            setPondAgent(extra.pondAgent || "");
          }
          setSavedWeights(JSON.stringify({ weights: saved && typeof saved === "object" ? saved : {}, normalized: Boolean(extra?.normalized), overflow: Boolean(extra?.overflow), pond: Boolean(extra?.pond), overflowAgent: extra?.overflowAgent || "", pondAgent: extra?.pondAgent || "" }));
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
    setMessage(null);
    const response = await fetch("/api/office/routing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        fixedUserId: fixedUserId || null,
        poolIds: mode === "source" ? [...new Set(Object.values(sources).filter(Boolean))] : poolIds,
      }),
    });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    setMessage(data?.message || (response.ok ? "Lead routing saved. New registrations use it." : "Could not save lead routing."));
  }

  async function updateTable() {
    await save();
    const routingAdvanced = { normalized, overflow, pond, overflowAgent, pondAgent };
    const error = await saveOfficePrefs({ routingWeights: weights, routingAdvanced });
    if (!error) {
      setSavedWeights(JSON.stringify({ weights, ...routingAdvanced }));
      setMessage("Lead routing updated.");
    }
  }

  function rowOf(id: string, fallback = "17"): WeightRow {
    return weights[id] || { weight: fallback, min: "0", max: "999999999" };
  }

  function setRow(id: string, key: keyof WeightRow, value: string, fallback = "17") {
    setWeights((current) => ({ ...current, [id]: { ...rowOf(id, fallback), [key]: value } }));
  }

  return (
    <section className="mb-4 w-full min-w-0 overflow-x-hidden bg-white p-4">
      <div className="mb-2 flex justify-end">
        <button type="button" className="inline-flex items-center gap-1 text-[13px] text-[#1c93b5]" onClick={() => setOverviewOpen((value) => !value)}>
          <span className="grid h-4 w-4 place-items-center rounded-full border border-[#1c93b5] text-[11px]">i</span>
          Routing Overview
        </button>
      </div>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="flex items-end gap-1">
        {(["Basic", "Advanced"] as const).map((label) => (
          <button key={label} type="button" className={`border border-[#c8c8c8] border-b-0 px-6 py-2.5 text-[16px] ${tab === label ? "bg-white font-semibold text-[#1c93b5]" : "bg-[#f3f3f3] text-[#666]"}`} onClick={() => setTab(label)}>{label}</button>
        ))}
        </div>
        <button type="button" disabled={!dirty} className="h-9 min-w-[120px] bg-[#d7eef5] px-4 text-[13px] text-[#1c93b5] disabled:opacity-60" onClick={() => void updateTable()}>Update</button>
      </div>
      {overviewOpen ? (
        <p className="mb-3 bg-[#f4fafc] px-3 py-2 text-[13px] text-[#555]">
          New website leads follow the office routing weights below. Agents, loan officers, and listing agents stay in their own tables. Advanced routing adds reassign controls.
        </p>
      ) : null}
      {tab === "Advanced" ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2">Routing Overflow
              <select className={`${inputCls} w-[88px]`} value={overflow ? "Yes" : "No"} onChange={(event) => setOverflow(event.target.value === "Yes")}>
                <option>No</option>
                <option>Yes</option>
              </select>
            </label>
            {overflow ? (
              <label className="inline-flex items-center gap-2">Overflow Agent
                <select className={`${inputCls} min-w-[180px]`} value={overflowAgent} onChange={(event) => setOverflowAgent(event.target.value)} aria-label="Overflow Agent">
                  <option value="">Select an Agent</option>
                  {agents.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
                </select>
              </label>
            ) : null}
            <label className="inline-flex items-center gap-2">Sink or Swim Pond Routing
              <select className={`${inputCls} w-[88px]`} value={pond ? "Yes" : "No"} onChange={(event) => setPond(event.target.value === "Yes")}>
                <option>No</option>
                <option>Yes</option>
              </select>
            </label>
            {pond ? (
              <label className="inline-flex items-center gap-2">Pond Agent
                <select className={`${inputCls} min-w-[180px]`} value={pondAgent} onChange={(event) => setPondAgent(event.target.value)} aria-label="Pond Agent">
                  <option value="">Select an Agent</option>
                  {agents.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
                </select>
              </label>
            ) : null}
          </div>
          <label><input type="checkbox" checked={normalized} onChange={(event) => setNormalized(event.target.checked)} /> Normalized Sources</label>
        </div>
      ) : null}
      <div className="grid gap-8">
        <AgentTable rows={agents.length ? agents : eligible} heading="AGENT" fallback="17" tab={tab} rowOf={rowOf} setRow={setRow} />
        <AgentTable rows={lenders} heading="LOAN OFFICER" fallback="0" tab={tab} rowOf={rowOf} setRow={setRow} />
        <AgentTable rows={listingAgents} heading="LISTING AGENT" fallback="17" tab={tab} rowOf={rowOf} setRow={setRow} />
      </div>
      {message ? <p className="mt-3 text-center text-[13px] text-[#1c93b5]">{message}</p> : null}
    </section>
  );
}
