"use client";

import { useEffect, useState } from "react";
import { isQaTestAgent } from "@/lib/lead-routing-pick";
import { type OfficeRole } from "@/lib/office-access";
import { useOfficeSession, type OfficeProfile } from "./office-session";
import { loadOfficePrefs, saveOfficePrefs } from "./office-prefs";
import { Btn, inputCls } from "./ui";

const ROUTABLE: OfficeRole[] = ["admin", "broker", "agent", "isa"];

type Mode = "default" | "fixed" | "round_robin" | "source";

export function RoutingPanel({ users }: { users: (OfficeProfile & { routingHidden?: boolean })[] }) {
  const office = useOfficeSession();
  const roster: (OfficeProfile & { routingHidden?: boolean })[] = (users.length ? users : office.user ? [{ ...office.user }] : []).filter((user) => user.active && user.role !== "isa" && !isQaTestAgent(user));
  const eligible = roster.filter((user) => user.active && ROUTABLE.includes(user.role) && !user.routingHidden);
  const [mode, setMode] = useState<Mode>("default");
  const [fixedUserId, setFixedUserId] = useState("");
  const [poolIds, setPoolIds] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<"Basic" | "Advanced" | "Routing Overview">("Basic");
  const [weights, setWeights] = useState<Record<string, { weight: string; min: string; max: string; status?: string; reassign?: string; auto?: string; include?: string; exclude?: string }>>({});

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
        setLoaded(true);
        void loadOfficePrefs().then((prefs) => {
          const saved = prefs.routingWeights;
          if (saved && typeof saved === "object") setWeights(saved as Record<string, { weight: string; min: string; max: string }>);
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(id: string) {
    setPoolIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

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

  return (
    <section className="mb-4 border border-[#e5e5e5] bg-white p-4">
      <div className="mb-2 flex justify-end"><Btn kind="teal" onClick={() => void updateTable()}>Update</Btn></div>
      <div className="mb-3 flex justify-end border-b border-[#e5e5e5] text-[14px]">
        <button type="button" className="pb-2 text-[#1c93b5] underline" onClick={() => setTab(tab === "Routing Overview" ? "Basic" : "Routing Overview")}>Routing Overview</button>
      </div>
      {tab === "Basic" || tab === "Routing Overview" || tab === "Advanced" ? (
        <div className="space-y-4">
          <table className="w-full text-left text-[12px]">
            <thead><tr>{["AGENT", "STATUS", "WEIGHT", "MIN PRICE", "MAX PRICE"].map((column) => <th key={column} className="border-b border-[#eee] py-2">{column}</th>)}</tr></thead>
            <tbody>
              {(roster.length ? roster : []).map((user) => {
                const row = weights[user.id] || { weight: "17", min: "0", max: "999999999" };
                const setRow = (key: "weight" | "min" | "max", value: string) => setWeights((current) => ({ ...current, [user.id]: { ...row, [key]: value } }));
                return (
                  <tr key={user.id} className="border-b border-[#f3f3f3]">
                    <td className="py-2"><div>{user.name}</div><div className="text-[11px] text-[#888]">{user.role === "broker" || user.role === "admin" ? "Broker" : "Agent"}</div></td>
                    <td>
                      <select className={inputCls} defaultValue={user.active ? "YES" : "NO"} aria-label={`${user.name} status`}>
                        <option>YES</option>
                        <option>NO</option>
                      </select>
                    </td>
                    <td><input className={inputCls} value={row.weight} onChange={(event) => setRow("weight", event.target.value)} /></td>
                    <td><input className={inputCls} value={Number(String(row.min).replace(/\D/g, "")) ? `$${Number(String(row.min).replace(/\D/g, "")).toLocaleString("en-US")}` : "$0"} onChange={(event) => setRow("min", event.target.value.replace(/\D/g, ""))} /></td>
                    <td><input className={inputCls} value={Number(String(row.max).replace(/\D/g, "")) ? `$${Number(String(row.max).replace(/\D/g, "")).toLocaleString("en-US")}` : "$999,999,999"} onChange={(event) => setRow("max", event.target.value.replace(/\D/g, "") || "999999999")} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div>
            <h3 className="text-[13px] font-semibold">Loan Officers</h3>
            <table className="mt-1 w-full text-left text-[12px]">
              <thead><tr>{["LOAN OFFICER", "STATUS", "WEIGHT", "MIN PRICE", "MAX PRICE"].map((column) => <th key={column} className="border-b border-[#eee] py-2">{column}</th>)}</tr></thead>
              <tbody>
                {roster.filter((user) => user.role === "lender").map((user) => {
                  const row = weights[user.id] || { weight: "0", min: "0", max: "999999999" };
                  return (
                    <tr key={user.id} className="border-b border-[#f3f3f3]">
                      <td className="py-2"><div>{user.name}</div><div className="text-[11px] text-[#888]">Agent</div></td>
                      <td>{user.active ? "YES" : "NO"}</td>
                      <td>{row.weight}</td>
                      <td>$0</td>
                      <td>$999,999,999</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!roster.some((user) => user.role === "lender") ? <p className="text-[12px] text-[#888]">No loan officers on this office.</p> : null}
            <h3 className="mt-3 text-[13px] font-semibold">Listing Agents</h3>
            <table className="mt-1 w-full text-left text-[12px]">
              <thead><tr>{["LISTING AGENT", "STATUS", "WEIGHT", "MIN PRICE", "MAX PRICE"].map((column) => <th key={column} className="border-b border-[#eee] py-2">{column}</th>)}</tr></thead>
              <tbody>
                {roster.filter((user) => user.role === "agent" || user.role === "broker" || user.role === "admin").map((user) => {
                  const row = weights[user.id] || { weight: "17", min: "0", max: "999999999" };
                  return (
                    <tr key={user.id} className="border-b border-[#f3f3f3]">
                      <td className="py-2"><div>{user.name}</div><div className="text-[11px] text-[#888]">{user.role === "broker" || user.role === "admin" ? "Broker" : "Agent"}</div></td>
                      <td>{user.active ? "YES" : "NO"}</td>
                      <td>{row.weight}</td>
                      <td>$0</td>
                      <td>$999,999,999</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!roster.some((user) => user.role === "agent" || user.role === "broker" || user.role === "admin") ? <p className="text-[12px] text-[#888]">No listing agents on this office.</p> : null}
          </div>
        </div>
      ) : null}
      {false ? <div className="mt-3 space-y-2 text-[13px]">
        <div className="mb-3 flex flex-wrap gap-3 text-[13px]">
          <label>Routing Overflow <select className={inputCls} defaultValue="Office default"><option>Office default</option><option>Hold</option></select></label>
          <label>Sink or Swim <select className={inputCls} defaultValue="Off"><option>Off</option><option>On</option></select></label>
          <label className="flex items-center gap-1"><input type="checkbox" /> Normalized Sources</label>
        </div>
        <div className="overflow-auto">
          <table className="w-full min-w-[980px] text-left text-[12px]">
            <thead><tr>{["AGENT", "STATUS", "REASSIGN", "AUTO-REASSIGN", "WEIGHT", "LEAD CAP", "MIN", "MAX", "INCLUDED", "EXCLUDED"].map((column) => <th key={column} className="border-b px-2 py-2 whitespace-nowrap">{column}</th>)}</tr></thead>
            <tbody>
              {roster.map((user) => {
                const row = weights[user.id] || { weight: "17", min: "0", max: "999999999", status: "Yes", reassign: "No", auto: "No", include: "", exclude: "" };
                const setRow = (key: "weight" | "min" | "max" | "status" | "reassign" | "auto" | "include" | "exclude", value: string) => setWeights((current) => ({ ...current, [user.id]: { ...row, [key]: value } }));
                const pill = (key: "status" | "reassign" | "auto", fallback: string) => {
                  const on = (row[key] || fallback) === "Yes";
                  return (
                    <button type="button" className={`h-6 rounded-full px-2 text-[11px] font-semibold text-white ${on ? "bg-[#2e9e5b]" : "bg-[#b0b0b0]"}`} onClick={() => setRow(key, on ? "No" : "Yes")}>{on ? "Yes" : "No"}</button>
                  );
                };
                return (
                  <tr key={user.id} className="border-b border-[#f3f3f3]">
                    <td className="px-2 py-2 whitespace-nowrap">{user.name}</td>
                    <td>{pill("status", "Yes")}</td>
                    <td>{pill("reassign", "No")}</td>
                    <td>{pill("auto", "No")}</td>
                    <td><input className={inputCls} value={row.weight} onChange={(event) => setRow("weight", event.target.value)} /></td>
                    <td><input className={inputCls} defaultValue="0" /></td>
                    <td><input className={inputCls} value={Number(String(row.min).replace(/\D/g, "")) ? `$${Number(String(row.min).replace(/\D/g, "")).toLocaleString("en-US")}` : "$0"} onChange={(event) => setRow("min", event.target.value.replace(/\D/g, ""))} /></td>
                    <td><input className={inputCls} value={Number(String(row.max).replace(/\D/g, "")) ? `$${Number(String(row.max).replace(/\D/g, "")).toLocaleString("en-US")}` : "$999,999,999"} onChange={(event) => setRow("max", event.target.value.replace(/\D/g, "") || "999999999")} /></td>
                    <td>
                      <select className={inputCls} value={row.include || ""} onChange={(event) => setRow("include", event.target.value)}>
                        <option value="">Included sources</option>
                        <option>Website</option><option>Phone</option><option>Partner</option><option>Open house</option>
                      </select>
                    </td>
                    <td>
                      <select className={inputCls} value={row.exclude || ""} onChange={(event) => setRow("exclude", event.target.value)}>
                        <option value="">Excluded sources</option>
                        <option>Website</option><option>Phone</option><option>Partner</option><option>Open house</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div> : null}
      {message ? <p className="mt-3 text-[13px] text-[#1c93b5]">{message}</p> : null}
    </section>
  );
}
