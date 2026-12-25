"use client";

import { useEffect, useState } from "react";
import { isQaTestAgent } from "@/lib/lead-routing-pick";
import { type OfficeRole } from "@/lib/office-access";
import { useOfficeSession, type OfficeProfile } from "./office-session";
import { loadOfficePrefs, saveOfficePrefs } from "./office-prefs";
import { Btn, inputCls } from "./ui";

const ROUTABLE: OfficeRole[] = ["admin", "broker", "agent", "isa"];

type Mode = "default" | "fixed" | "round_robin" | "source";
type WeightRow = { weight: string; min: string; max: string; status?: string; reassign?: string; auto?: string; include?: string; exclude?: string };
type RosterUser = OfficeProfile & { routingHidden?: boolean };

function money(value: string, empty: string) {
  return Number(String(value).replace(/\D/g, "")) ? `$${Number(String(value).replace(/\D/g, "")).toLocaleString("en-US")}` : empty;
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
  return (
    <table className="w-full text-left text-[12px]">
      <thead>
        <tr>
          {[heading, "STATUS", "WEIGHT", "MIN PRICE", "MAX PRICE", ...(tab === "Advanced" ? ["REASSIGN", "AUTO-REASSIGN"] : [])].map((column) => (
            <th key={column} className="border-b border-[#eee] py-2">{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((user) => {
          const row = rowOf(user.id, fallback);
          return (
            <tr key={user.id} className="border-b border-[#f3f3f3]">
              <td className="py-2">
                <div>{user.name}</div>
                <div className="text-[11px] text-[#888]">{user.role === "broker" || user.role === "admin" ? "Broker" : user.role === "lender" ? "Loan Officer" : "Agent"}</div>
              </td>
              <td>
                <select className={inputCls} value={row.status || (user.active ? "YES" : "NO")} onChange={(event) => setRow(user.id, "status", event.target.value, fallback)} aria-label={`${user.name} status`}>
                  <option>YES</option>
                  <option>NO</option>
                </select>
              </td>
              <td><input className={inputCls} value={row.weight} onChange={(event) => setRow(user.id, "weight", event.target.value, fallback)} /></td>
              <td><input className={inputCls} value={money(row.min, "$0")} onChange={(event) => setRow(user.id, "min", event.target.value.replace(/\D/g, ""), fallback)} /></td>
              <td><input className={inputCls} value={money(row.max, "$999,999,999")} onChange={(event) => setRow(user.id, "max", event.target.value.replace(/\D/g, "") || "999999999", fallback)} /></td>
              {tab === "Advanced" ? (
                <>
                  <td>
                    <select className={inputCls} value={row.reassign || "No"} onChange={(event) => setRow(user.id, "reassign", event.target.value, fallback)} aria-label={`${user.name} reassign`}>
                      <option>Yes</option>
                      <option>No</option>
                    </select>
                  </td>
                  <td>
                    <select className={inputCls} value={row.auto || "No"} onChange={(event) => setRow(user.id, "auto", event.target.value, fallback)} aria-label={`${user.name} auto-reassign`}>
                      <option>Yes</option>
                      <option>No</option>
                    </select>
                  </td>
                </>
              ) : null}
            </tr>
          );
        })}
      </tbody>
    </table>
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
          if (saved && typeof saved === "object") setWeights(saved as Record<string, WeightRow>);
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
    if (!error) setMessage("Lead routing updated.");
  }

  function rowOf(id: string, fallback = "17"): WeightRow {
    return weights[id] || { weight: fallback, min: "0", max: "999999999" };
  }

  function setRow(id: string, key: keyof WeightRow, value: string, fallback = "17") {
    setWeights((current) => ({ ...current, [id]: { ...rowOf(id, fallback), [key]: value } }));
  }

  return (
    <section className="mb-4 border border-[#e5e5e5] bg-white p-4">
      <div className="mb-3 flex items-center justify-between border-b border-[#e5e5e5]">
        <div className="flex gap-4 text-[14px]">
          {(["Basic", "Advanced"] as const).map((label) => (
            <button key={label} type="button" className={`pb-2 ${tab === label ? "border-b-2 border-[#1c93b5] font-semibold text-[#1c93b5]" : "text-[#666]"}`} onClick={() => setTab(label)}>{label}</button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" className="inline-flex items-center gap-1 pb-2 text-[13px] text-[#1c93b5]" onClick={() => setOverviewOpen((value) => !value)}>
            <span className="grid h-4 w-4 place-items-center rounded-full border border-[#1c93b5] text-[11px]">i</span>
            Routing Overview
          </button>
          <Btn kind="teal" onClick={() => void updateTable()}>Update</Btn>
        </div>
      </div>
      {overviewOpen ? (
        <p className="mb-3 bg-[#f4fafc] px-3 py-2 text-[13px] text-[#555]">
          New website leads follow the office routing weights below. Agents, loan officers, and listing agents stay in their own tables. Advanced routing adds reassign controls.
        </p>
      ) : null}
      <div className="space-y-4">
        <AgentTable rows={agents.length ? agents : eligible} heading="AGENT" fallback="17" tab={tab} rowOf={rowOf} setRow={setRow} />
        <div>
          <h3 className="text-[13px] font-semibold">Loan Officers</h3>
          <AgentTable rows={lenders} heading="LOAN OFFICER" fallback="0" tab={tab} rowOf={rowOf} setRow={setRow} />
          {!lenders.length ? <p className="text-[12px] text-[#888]">No loan officers on this office.</p> : null}
        </div>
        <div>
          <h3 className="text-[13px] font-semibold">Listing Agents</h3>
          <AgentTable rows={listingAgents} heading="LISTING AGENT" fallback="17" tab={tab} rowOf={rowOf} setRow={setRow} />
          {!listingAgents.length ? <p className="text-[12px] text-[#888]">No listing agents on this office.</p> : null}
        </div>
      </div>
      {message ? <p className="mt-3 text-[13px] text-[#1c93b5]">{message}</p> : null}
    </section>
  );
}
