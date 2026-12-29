"use client";

import { AiSeoPanel } from "@/components/cinc/office-panels";
import { useOfficeSession } from "@/components/cinc/office-session";
import { ChromeContext } from "@/components/cinc/chrome-context";
import { useMemo, useState, type ReactNode } from "react";

function Gate({ children }: { children: ReactNode }) {
  const office = useOfficeSession();
  if (!office.ready) return <p className="px-4 py-10 text-sm text-[#555]">Checking your office session…</p>;
  if (!office.user) {
    if (typeof window !== "undefined") window.location.replace("/agent/login?next=/account/ai-seo");
    return <p className="px-4 py-10 text-sm text-[#555]">Sign in required.</p>;
  }
  return children;
}

function Frame() {
  const [leadSearch, setLeadSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [rail, setRail] = useState(false);
  const api = useMemo(() => ({
    leadSearch,
    setLeadSearch,
    searchOpen,
    setSearchOpen,
    rail,
    setRail,
    toast: () => undefined,
    openModal: () => undefined,
    closeModal: () => undefined,
  }), [leadSearch, searchOpen, rail]);
  return (
    <ChromeContext.Provider value={api}>
      <Gate>
        <AiSeoPanel />
      </Gate>
    </ChromeContext.Provider>
  );
}

export default function AiSeoSettingsPage() {
  return <Frame />;
}
