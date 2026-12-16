"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

/** Loads gtag.js on idle or as soon as a signup needs it. lazyOnload avoids a head preload. */
export function AdsLibraries({ tagId }: { tagId: string }) {
  const [load, setLoad] = useState(false);

  useEffect(() => {
    const start = () => {
      if ((window as Window & { __gvhsAdsOptOut?: boolean }).__gvhsAdsOptOut) return;
      queueMicrotask(() => setLoad(true));
    };
    const timer = window.setTimeout(start, 20000);
    window.addEventListener("pointerdown", start, { once: true, passive: true });
    window.addEventListener("keydown", start, { once: true });
    window.addEventListener("gvhs-consent", start);
    window.addEventListener("gvhs-load-ads", start);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      window.removeEventListener("gvhs-consent", start);
      window.removeEventListener("gvhs-load-ads", start);
    };
  }, []);

  if (!load || !tagId) return null;
  return <Script src={`https://www.googletagmanager.com/gtag/js?id=${tagId}`} strategy="lazyOnload" />;
}
