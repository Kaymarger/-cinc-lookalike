"use client";

import { useEffect, useState } from "react";
import { useChrome } from "./chrome-context";
import { IconGear } from "./ui";

type Vendor = {
  id: string;
  name: string;
  type: string;
  preferred: boolean;
  phone: string;
  notes: string;
  firstName: string;
  lastName: string;
  company: string;
  cell: string;
  officePhone: string;
  email: string;
  email2: string;
  description: string;
};

const blank = (): Vendor => ({
  id: "", name: "", type: "", preferred: false, phone: "", notes: "",
  firstName: "", lastName: "", company: "", cell: "", officePhone: "", email: "", email2: "", description: "",
});

export function ContactsView({ mode }: { mode: "vendors" | "people" }) {
  const chrome = useChrome();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [vendorsReady, setVendorsReady] = useState(false);
  const [filter, setFilter] = useState("Show All");
  const [type, setType] = useState("");
  const [draft, setDraft] = useState<Vendor | null>(null);
  const [query, setQuery] = useState("");
  const [formError, setFormError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    if (mode !== "vendors") return;
    void fetch("/api/office/vendors", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { vendors?: Vendor[] } | null;
      setVendors(data?.vendors ?? []);
    }).finally(() => setVendorsReady(true));
  }, [mode]);
  if (mode === "people") {
    return (
      <div className="p-6">
        <div className="mb-3 flex items-center gap-2 border-b border-[#333] pb-2">
          <p className="text-[16px] font-bold">ALL CONTACTS • 0</p>
        </div>
        <p className="mt-4 text-[16px] text-[#333]">No contacts found. Contacts are created via the Listings Dashboard.</p>
      </div>
    );
  }
  const types = [...new Set(["Inspector", "Lender", "Title", "Attorney", "Contractor", "Other", ...vendors.map((vendor) => vendor.type).filter(Boolean)])];
  const needle = (chrome.leadSearch || query).trim().toLowerCase();
  const shown = vendors.filter((vendor) => (filter !== "Preferred" || vendor.preferred) && (!type || vendor.type === type) && (!needle || `${vendor.name} ${vendor.email} ${vendor.company} ${vendor.type}`.toLowerCase().includes(needle)));
  async function save(vendor: Vendor) {
    setFormError("");
    if (!vendor.type.trim() || !vendor.firstName.trim() || !vendor.lastName.trim() || !vendor.email.trim()) {
      setFormError("Enter a vendor type, first name, last name, and primary email.");
      return;
    }
    try {
    const response = await fetch(vendor.id ? `/api/office/vendors/${vendor.id}` : "/api/office/vendors", {
      method: vendor.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(vendor),
    });
    const data = (await response.json().catch(() => null)) as { vendor?: Vendor; message?: string } | null;
    if (!response.ok || !data?.vendor) {
      const message = data?.message || "Could not save that vendor.";
      setFormError(message);
      chrome.toast(message);
      return;
    }
    const saved = { ...data.vendor, name: data.vendor.name || `${vendor.firstName} ${vendor.lastName}`.trim() };
    setVendors((current) => current.some((item) => item.id === saved.id) ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
    setDraft(null);
    const fresh = await fetch("/api/office/vendors", { cache: "no-store" }).then(async (list) => ((await list.json().catch(() => null)) as { vendors?: Vendor[] } | null)?.vendors);
    if (fresh) setVendors(fresh);
    chrome.toast("Vendor saved.");
    } catch {
      setFormError("Could not save that vendor.");
      chrome.toast("Could not save that vendor.");
    }
  }
  async function remove(id: string) {
    const response = await fetch(`/api/office/vendors/${id}`, { method: "DELETE" });
    if (!response.ok) {
      chrome.toast("Could not delete that vendor.");
      return;
    }
    setVendors((current) => current.filter((item) => item.id !== id));
  }
  const field = "h-8 w-full border-0 border-b border-[#ccc] bg-transparent px-1 text-[13px] outline-none";
  return (
    <div className="p-4">
      <div className="mb-4 inline-flex overflow-hidden border border-[#ccc] text-[13px]">
        <button type="button" className={`px-3 py-1.5 ${filter === "Show All" ? "bg-[#1c93b5] text-white" : "bg-white"}`} onClick={() => setFilter("Show All")}>Show All</button>
        <button type="button" className={`border-l border-[#ccc] px-3 py-1.5 ${filter === "Preferred" ? "bg-[#1c93b5] text-white" : "bg-white"}`} onClick={() => setFilter("Preferred")}>★ Preferred</button>
        <select className={`border-l border-[#ccc] px-2 ${type ? "bg-[#1c93b5] text-white" : "bg-white"}`} aria-label="Vendor Type" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">Vendor Type</option>
          {types.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <p className="mb-3 flex items-center border-b-2 border-[#333] pb-2 text-[14px] font-semibold text-[#333]">ALL VENDORS • {vendorsReady ? shown.length : "…"}<button type="button" aria-label="Vendor settings" className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-[#1c93b5] text-white" onClick={() => setSettingsOpen(true)}><IconGear /></button></p>
      {!vendorsReady ? <p className="text-[13px] text-[#666]">Loading vendors…</p> : null}
      {settingsOpen ? (
        <div className="mb-3 border border-[#e5e5e5] bg-white p-3 text-[13px]">
          <p className="font-semibold">Vendor settings</p>
          <label className="mt-2 block">Default vendor type
            <select className="mt-1 h-8 border border-[#ccc] px-2" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">Any</option>
              {types.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <button type="button" className="mt-2 text-[#1c93b5]" onClick={() => setSettingsOpen(false)}>Close</button>
        </div>
      ) : null}
      <div className="grid gap-3 md:grid-cols-3">
        {draft && !draft.id ? (
          <form className="bg-[#f3f3f3] p-3 text-[13px]" onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
            <p className="mb-3 bg-[#1c93b5] px-3 py-2 font-semibold text-white">New Vendor</p>
            <select className={`${field} mb-2`} value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })}>
              <option value="">Vendor Type*</option>
              {["Inspector", "Lender", "Title", "Attorney", "Contractor", "Other", ...types].filter((item, index, list) => item && list.indexOf(item) === index).map((item) => <option key={item}>{item}</option>)}
            </select>
            <div className="mb-2 grid grid-cols-2 gap-2">
              <input className={field} placeholder="First Name*" value={draft.firstName} onChange={(event) => setDraft({ ...draft, firstName: event.target.value })} />
              <input className={field} placeholder="Last Name*" value={draft.lastName} onChange={(event) => setDraft({ ...draft, lastName: event.target.value })} />
            </div>
            <input className={`${field} mb-2`} placeholder="Company" value={draft.company} onChange={(event) => setDraft({ ...draft, company: event.target.value })} />
            <div className="mb-2 grid grid-cols-2 gap-2">
              <input className={field} placeholder="Cell Phone" value={draft.cell} onChange={(event) => setDraft({ ...draft, cell: event.target.value })} />
              <input className={field} placeholder="Office Phone" value={draft.officePhone} onChange={(event) => setDraft({ ...draft, officePhone: event.target.value })} />
            </div>
            <input className={`${field} mb-2`} placeholder="Primary Email Address*" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} />
            <input className={`${field} mb-2`} placeholder="Secondary Email Address" value={draft.email2} onChange={(event) => setDraft({ ...draft, email2: event.target.value })} />
            <textarea className="mb-2 h-16 w-full border-0 border-b border-[#ccc] bg-transparent px-1" placeholder="Description" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
            {formError ? <p role="alert" className="mb-2 bg-[#fde7ec] px-2 py-1 text-[#c62828]">{formError}</p> : null}
            <div className="flex justify-end gap-3">
              <button type="button" className="text-[13px] font-semibold tracking-wide text-[#1c93b5]" onClick={() => setDraft(null)}>CANCEL</button>
              <button type="submit" className="text-[13px] font-semibold tracking-wide text-[#1c93b5]">SAVE</button>
            </div>
          </form>
        ) : (
          <button type="button" className="grid h-40 place-items-center border border-dashed border-[#bbb] bg-white text-center text-[#888]" onClick={() => setDraft(blank())}>
            <span className="block text-[13px] font-semibold tracking-wide">ADD VENDOR</span>
            <span className="mt-2 grid h-12 w-12 place-items-center rounded-full bg-[#c8c8c8] text-[28px] text-white">+</span>
          </button>
        )}
        {shown.map((vendor) => (
          <article key={vendor.id} className="border border-[#e5e5e5] bg-white p-3 text-[13px]">
            <p className="font-semibold">{vendor.name}</p>
            <p className="text-[12px] text-[#666]">{vendor.type}</p>
            <p className="truncate text-[12px]">{vendor.email}</p>
            {vendor.cell || vendor.phone ? <p className="text-[12px]">{vendor.cell || vendor.phone}</p> : null}
            <button type="button" className="mt-1 border border-[#ccc] bg-white px-2 py-0.5 text-[12px]" onClick={() => void save({ ...vendor, preferred: !vendor.preferred })}>{vendor.preferred ? "Preferred" : "Mark preferred"}</button>
            <div className="mt-1 flex gap-2">
              <button type="button" className="text-[#1c93b5]" onClick={() => setDraft(vendor)}>Edit</button>
              <button type="button" className="text-[#d9363e]" onClick={(event) => { event.stopPropagation(); if (window.confirm(`Delete ${vendor.name}? This cannot be undone.`)) void remove(vendor.id); }}>Delete</button>
            </div>
          </article>
        ))}
      </div>
      {draft?.id ? (
        <form className="mt-4 max-w-lg bg-[#f3f3f3] p-3 text-[13px]" onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
          <p className="mb-3 bg-[#1c93b5] px-3 py-2 font-semibold text-white">Edit Vendor</p>
          <select className={`${field} mb-2`} value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })}>
            {types.map((item) => <option key={item}>{item}</option>)}
          </select>
          <div className="mb-2 grid grid-cols-2 gap-2">
            <input className={field} value={draft.firstName} onChange={(event) => setDraft({ ...draft, firstName: event.target.value })} />
            <input className={field} value={draft.lastName} onChange={(event) => setDraft({ ...draft, lastName: event.target.value })} />
          </div>
          <input className={`${field} mb-2`} value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} />
          {formError ? <p role="alert" className="mb-2 bg-[#fde7ec] px-2 py-1 text-[#c62828]">{formError}</p> : null}
          <div className="flex justify-end gap-3">
            <button type="button" className="text-[#1c93b5]" onClick={() => setDraft(null)}>CANCEL</button>
            <button type="submit" className="text-[#1c93b5]">SAVE</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
