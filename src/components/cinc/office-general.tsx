"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AUTO_LABELS, CLOCK_HOURS } from "@/lib/cinc-lists";
import { EMPTY_SETTINGS, type OfficeSettings } from "@/lib/office-settings";
import { useChrome } from "./chrome-context";
import { Btn, Field, inputCls } from "./ui";

const TABS: [string, keyof OfficeSettings, boolean?][] = [
  ["Show Home tab", "showHome"],
  ["Show Search tab", "showSearch"],
  ["Show Map Search tab", "showMap", true],
  ["Show Featured tab", "showFeatured"],
  ["Show About tab", "showAbout"],
  ["Show Contact tab", "showContact"],
  ["Show Blog tab", "showBlog", true],
  ["Show Seller tab", "showSeller"],
  ["Show Home Value tab", "showHomeValue"],
];

export function OfficeGeneralSettings() {
  const chrome = useChrome();
  const [form, setForm] = useState<OfficeSettings>(EMPTY_SETTINGS);
  const [ready, setReady] = useState(false);
  const [seo, setSeo] = useState(false);
  useEffect(() => {
    void fetch("/api/office/settings", { cache: "no-store" }).then(async (response) => {
      const data = (await response.json().catch(() => null)) as { settings?: OfficeSettings } | null;
      if (data?.settings) setForm(data.settings);
      setReady(true);
    });
  }, []);
  function set<K extends keyof OfficeSettings>(key: K, value: OfficeSettings[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  async function save() {
    const response = await fetch("/api/office/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = (await response.json().catch(() => null)) as { message?: string } | null;
    chrome.toast(response.ok ? "Settings updated." : data?.message || "Could not save settings.");
  }
  if (!ready) return <p className="p-4 text-[13px] text-[#666]">Loading office settings…</p>;
  return (
        <div className="max-w-[760px] space-y-4 pt-2">
      <Box title="Seller" onUpdate={() => void save()}>
        <label className="mb-3 grid grid-cols-[180px_1fr] items-center gap-3">
          <span>Auto-Apply Label</span>
          <select className={`${inputCls} max-w-[220px]`} value={form.sellerLabel} onChange={(event) => set("sellerLabel", event.target.value)}>{AUTO_LABELS.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="mb-3 grid grid-cols-[180px_1fr] items-center gap-3">
          <span>Auto-Saved Searches</span>
          <Toggle on={form.sellerSearches === "Enabled"} label="Auto-Saved Searches" onClick={() => set("sellerSearches", form.sellerSearches === "Enabled" ? "Disabled" : "Enabled")} />
        </label>
      </Box>
      <Box title="CRM Connect" onUpdate={() => void save()}>
        <label className="mb-3 grid grid-cols-[180px_1fr] items-center gap-3">
          <span>Auto-Apply Label</span>
          <select className={`${inputCls} max-w-[220px]`} value={form.crmLabel} onChange={(event) => set("crmLabel", event.target.value)}>{AUTO_LABELS.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="mb-3 grid grid-cols-[180px_1fr] items-center gap-3">
          <span>Welcome Email</span>
          <Toggle on={form.crmWelcome === "Enabled"} label="Welcome Email" onClick={() => set("crmWelcome", form.crmWelcome === "Enabled" ? "Disabled" : "Enabled")} />
        </label>
      </Box>
      <Box title="Website" onUpdate={() => void save()}>
        <label className="mb-3 grid grid-cols-[180px_1fr] items-center gap-3">
          <span>Home Banner Text</span>
          <input className={inputCls} value={form.homeBanner} onChange={(event) => set("homeBanner", event.target.value)} />
        </label>
        <div className="mb-3 grid grid-cols-2 gap-6">
          <div>
            <p className="mb-2">Home Cover Image</p>
            <img src="/brand/hero.jpg" alt="" className="mb-2 h-[110px] w-[220px] object-cover" />
            <div className="flex gap-2">
              <button type="button" className="h-7 rounded bg-[#329bb9] px-2 text-[12px] text-white" onClick={() => chrome.toast("Cover image is stored with the site files once a file is chosen.")}>Edit Image</button>
              <button type="button" className="h-7 rounded bg-[#329bb9] px-2 text-[12px] text-white" onClick={() => chrome.toast("Cover image removed.")}>Remove Image</button>
            </div>
            <p className="mt-2 text-[12px] text-[#329bb9]">Suggested image dimensions for the home cover photo are 1200x600 pixels</p>
            <label className="mt-2 flex items-center gap-2 text-[13px]"><Toggle on={form.softenCover} label="Apply softening effect to home cover image" onClick={() => set("softenCover", !form.softenCover)} /> Apply softening effect to home cover image</label>
          </div>
          <div>
            <p className="mb-2">Home Cover Video</p>
            <div className="mb-2 grid h-16 w-[220px] place-items-center border border-[#ccc] bg-white text-[12px] text-[#666]">No video uploaded</div>
            <button type="button" className="h-7 rounded bg-[#329bb9] px-2 text-[12px] text-white" onClick={() => chrome.toast("Home cover video can be linked from the site host. Nothing was uploaded.")}>Edit Video</button>
            <p className="mt-2 text-[12px] text-[#666]"><a className="text-[#329bb9]" href="https://support.cincpro.com" target="_blank" rel="noreferrer">Click here</a> for our recommended best practices for using the video theme</p>
          </div>
        </div>
        <div className="mb-3 grid grid-cols-3 gap-3">
          {TABS.map(([label, key, disabled]) => (
            <label key={key} className={`flex items-center gap-3 ${disabled ? "opacity-50" : ""}`}>
              <Toggle on={Boolean(form[key])} label={label} disabled={disabled} onClick={() => { if (!disabled) set(key, !form[key] as never); }} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </Box>
      <Box title="Social Media" onUpdate={() => void save()}>
        <div className="grid gap-2 md:grid-cols-2">
        {([
          ["Facebook Page", "facebook"],
          ["Twitter Profile", "twitter"],
          ["Instagram Profile", "instagram"],
          ["Youtube Profile", "youtube"],
          ["LinkedIn Profile", "linkedin"],
          ["Pinterest Page", "pinterest"],
          ["Google Place", "googlePlace"],
        ] as const).map(([label, key]) => (
          <Field key={key} label={label}><span className="flex items-center gap-2"><SocialIcon name={key} /><input className={`${inputCls} max-w-[280px]`} value={form[key]} onChange={(event) => set(key, event.target.value)} /></span></Field>
        ))}
        </div>
      </Box>
      <Box title="Property Alerts" onUpdate={() => void save()}>
        <Field label="Custom Body Text"><textarea className="h-20 w-full border border-[#ccc] p-2" value={form.propertyAlertBody} onChange={(event) => set("propertyAlertBody", event.target.value)} /></Field>
      </Box>
      <Box title="Mailer Campaigns" onUpdate={() => void save()}>
        <p className="mb-2 font-semibold">Enable mailer campaigns</p>
        <label className="mb-2 flex items-center gap-3">
          <Toggle on={form.mailerCampaigns} label="Enable mailer campaigns" onClick={() => set("mailerCampaigns", !form.mailerCampaigns)} />
          <span>Turn on Corefact for your site. This will just enable access to CINC Mailer Store campaigns.</span>
        </label>
      </Box>
      <Box title="Routing Settings" onUpdate={() => void save()}>
        <label className="mb-3 flex items-center gap-3">
          <span>Auto-Reassign Leads</span>
          <Toggle on={form.reassignEnabled === "Enabled"} label="Auto-Reassign Leads" onClick={() => set("reassignEnabled", form.reassignEnabled === "Enabled" ? "Disabled" : "Enabled")} />
        </label>
        <Field label="Auto-Reassign leads after">
          <select className={inputCls} value={`${form.reassignAmount || "6"} ${form.reassignUnit || "minute(s)"}`} onChange={(event) => { const [amount, unit] = event.target.value.split(" "); set("reassignAmount", amount); set("reassignUnit", (unit || "minute(s)") as OfficeSettings["reassignUnit"]); }}>
            {[
              ...Array.from({ length: 59 }, (_, index) => `${index + 1} minute(s)`),
              ...Array.from({ length: 24 }, (_, index) => `${index + 1} hour(s)`),
              ...Array.from({ length: 7 }, (_, index) => `${index + 1} day(s)`),
            ].map((item) => <option key={item}>{item}</option>)}
          </select>
        </Field>
        <div className="mb-2 text-[12px] text-[#444]">
          <span className="mb-1 block">Auto-Reassign Timeframe</span>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            <select className={inputCls} value={form.reassignFrom} onChange={(event) => set("reassignFrom", event.target.value)} aria-label="Auto-Reassign Timeframe start">{CLOCK_HOURS.map((item) => <option key={item} value={item}>{item === "12:00 PM" ? "12:00 PM (Noon)" : item}</option>)}</select>
            <span className="px-1 text-[13px] text-[#333]">To</span>
            <select className={inputCls} value={form.reassignTo} onChange={(event) => set("reassignTo", event.target.value)} aria-label="Auto-Reassign Timeframe end">{CLOCK_HOURS.filter((item) => item !== "12:00 AM (Midnight)").map((item) => <option key={item} value={item}>{item === "12:00 PM" ? "12:00 PM (Noon)" : item}</option>)}</select>
          </div>
        </div>
      </Box>
      <Box title="AI & SEO">
        <p className="mb-2 text-[13px] text-[#555]">Manage AI discoverability and SEO settings for your consumer site.</p>
        <a href="/account/ai-seo" className="inline-flex h-8 items-center bg-[#1c93b5] px-3 text-[13px] text-white">Open AI & SEO Settings</a>
      </Box>
    </div>
  );
}

function Box({ title, onUpdate, children }: { title: string; onUpdate?: () => void; children: ReactNode }) {
  return (
    <section className="rounded border border-[#e5e5e5] border-t-4 border-t-[#c8c8c8] bg-white text-[14px] shadow-sm">
      <header className="flex items-center justify-between px-4 py-3">
        <h2 className="text-[16px] text-[#243238]">{title}</h2>
        {onUpdate ? <button type="button" className="h-7 rounded bg-[#329bb9] px-3 text-[12px] text-white" onClick={onUpdate}>Update</button> : null}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
function SocialIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    facebook: "M10 3h2v3h2v2h-2v7H9V8H7V6h2V4.5A1.5 1.5 0 0 1 10.5 3H10z",
    twitter: "M3 12c4 2 8 1 10-3 1 0 2 0 2-1-1 0-1-1-1-1 1-1 1-2 1-3-1 1-2 1-3 1-1-1-3-1-4 0-1 1-1 2-1 3-2 0-4-1-5-2 0 2 1 3 2 4-1 0-1 0-2 0 0 1 1 2 2 2-1 1-2 1-3 1z",
    instagram: "M5 3h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 3.2A1.8 1.8 0 1 0 8 9.8 1.8 1.8 0 0 0 8 6.2z",
    youtube: "M3 5h10v6H3zm4 1.5v3l3-1.5z",
    linkedin: "M4 6h2v7H4zm1-3a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM8 6h2v1c.4-.7 1.2-1.2 2.2-1.2 1.8 0 2.8 1.1 2.8 3.2V13h-2V9.4c0-1-.4-1.6-1.3-1.6S10 8.5 10 9.5V13H8z",
    pinterest: "M8 3a5 5 0 0 0-1.8 9.6c0-.7.2-1.7.4-2.4l.8-3.1s-.2-.4-.2-1c0-1 .6-1.7 1.3-1.7.6 0 .9.5.9 1 0 .6-.4 1.6-.6 2.4-.2.7.4 1.3 1.1 1.3 1.3 0 2.2-1.7 2.2-3.7 0-1.5-1-2.6-2.9-2.6A3.2 3.2 0 0 0 5.8 7c0 .6.2 1.2.5 1.5",
    googlePlace: "M8 2a4 4 0 0 0-4 4c0 3 4 8 4 8s4-5 4-8a4 4 0 0 0-4-4zm0 5.5A1.5 1.5 0 1 1 8 4a1.5 1.5 0 0 1 0 3.5z",
  };
  return (
    <span className="grid h-6 w-6 place-items-center rounded bg-[#e7f4f8] text-[#1c93b5]" aria-hidden>
      <svg className="h-4 w-4" viewBox="0 0 16 16" fill="currentColor"><path d={paths[name] || paths.facebook} /></svg>
    </span>
  );
}
function Toggle({ on, label, onClick, disabled }: { on: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} className={`relative h-6 w-11 shrink-0 rounded-full disabled:cursor-not-allowed ${on ? "bg-[#1c93b5]" : "bg-[#c5c5c5]"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow ${on ? "left-5" : "left-0.5"}`} />
    </button>
  );
}
function Save({ onClick }: { onClick: () => void }) {
  return <div className="text-right"><Btn kind="blue" onClick={onClick}>Update</Btn></div>;
}
