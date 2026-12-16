"use client";

import { Suspense, useEffect, useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { loadMetaLibrary, pageViewKey, scheduleAdsLibraries, trackMetaPageView } from "@/lib/ads-load";
import { isPublicLeadPath, pixelEventsForLead, safeSearchString } from "@/lib/meta-pixel-events";
import { metaPixelId } from "@/lib/meta-pixel";
import type { SearchFilters } from "@/lib/types";

type Fbq = (...args: unknown[]) => void;

function fbq(): Fbq | null {
  if (typeof window === "undefined") return null;
  const fn = (window as Window & { fbq?: Fbq }).fbq;
  return typeof fn === "function" ? fn : null;
}

export function trackMeta(event: string, params?: Record<string, string | string[]>) {
  const track = fbq();
  if (!track) return;
  if (params) track("track", event, params);
  else track("track", event);
}

export function trackStoredLead(source: string) {
  for (const item of pixelEventsForLead(source)) trackMeta(item.event, item.params);
}

function PageViews() {
  const pathname = usePathname() || "/";
  const search = useSearchParams().toString();
  const id = metaPixelId();

  useLayoutEffect(() => {
    if (!isPublicLeadPath(pathname)) return;
    trackMetaPageView(id, pageViewKey(window.location.pathname, window.location.search));
  }, [id, pathname, search]);

  return null;
}

export function MetaPixel() {
  const pathname = usePathname() || "/";
  useEffect(() => {
    if (!isPublicLeadPath(pathname)) return;
    return scheduleAdsLibraries(() => loadMetaLibrary());
  }, [pathname]);
  if (!isPublicLeadPath(pathname)) return null;
  const id = metaPixelId();
  return (
    <>
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          alt=""
          src={`https://www.facebook.com/tr?id=${id}&ev=PageView&noscript=1`}
        />
      </noscript>
      <Suspense fallback={null}>
        <PageViews />
      </Suspense>
    </>
  );
}

export function TrackPropertySearch({ filters }: { filters: SearchFilters }) {
  const key = [
    filters.q,
    filters.city,
    filters.propertyType,
    filters.beds,
    filters.baths,
    filters.minPrice,
    filters.maxPrice,
  ]
    .filter((part) => part !== undefined && part !== "")
    .join(" ");

  useEffect(() => {
    trackMeta("Search", { search_string: safeSearchString(key) });
  }, [key]);

  return null;
}
