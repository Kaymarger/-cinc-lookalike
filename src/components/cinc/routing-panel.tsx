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

export function RoutingPanel({ users }: { users: (OfficeProfile & { routingHidden?: boolean })[] }) {
  const office = useOfficeSession();
  const roster: (OfficeProfile & { routingHidden?: boolean })[] = (users.length ? users : office.user ? [{ ...office.user }] : []).filter((user) => user.active && user.role !== "isa" && !isQaTestAgent(user));
  const eligible = roster.filter((user) => user.active && ROUTABLE.includes(user.role) && !user.routingHidden);
  const [mode, setMode] = useState<Mode>("default");
  const [fixedUserId, setFixedUserId] = useState("");
  const [poolIds, setPoolIds] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<"Basic" | "Advanced">("Basic");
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

  function rowOf(id: string): WeightRow {
    return weights[id] || { weight: "17", min: "0", max: "999999999" };
  }

  function setRow(id: string, key: keyof WeightRow, value: string) {
    setWeights((current) => ({ ...current, [id]: { ...rowOf(id), [key]: value } }));
  }

  return (
    <section className="mb-4 border border-[#e5e5e5] bg-white p-4">
      <div className="mb-3 flex items-center justify-between border-b border-[#e5e5e5]">
        <div className="flex gap-4 text-[14px]">
          {(["Basic", "Advanced"] as const).map((label) => (
            <button key={label} type="button" className={`pb-2 ${tab === label ? "border-b-2 border-[#1c93b5] font-semibold text-[#1c93b5]" : "text-[#666]"}`} onClick={() => setTab(label)}>{label}</button>
          ))}
        </div>
        <Btn kind="teal" onClick={() => void updateTable()}>Update</Btn>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {(roster.length ? roster : eligible).map((user) => {
          const row = rowOf(user.id);
          return (
            <article key={user.id} className="border border-[#e5e5e5] bg-white p-3 text-[13px]">
              <p className="font-semibold text-[#243238]">{user.name}</p>
              <p className="text-[12px] text-[#888]">{user.role === "broker" || user.role === "admin" ? "Broker" : "Agent"} · Weight {row.weight}%</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label>Status
                  <select className={inputCls} value={row.status || (user.active ? "YES" : "NO")} onChange={(event) => setRow(user.id, "status", event.target.value)} aria-label={`${user.name} status`}>
                    <option>YES</option>
                    <option>NO</option>
                  </select>
                </label>
                <label>Weight
                  <input className={inputCls} value={row.weight} onChange={(event) => setRow(user.id, "weight", event.target.value)} />
                </label>
                <label>Min Price
                  <input className={inputCls} value={Number(String(row.min).replace(/\D/g, "")) ? `$${Number(String(row.min).replace(/\D/g, "")).toLocaleString("en-US")}` : "$0"} onChange={(event) => setRow(user.id, "min", event.target.value.replace(/\D/g, ""))} />
                </label>
                <label>Max Price
                  <input className={inputCls} value={Number(String(row.max).replace(/\D/g, "")) ? `$${Number(String(row.max).replace(/\D/g, "")).toLocaleString("en-US")}` : "$999,999,999"} onChange={(event) => setRow(user.id, "max", event.target.value.replace(/\D/g, "") || "999999999")} />
                </label>
              </div>
              {tab === "Advanced" ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <label>Reassign
                    <select className={inputCls} value={row.reassign || "No"} onChange={(event) => setRow(user.id, "reassign", event.target.value)}><option>Yes</option><option>No</option></select>
                  </label>
                  <label>Auto-Reassign
                    <select className={inputCls} value={row.auto || "No"} onChange={(event) => setRow(user.id, "auto", event.target.value)}><option>Yes</option><option>No</option></select>
                  </label>
                  <label>Included sources
                    <input className={inputCls} value={row.include || ""} onChange={(event) => setRow(user.id, "include", event.target.value)} />
                  </label>
                  <label>Excluded sources
                    <input className={inputCls} value={row.exclude || ""} onChange={(event) => setRow(user.id, "exclude", event.target.value)} />
                  </label>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {message ? <p className="mt-3 text-[13px] text-[#1c93b5]">{message}</p> : null}
    </section>
  );
}
