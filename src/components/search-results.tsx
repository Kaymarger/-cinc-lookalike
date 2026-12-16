"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { PropertyCard } from "@/components/property-card";
import type { Property, SearchFilters } from "@/lib/types";
import { parseShape } from "@/lib/geo";
import { filtersToQuery } from "@/lib/search";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/search";
import { cn } from "@/lib/utils";

const SearchMap = dynamic(
  () =>
    import("@/components/search-map").then((m) => m.SearchMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center bg-[var(--mist)] text-sm text-[var(--ink-muted)]">
        Loading map…
      </div>
    ),
  }
);

export function SearchResults({
  properties,
  stats,
  view = "split",
  filters,
}: {
  properties: Property[];
  stats: {
    count: number;
    avgPrice: number;
    avgSqft: number;
    avgBeds: number;
  };
  view?: "list" | "map" | "split";
  filters?: SearchFilters;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visible, setVisible] = useState(8);
  const [mapReady, setMapReady] = useState(false);
  const showMap = view !== "list";
  const showList = view !== "map";
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setVisible(window.matchMedia("(min-width: 1024px)").matches ? 24 : 8);
  }, [properties.length, properties[0]?.id]);

  useEffect(() => {
    const save = () => {
      const list = document.getElementById("listing-results");
      try {
        sessionStorage.setItem(
          "gvhs-search-list-scroll",
          JSON.stringify({
            list: list?.scrollTop || 0,
            win: window.scrollY || 0,
            href: `${location.pathname}${location.search}`,
            cards: document.querySelectorAll(".card--property2").length,
          })
        );
      } catch {
        /* ignore */
      }
    };
    const onDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest('a[href^="/homedetails"]')) return;
      save();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, []);

  useLayoutEffect(() => {
    let saved: { list: number; win: number; href?: string; cards?: number } | null = null;
    try {
      const raw = sessionStorage.getItem("gvhs-search-list-scroll");
      if (raw) saved = JSON.parse(raw) as { list: number; win: number; href?: string; cards?: number };
    } catch {
      saved = null;
    }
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
    const onScroll = () => apply();
    const listNow = document.getElementById("listing-results");
    listNow?.addEventListener("scroll", onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    const done = window.setTimeout(() => {
      stop = true;
      window.clearInterval(pulse);
      listNow?.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
    }, 3500);
    return () => {
      stop = true;
      window.clearInterval(pulse);
      window.clearTimeout(done);
      listNow?.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
    };
  }, [view, visible, properties.length]);

  useEffect(() => {
    if (!showMap) return;
    const start = () => setMapReady(true);
    const idle = window.requestIdleCallback?.(start, { timeout: 2000 });
    const timer = idle == null ? window.setTimeout(start, 400) : undefined;
    return () => {
      if (idle != null && window.cancelIdleCallback) window.cancelIdleCallback(idle);
      if (timer != null) window.clearTimeout(timer);
    };
  }, [showMap]);

  useEffect(() => {
    if (!selectedId) return;
    const el = cardRefs.current[selectedId];
    const list = document.getElementById("listing-results");
    if (!el || !list) return;
    const elRect = el.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    const visible = elRect.top >= listRect.top && elRect.bottom <= listRect.bottom;
    if (!visible) el.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [selectedId]);

  if (properties.length === 0) {
    const suggestions = [
      { href: "/search?city=Burnaby&maxPrice=1000000", label: "Burnaby under $1M" },
      { href: "/search?city=Vancouver&beds=2", label: "Vancouver 2+ beds" },
      { href: "/search?propertyType=Condo&maxPrice=900000", label: "Condos under $900k" },
      { href: "/search?openHouse=1&weekend=1", label: "This weekend’s open houses" },
      { href: "/search?sort=newest", label: "Newest listings" },
    ];

    return (
      <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-[family-name:var(--font-display)] text-3xl text-[var(--cedar-deep)]">
            No homes match these filters
          </h2>
          <p className="mt-3 text-[var(--ink-muted)]">
            Try widening the price range, removing a city filter, or draw a shape on the map.
          </p>
        </div>
        {showMap ? (
          <div className="mt-6 h-[420px] overflow-hidden border border-border">
            {mapReady ? <SearchMap
              properties={[]}
              selectedId={null}
              onSelect={() => undefined}
              circle={filters?.circleLat != null && filters.circleLng != null && filters.circleKm != null ? { lat: filters.circleLat, lng: filters.circleLng, km: filters.circleKm } : null}
              shape={parseShape(filters?.shape)}
              onShape={filters ? (next) => {
                const shape = next ? next.map((point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`).join(";") : undefined;
                const query = filtersToQuery({ ...filters, shape, circleLat: undefined, circleLng: undefined, circleKm: undefined, page: undefined });
                window.location.assign(`/search${query}`);
              } : undefined}
              onCircle={filters ? (next) => {
                router.push(`/search${filtersToQuery({ ...filters, circleLat: next?.lat, circleLng: next?.lng, circleKm: next?.km, page: undefined })}`);
              } : undefined}
            /> : <div className="h-full bg-[var(--mist)]" />}
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {suggestions.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-full border border-[#d7e0e8] px-3 py-1 text-sm">{item.label}</Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      id="searchListingsContainer"
      className="mx-auto max-w-[1350px] px-4 py-4"
    >
      <div
        id="searchListingHeader"
        className="mb-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex h-12 items-center gap-x-6 overflow-hidden text-sm leading-6 text-[var(--ink-muted)] md:h-6">
          <span>
            Avg price{" "}
            <strong className="font-semibold text-[var(--ink)]">
              {formatPrice(stats.avgPrice)}
            </strong>
          </span>
          <span>
            Avg size{" "}
            <strong className="font-semibold text-[var(--ink)]">
              {stats.avgSqft.toLocaleString()} SqFt
            </strong>
          </span>
          {stats.avgBeds > 0 ? (
            <span>
              Avg beds{" "}
              <strong className="font-semibold text-[var(--ink)]">
                {stats.avgBeds}
              </strong>
            </span>
          ) : null}
        </div>

      </div>

      <div
        className={cn(
          "grid gap-4 lg:gap-6",
          view === "split" ? "lg:grid-cols-2" : "lg:grid-cols-1"
        )}
      >
        <div
          id="listing-results"
          className={cn(
            "max-h-[calc(100vh-13rem)] overflow-y-auto pr-1",
            showMap
              ? "grid grid-cols-1 content-start gap-3 sm:grid-cols-2"
              : "grid grid-cols-1 content-start gap-4 sm:grid-cols-2 xl:grid-cols-3",
            !showList && "hidden",
            !showMap && "mx-auto w-full"
          )}
        >
          {properties.slice(0, visible).map((property, i) => (
            <div
              key={property.id}
              ref={(el) => {
                cardRefs.current[property.id] = el;
              }}
              onMouseEnter={() => setSelectedId(property.id)}
              onFocusCapture={() => setSelectedId(property.id)}
              className={cn(
                "p-1 transition-colors",
                selectedId === property.id && "bg-[#edf5fd]"
              )}
            >
              <PropertyCard
                property={property}
              priority={i === 0}
              eager={i > 0 && i < 3}
                layout="list"
              />
            </div>
          ))}
          {visible < properties.length && (
            <button
              type="button"
              onClick={() => setVisible((n) => n + 24)}
              className="col-span-full h-11 border border-[#1976d2] text-sm font-semibold text-[#1976d2]"
            >
              Show more ({properties.length - visible} left)
            </button>
          )}
        </div>

        {showMap ? (
          <div
            className="sticky top-[5.5rem] h-[calc(100dvh-18rem-var(--cookie-banner-offset,0px))] max-h-[520px] overflow-hidden border border-border bg-[var(--mist)] lg:h-[calc(100vh-13rem)] lg:max-h-none"
          >
            {mapReady ? <SearchMap
              properties={properties}
              selectedId={selectedId}
              circle={filters?.circleLat != null && filters.circleLng != null && filters.circleKm != null ? { lat: filters.circleLat, lng: filters.circleLng, km: filters.circleKm } : null}
              shape={parseShape(filters?.shape)}
              onShape={filters ? (next) => {
                const shape = next ? next.map((point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`).join(";") : undefined;
                const query = filtersToQuery({ ...filters, shape, circleLat: undefined, circleLng: undefined, circleKm: undefined, page: undefined });
                window.location.assign(`/search${query}`);
              } : undefined}
              onCircle={filters ? (next) => {
                router.push(`/search${filtersToQuery({ ...filters, circleLat: next?.lat, circleLng: next?.lng, circleKm: next?.km, page: undefined })}`);
              } : undefined}
              onSelect={(id) => {
                setSelectedId(id);
              }}
            /> : <div className="h-full bg-[var(--mist)]" />}
          </div>
        ) : null}
      </div>
    </div>
  );
}
