"use client";

import { useEffect, useState } from "react";
import { useChrome } from "./chrome-context";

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
  const [filter, setFilter] = useState("Show All");
  const [type, setType] = useState("");
  const [draft, setDraft] = useState<Vendor | null>(null);
  const [query, setQuery] = useState("");
  const [formError, setFormError] = useState("");
  useEffect(() => {
    if (mode !== "vendors") return;
    void fetch("/api/office/vendors", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { vendors?: Vendor[] } | null;
      setVendors(data?.vendors ?? []);
    });
  }, [mode]);
  if (mode === "people") {
    return (
      <div className="p-6">
        <div className="mb-3 flex items-center gap-2 border-b border-[#333] pb-2">
          <p className="text-[16px] font-bold">Contact List • 0</p>
          <span className="ml-auto grid h-8 w-8 place-items-center border border-[#ccc]" aria-hidden>⌕</span>
        </div>
        <p className="mt-4 text-[16px] text-[#333]">No contacts found. Contacts are created via the Listings Dashboard.</p>
      </div>
    );
  }
  const types = [...new Set(vendors.map((vendor) => vendor.type).filter(Boolean))];
  const shown = vendors.filter((vendor) => (filter !== "Preferred" || vendor.preferred) && (!type || vendor.type === type) && (!query || `${vendor.name} ${vendor.email} ${vendor.company} ${vendor.type}`.toLowerCase().includes(query.toLowerCase())));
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
  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px]">
        <h2 className="mr-2 flex items-center gap-2 text-[16px] font-bold">Vendor List <button type="button" aria-label="Vendor settings" className="text-[14px]" onClick={() => chrome.toast("Vendor settings are on this page.")}>⚙</button></h2>
        <span className="grid h-8 w-8 place-items-center border border-[#ccc]" aria-hidden>⌕</span>
        {["Show All", "Preferred"].map((item) => (
          <button key={item} type="button" className={`border px-2 py-1 ${filter === item ? "border-[#1c93b5] text-[#1c93b5]" : "border-[#ccc] bg-white"}`} onClick={() => setFilter(item)}>{item}{item === "Preferred" ? " ★" : ""}</button>
        ))}
        <select className="h-8 border border-[#ccc] bg-white px-2 text-[13px]" aria-label="Vendor Type" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">Vendor Type</option>
          {types.map((item) => <option key={item}>{item}</option>)}
        </select>
        <input className="ml-auto h-8 w-full max-w-sm border border-[#ccc] bg-white px-2 text-[13px]" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <p className="mb-3 text-[13px] text-[#666]">ALL VENDORS • {shown.length}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="grid h-36 w-full max-w-4xl place-items-center border-2 border-dashed border-[#bbb] text-center text-[#888]" onClick={() => setDraft(blank())}>
          <span className="block text-[13px] font-semibold tracking-wide">ADD VENDOR</span>
          <span className="mt-2 grid h-10 w-10 place-items-center rounded-full border border-[#bbb] text-[22px]">+</span>
        </button>
        {shown.map((vendor) => (
          <article key={vendor.id} className="w-48 border border-[#e5e5e5] bg-white p-2 text-[13px]">
            <p className="font-semibold">{vendor.name}</p>
            <p className="text-[12px] text-[#666]">{vendor.type}</p>
            <p className="truncate text-[12px]">{vendor.email}</p>
            {vendor.cell || vendor.phone ? <p className="text-[12px]">{vendor.cell || vendor.phone}</p> : null}
            <button type="button" className="mt-1 text-[#1c93b5]" onClick={() => void save({ ...vendor, preferred: !vendor.preferred })}>{vendor.preferred ? "★ Preferred" : "Mark preferred"}</button>
            <div className="mt-1 flex gap-2">
              <button type="button" className="text-[#1c93b5]" onClick={() => setDraft(vendor)}>Edit</button>
              <button type="button" className="text-[#d9363e]" onClick={(event) => { event.stopPropagation(); if (window.confirm(`Delete ${vendor.name}?`)) void remove(vendor.id); }}>Delete</button>
            </div>
          </article>
        ))}
      </div>
      {draft ? (
        <form className="mt-4 max-w-lg border border-[#1c93b5] bg-white p-3 text-[13px]" onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
          <p className="mb-2 font-semibold">{draft.id ? "Edit vendor" : "New Vendor"}</p>
          <label className="mb-2 block">Vendor Type*
            <select className="mt-1 h-8 w-full border border-[#ccc] px-2" value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })}>
              <option value="">Choose a type</option>
              {["Inspector", "Lender", "Title", "Attorney", "Contractor", "Other", ...types].filter((item, index, list) => item && list.indexOf(item) === index).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          {([
            ["First Name*", "firstName"],
            ["Last Name*", "lastName"],
            ["Company", "company"],
            ["Cell Phone", "cell"],
            ["Office Phone", "officePhone"],
            ["Primary Email Address*", "email"],
            ["Secondary Email Address", "email2"],
          ] as const).map(([label, key]) => (
            <label key={key} className="mb-2 block">{label}
              <input name={key} className="mt-1 h-8 w-full border border-[#ccc] px-2" value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
            </label>
          ))}
          <label className="mb-2 block">Description
            <textarea className="mt-1 h-16 w-full border border-[#ccc] px-2 py-1" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </label>
          <label className="mb-2 block"><input type="checkbox" checked={draft.preferred} onChange={(event) => setDraft({ ...draft, preferred: event.target.checked })} /> ★ Preferred</label>
          {formError ? <p role="alert" className="mb-2 bg-[#fde7ec] px-2 py-1 text-[#c62828]">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)}>Cancel</button>
            <button type="submit" className="bg-[#1c93b5] px-3 py-1 text-white">Save</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
