type Gtag = (...args: unknown[]) => void;
type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
};

type AdsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  fbq?: Fbq;
  _fbq?: Fbq;
  __gvhsGtagConfigured?: boolean;
  __gvhsGtagLoading?: boolean;
  __gvhsMetaInited?: boolean;
  __gvhsMetaLoading?: boolean;
  __gvhsAdsOptOut?: boolean;
  __gvhsPageViewId?: string;
  __gvhsLastPageViewKey?: string;
  __gvhsPageViewQueued?: boolean;
  __gvhsSentPageViews?: Record<string, 1>;
};

function adsWindow(): AdsWindow {
  return window as AdsWindow;
}

/** Queue Google commands before gtag.js arrives. The library replays dataLayer once. */
export function installGtagStub(): Gtag {
  const w = adsWindow();
  w.dataLayer = w.dataLayer || [];
  if (typeof w.gtag !== "function") {
    function gtag(this: unknown) {
      w.dataLayer?.push(arguments);
    }
    w.gtag = gtag as unknown as Gtag;
  }
  return w.gtag;
}

export function loadGtagLibrary(id: string) {
  const w = adsWindow();
  if (!id || w.__gvhsAdsOptOut || w.__gvhsGtagLoading) return;
  if (document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) return;
  w.__gvhsGtagLoading = true;
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  script.dataset.gvhsGtag = "1";
  document.head.appendChild(script);
}

export function installFbqStub(): Fbq {
  const w = adsWindow();
  if (w.fbq) return w.fbq;
  function fbq(this: unknown) {
    const fn = fbq as unknown as Fbq;
    if (fn.callMethod) fn.callMethod.apply(fbq, arguments as unknown as unknown[]);
    else fn.queue.push(arguments);
  }
  const queued = fbq as unknown as Fbq;
  queued.push = queued;
  queued.loaded = true;
  queued.version = "2.0";
  queued.queue = [];
  w.fbq = queued;
  if (!w._fbq) w._fbq = queued;
  return queued;
}

function flushQueuedFbq() {
  const fbq = adsWindow().fbq;
  if (!fbq || typeof fbq.callMethod !== "function" || !fbq.queue?.length) return;
  const pending = fbq.queue.slice();
  fbq.queue.length = 0;
  for (const args of pending) fbq.callMethod.apply(fbq, args as unknown as unknown[]);
}

function attachMetaLibrary() {
  const w = adsWindow();
  if (w.__gvhsAdsOptOut || w.__gvhsMetaLoading) return;
  if (document.querySelector('script[src*="connect.facebook.net/en_US/fbevents.js"]')) return;
  w.__gvhsMetaLoading = true;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  script.dataset.gvhsMeta = "1";
  script.onload = () => {
    flushQueuedFbq();
    window.setTimeout(flushQueuedFbq, 0);
  };
  document.head.appendChild(script);
}

export function loadMetaLibrary() {
  const w = adsWindow();
  if (w.__gvhsAdsOptOut || w.__gvhsMetaLoading) return;
  if (document.querySelector('script[src*="connect.facebook.net/en_US/fbevents.js"]')) return;
  // The inline bootstrap queues PageView before this may insert the library.
  // On a long listing page the library used to start first and drop that hit.
  if (!w.__gvhsPageViewQueued) {
    const start = () => {
      window.removeEventListener("gvhs-pageview-queued", start);
      attachMetaLibrary();
    };
    window.addEventListener("gvhs-pageview-queued", start);
    window.setTimeout(start, 2000);
    return;
  }
  attachMetaLibrary();
}

export function markGtagConfigured() {
  adsWindow().__gvhsGtagConfigured = true;
}

export function gtagIsConfigured(): boolean {
  return Boolean(adsWindow().__gvhsGtagConfigured);
}

export function markMetaInited() {
  adsWindow().__gvhsMetaInited = true;
}

export function metaIsInited(): boolean {
  return Boolean(adsWindow().__gvhsMetaInited);
}

export function pageViewEventId(): string {
  return adsWindow().__gvhsPageViewId || "";
}

/** Same key for the inline bootstrap and later route changes. */
export function pageViewKey(pathname: string, search = ""): string {
  const query = search.startsWith("?") ? search.slice(1) : search;
  return query ? `${pathname}?${query}` : pathname || "/";
}

/**
 * Queue one PageView for this URL. The first call also inits the pixel and
 * keeps the landing event id so it matches the server CAPI event.
 * Later URLs get their own PageView and do not reuse that id.
 */
export function trackMetaPageView(pixelId: string, key: string) {
  const w = adsWindow();
  if (w.__gvhsAdsOptOut || !pixelId || !key) return;
  w.__gvhsSentPageViews = w.__gvhsSentPageViews || {};
  if (w.__gvhsSentPageViews[key] || w.__gvhsLastPageViewKey === key) {
    w.__gvhsLastPageViewKey = key;
    return;
  }
  w.__gvhsSentPageViews[key] = 1;
  const fbq = installFbqStub();
  w.__gvhsLastPageViewKey = key;
  if (!w.__gvhsMetaInited) {
    fbq("init", pixelId);
    const eventId = w.__gvhsPageViewId;
    if (eventId) fbq("track", "PageView", {}, { eventID: eventId });
    else fbq("track", "PageView");
    w.__gvhsMetaInited = true;
    return;
  }
  fbq("track", "PageView");
}

/** First idle after the page is interactive, or 2.5s if the browser stays busy. */
export const ADS_IDLE_TIMEOUT_MS = 2500;

/**
 * Load ad libraries on the first idle moment, or on the first tap or keypress
 * if that happens sooner. A signup still loads them immediately through gvhs-load-ads.
 * The callback runs once.
 */
export function scheduleAdsLibraries(start: () => void): () => void {
  let started = false;
  const run = () => {
    if (started) return;
    started = true;
    start();
  };
  const idle = window.requestIdleCallback?.(run, { timeout: ADS_IDLE_TIMEOUT_MS });
  const timer = idle == null ? window.setTimeout(run, ADS_IDLE_TIMEOUT_MS) : undefined;
  window.addEventListener("pointerdown", run, { once: true, passive: true });
  window.addEventListener("keydown", run, { once: true });
  window.addEventListener("gvhs-consent", run);
  window.addEventListener("gvhs-load-ads", run);
  return () => {
    if (idle != null && window.cancelIdleCallback) window.cancelIdleCallback(idle);
    if (timer != null) window.clearTimeout(timer);
    window.removeEventListener("pointerdown", run);
    window.removeEventListener("keydown", run);
    window.removeEventListener("gvhs-consent", run);
    window.removeEventListener("gvhs-load-ads", run);
  };
}
