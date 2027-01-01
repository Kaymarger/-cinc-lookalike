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
  const columns = tab === "Advanced"
    ? [heading, "STATUS", "WEIGHT", "MIN PRICE", "MAX PRICE", "LEAD CAP", "REASSIGN", "AUTO-REASSIGN", "AVAILABLE", "EXCLUDED", "INCLUDED", "EXCLUSIVE", "CITY/ZIP", "STATE ID", "SWITCHBOARD"]
    : [heading, "STATUS", "WEIGHT", "MIN PRICE", "MAX PRICE"];
  return (
    <div>
      <h3 className="mb-1 text-[13px] font-semibold">{heading === "AGENT" ? "Agents" : heading === "LOAN OFFICER" ? "Loan Officers" : "Listing Agents"}</h3>
      <div className="overflow-x-auto">
      <table className={`text-left text-[12px] ${tab === "Advanced" ? "min-w-[1480px]" : "w-full"}`}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} className="whitespace-nowrap border-b border-[#eee] px-2 py-2 font-semibold">{column}{column !== heading ? <Help /> : null}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((user) => {
            const row = rowOf(user.id, fallback);
            const pct = Math.round(((Number(row.weight) || 0) / total) * 100);
            return (
              <tr key={user.id} className="border-b border-[#f3f3f3]">
                <td className="px-2 py-2">
                  <a href="/dashboard/spa#settings/profile/profile" className="text-[#1c93b5]">{user.name}</a>
                  <div className="text-[11px] text-[#888]">{user.role === "broker" || user.role === "admin" ? "Broker" : user.role === "lender" ? "Loan Officer" : "Agent"}</div>
                  <div className="text-[11px] italic text-[#666]">{pct}%</div>
                </td>
                <td className="px-2">
                  <select className={`${inputCls} w-[72px]`} value={row.status || (user.active ? "YES" : "NO")} onChange={(event) => setRow(user.id, "status", event.target.value, fallback)} aria-label={`${user.name} status`}>
                    <option>YES</option>
                    <option>NO</option>
                  </select>
                </td>
                <td className="px-2"><input className={`${inputCls} w-[64px]`} value={row.weight} onChange={(event) => setRow(user.id, "weight", event.target.value, fallback)} /></td>
                <td className="px-2"><input className={`${inputCls} w-[88px]`} value={money(row.min, "$0")} onChange={(event) => setRow(user.id, "min", event.target.value.replace(/\D/g, ""), fallback)} /></td>
                <td className="px-2"><input className={`${inputCls} w-[110px]`} value={money(row.max, "$999,999,999")} onChange={(event) => setRow(user.id, "max", event.target.value.replace(/\D/g, "") || "999999999", fallback)} /></td>
                {tab === "Advanced" ? (
                  <>
                    <td className="px-2"><input className={`${inputCls} w-[64px]`} value={row.cap || ""} onChange={(event) => setRow(user.id, "cap", event.target.value, fallback)} /></td>
                    <td className="px-2">
                      <select className={`${inputCls} w-[72px]`} value={row.reassign || "No"} onChange={(event) => setRow(user.id, "reassign", event.target.value, fallback)} aria-label={`${user.name} reassign`}>
                        <option>Yes</option>
                        <option>No</option>
                      </select>
                    </td>
                    <td className="px-2">
                      <select className={`${inputCls} w-[72px]`} value={row.auto || "No"} onChange={(event) => setRow(user.id, "auto", event.target.value, fallback)} aria-label={`${user.name} auto-reassign`}>
                        <option>Yes</option>
                        <option>No</option>
                      </select>
                    </td>
                    <td className="px-2">
                      <select className={`${inputCls} w-[72px]`} value={row.available || "Yes"} onChange={(event) => setRow(user.id, "available", event.target.value, fallback)}>
                        <option>Yes</option>
                        <option>No</option>
                      </select>
                    </td>
                    <td className="px-2"><input className={`${inputCls} w-[80px]`} value={row.exclude || ""} onChange={(event) => setRow(user.id, "exclude", event.target.value, fallback)} /></td>
                    <td className="px-2"><input className={`${inputCls} w-[80px]`} value={row.include || ""} onChange={(event) => setRow(user.id, "include", event.target.value, fallback)} /></td>
                    <td className="px-2"><input className={`${inputCls} w-[80px]`} value={row.exclusive || ""} onChange={(event) => setRow(user.id, "exclusive", event.target.value, fallback)} /></td>
                    <td className="px-2"><input className={`${inputCls} w-[80px]`} value={row.city || ""} onChange={(event) => setRow(user.id, "city", event.target.value, fallback)} /></td>
                    <td className="px-2"><input className={`${inputCls} w-[72px]`} value={row.stateId || ""} onChange={(event) => setRow(user.id, "stateId", event.target.value, fallback)} /></td>
                    <td className="px-2"><input className={`${inputCls} w-[80px]`} value={row.switchboard || ""} onChange={(event) => setRow(user.id, "switchboard", event.target.value, fallback)} /></td>
                  </>
                ) : null}
              </tr>
            );
          })}
          {!rows.length ? <tr className="bg-[#f3f3f3]"><td className="h-10" colSpan={columns.length} /></tr> : null}
        </tbody>
      </table>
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
  const dirty = useMemo(() => JSON.stringify(weights) !== savedWeights || normalized || overflow || pond, [weights, savedWeights, normalized, overflow, pond]);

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
            setSavedWeights(JSON.stringify(saved));
          }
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
    const error = await saveOfficePrefs({ routingWeights: weights });
    if (!error) {
      setSavedWeights(JSON.stringify(weights));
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
    <section className="mb-4 bg-white p-4">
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
            <label className="inline-flex items-center gap-2">Sink or Swim Pond Routing
              <select className={`${inputCls} w-[88px]`} value={pond ? "Yes" : "No"} onChange={(event) => setPond(event.target.value === "Yes")}>
                <option>No</option>
                <option>Yes</option>
              </select>
            </label>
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
