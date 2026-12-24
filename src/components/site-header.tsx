"use client";

import { BrandPicture } from "@/components/brand-picture";
import Link from "next/link";
import { useState } from "react";
import { useAuthModal } from "@/components/auth-modal";
import { useOfficeSession } from "@/components/cinc/office-session";
import { useDemoAuth } from "@/lib/demo-auth";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/search", label: "Search Homes" },
  { href: "/featured", label: "Featured" },
  { href: "/about", label: "About" },
  { href: "/contact#inquiry", label: "Contact" },
  { href: "/seller/homeestimate/homevaluation", label: "Home Estimate" },
];

const ACCOUNT = [
  { href: "/my-properties", label: "My Properties" },
  { href: "/dashboard", label: "Dashboard" },
  { href: "/seller/homepulse", label: "HomePulse" },
  { href: "/notebook", label: "My Notebook" },
  { href: "/account/settings", label: "Settings" },
];

const AGENT_MENU = [
  { href: "/dashboard/spa#launchpad/agent", label: "Dashboard", icon: "dashboard" },
  { href: "/seller/homepulse", label: "HomePulse", icon: "homepulse" },
  { href: "/notebook", label: "My Notebook", icon: "notebook" },
  { href: "/dashboard/spa#settings/profile/profile", label: "Settings", icon: "settings" },
] as const;

