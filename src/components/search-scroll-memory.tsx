"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const KEY = "gvhs-search-list-scroll";

type Saved = { list: number; win: number; href?: string; cards?: number };

function read(): Saved | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function write(value: Saved) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* storage can be blocked */
  }
}

function current(): Saved {
  const list = document.getElementById("listing-results");
  return {
    list: list ? list.scrollTop : 0,
    win: window.scrollY || 0,
    href: `${location.pathname}${location.search}`,
    cards: document.querySelectorAll(".card--property2").length,
  };
}

export function SearchScrollMemory() {
  const pathname = usePathname();

  useEffect(() => {
    let dropTimer = 0;
    const onScroll = (event: Event) => {
      if (!location.pathname.startsWith("/search")) return;
      const list = document.getElementById("listing-results");
      const target = event.target;
      const fromList = list != null && target === list;
      const fromDocument =
        target === document || target === document.documentElement || target === document.body;
      if (!fromList && !fromDocument) return;
      const next = current();
      const stored = read();
      if (stored && stored.href === next.href && stored.list > 80 && next.list < stored.list - 80) {
        window.clearTimeout(dropTimer);
        const kept = stored.list;
        dropTimer = window.setTimeout(() => {
          if (!location.pathname.startsWith("/search")) return;
          const now = current();
          if (now.href === stored.href && now.list < kept - 80) write(now);
        }, 1200);
        return;
      }
      window.clearTimeout(dropTimer);
      write(next);
    };
    const onDown = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('a[href*="/homedetails"]')) window.clearTimeout(dropTimer);
    };
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", onDown, true);
    const onHide = () => window.clearTimeout(dropTimer);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pagehide", onHide);
      window.clearTimeout(dropTimer);
    };
  }, []);

  useEffect(() => {
    if (pathname !== "/search") return;
    const saved = read();
    const here = `${location.pathname}${location.search}`;
    if (!saved || (saved.href && saved.href !== here)) return;
    const listTarget = Number(saved.list) || 0;
    const windowTarget = Number(saved.win) || 0;
    const needCards = Math.max(1, saved.cards || 1);
    if (listTarget <= 0 && windowTarget <= 0) return;
    let stop = false;
    const apply = () => {
      if (stop) return;
      const list = document.getElementById("listing-results");
      const count = list?.querySelectorAll(".card--property2").length || 0;
      if (!list || count < needCards) return;
      if (listTarget > 0 && Math.abs(list.scrollTop - listTarget) > 2) list.scrollTop = listTarget;
      if (windowTarget > 0 && Math.abs(window.scrollY - windowTarget) > 2) window.scrollTo(0, windowTarget);
    };
    apply();
    const pulse = window.setInterval(apply, 50);
    const done = window.setTimeout(() => {
      stop = true;
      window.clearInterval(pulse);
    }, 4000);
    return () => {
      stop = true;
      window.clearInterval(pulse);
      window.clearTimeout(done);
    };
  }, [pathname]);

  return null;
}
