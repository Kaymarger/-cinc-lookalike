"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { scheduleAdsLibraries } from "@/lib/ads-load";

/** Loads gtag.js on the first idle moment, or as soon as a signup needs it. lazyOnload avoids a head preload. */
export function AdsLibraries({ tagId }: { tagId: string }) {
  const [load, setLoad] = useState(false);

  useEffect(() => {
    return scheduleAdsLibraries(() => {
      if ((window as Window & { __gvhsAdsOptOut?: boolean }).__gvhsAdsOptOut) return;
      queueMicrotask(() => setLoad(true));
    });
  }, []);

  if (!load || !tagId) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${tagId}`} strategy="lazyOnload" />;
}