function AgentIcon({ name }: { name: (typeof AGENT_MENU)[number]["icon"] | "logout" }) {
  const common = "h-4 w-4 shrink-0 text-[#4a5560]";
  if (name === "dashboard") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
        <path d="M3 10.5a5 5 0 1 1 10 0" />
        <path d="M8 10.5 10.5 6.5" />
        <path d="M3 13.5h10" />
      </svg>
    );
  }
  if (name === "homepulse") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
        <path d="M2 11.5 5.2 7.8l2.2 2.4 2.3-4.2L14 9" />
        <path d="M2 13.5h12" />
      </svg>
    );
  }
  if (name === "notebook") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
        <path d="M4 2.5h7.5v11H4z" />
        <path d="M6 2.5v11M6.8 5.5h3.2M6.8 8h3.2" />
      </svg>
    );
  }
  if (name === "settings") {
    return (
      <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
        <circle cx="8" cy="8" r="2" />
        <path d="M8 2.2v1.6M8 12.2v1.6M2.2 8h1.6M12.2 8h1.6M3.8 3.8l1.1 1.1M11.1 11.1l1.1 1.1M12.2 3.8l-1.1 1.1M4.9 11.1l-1.1 1.1" />
      </svg>
    );
  }
  return (
    <svg className={common} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <path d="M6.5 3.5H3.5v9h3" />
      <path d="M7 8h6.2M11 5.5 13.5 8 11 10.5" />
    </svg>
  );
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { ready, user, signOut } = useDemoAuth();
  const office = useOfficeSession();
  const agent = office.user;
  const { openSignup, openLogin } = useAuthModal();

  function close() {
    setMenuOpen(false);
    setMoreOpen(false);
    setAccountOpen(false);
  }

  return (
    <header id="header" className="sticky top-0 z-50 border-t-[3px] border-[#04427d] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.1)]">
      <div className="mx-auto flex min-h-[72px] max-w-[1350px] items-center gap-2 px-4">
        <button
          type="button"
          id="header-icon"
          className="inline-flex h-11 w-11 flex-col items-center justify-center gap-1.5 lg:hidden"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span className="block h-0.5 w-5 bg-[#1f2930]" />
          <span className="block h-0.5 w-5 bg-[#1f2930]" />
          <span className="block h-0.5 w-5 bg-[#1f2930]" />
        </button>

        <Link href="/" prefetch={false} className="shrink-0" onClick={close}>
          <BrandPicture
            name="archibald-logo"
            fallback="png"
            alt="Archibald Real Estate Group"
            width={420}
            height={98}
            className="h-auto w-[148px] max-w-[46vw] object-contain sm:w-[210px]"
          />
        </Link>

        <nav className="ml-auto hidden items-center lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="px-3 py-3 text-[12px] font-bold tracking-[1px] text-[#1f2930] uppercase hover:text-[#3498d8]"
            >
              {item.label}
            </Link>
          ))}
          {ready && user && !agent && (
            <div className="relative">
              <button
                type="button"
                aria-label="A dropdown tab for more site navigation options"
                onClick={() => {
                  setMoreOpen((v) => !v);
                  setAccountOpen(false);
                }}
                className="px-3 py-3 text-[12px] font-bold tracking-[1px] text-[#1f2930] uppercase"
              >
                More
              </button>
              {moreOpen && (
                <div className="absolute top-full left-0 z-50 min-w-[200px] border border-[#dbe3e8] bg-white py-1 shadow-lg">
                  <Link href="/my-properties" className="block px-4 py-2 text-sm text-[#1f2930] hover:bg-[#ebeff2]" onClick={close}>
                    My Properties
                  </Link>
                  <Link href="/alerts" className="block px-4 py-2 text-sm text-[#1f2930] hover:bg-[#ebeff2]" onClick={close}>
                    Saved Searches
                  </Link>
                  <Link href="/compare" className="block px-4 py-2 text-sm text-[#1f2930] hover:bg-[#ebeff2]" onClick={close}>
                    Compare
                  </Link>
                  <Link href="/mortgage" className="block px-4 py-2 text-sm text-[#1f2930] hover:bg-[#ebeff2]" onClick={close}>
                    Mortgage
                  </Link>
                </div>
              )}
            </div>
          )}
        </nav>

        <div className="ml-2 hidden items-center gap-2 lg:flex">
          {agent ? (
              <Link href="/agent" className="px-2 text-[11px] font-bold tracking-[1px] text-[#3498d8] uppercase">
              Office
            </Link>
          ) : null}
          {ready && user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((v) => !v);
                  setMoreOpen(false);
                }}
                className="max-w-[200px] truncate px-3 text-[12px] font-bold tracking-[1px] text-[#1f2930] uppercase"
              >
                {user.name}
              </button>
              {accountOpen && (
                <div className="absolute top-full right-0 z-50 min-w-[200px] border border-[#dbe3e8] bg-white py-1 shadow-lg">
                  {ACCOUNT.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={close}
                      className="block px-4 py-2 text-sm text-[#1f2930] hover:bg-[#ebeff2]"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <button
                    type="button"
                    className="block w-full px-4 py-2 text-left text-sm text-[#1f2930] hover:bg-[#ebeff2]"
                    onClick={() => {
                      signOut();
                      close();
                    }}
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => openLogin()}
                className="px-3 py-3 text-[12px] font-bold tracking-[1px] text-[#1f2930] uppercase hover:text-[#3498d8]"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => openSignup()}
                className="border-2 border-[#3498d8] px-3 py-1.5 text-[12px] font-bold tracking-[1px] text-[#1f2930] uppercase hover:border-[#04427d]"
              >
                Sign up
              </button>
            </div>
          )}
        </div>
      </div>

      {menuOpen && (
        <div className="bg-[#1976d2] px-4 py-4 text-white lg:hidden">
          <nav className="flex flex-col">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={close}
                className="border-b border-white/15 py-3 text-[12px] font-bold tracking-[1px] !text-white uppercase"
              >
                {item.label}
              </Link>
            ))}
            {agent ? (
              <Link href="/agent" onClick={close} className="border-b border-white/15 py-3 text-[12px] font-bold tracking-[1px] !text-white uppercase">
                Office
              </Link>
            ) : null}
            {user &&
              ACCOUNT.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className="border-b border-white/15 py-3 text-[12px] font-bold tracking-[1px] !text-white uppercase"
                >
                  {item.label}
                </Link>
              ))}
            {user ? (
              <button
                type="button"
                className="py-3 text-left text-[12px] font-bold tracking-[1px] uppercase"
                onClick={() => {
                  signOut();
                  close();
                }}
              >
                Logout
              </button>
            ) : (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openLogin();
                  }}
                  className={cn("border border-white px-3 py-2 text-[12px] font-bold tracking-[1px] uppercase")}
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openSignup();
                  }}
                  className="border border-white px-3 py-2 text-[12px] font-bold tracking-[1px] uppercase"
                >
                  Sign up
                </button>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
