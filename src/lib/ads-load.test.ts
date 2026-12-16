import assert from "node:assert/strict";
import test from "node:test";
import { ADS_IDLE_TIMEOUT_MS, pageViewKey, scheduleAdsLibraries, trackMetaPageView } from "./ads-load.ts";

type Listener = () => void;

function installWindow(idle: boolean) {
  const listeners = new Map<string, Listener>();
  const timeouts: number[] = [];
  let idleFn: (() => void) | undefined;
  let idleTimeout: number | undefined;
  let timerFn: (() => void) | undefined;
  const windowMock = {
    requestIdleCallback: idle
      ? (cb: () => void, options?: { timeout?: number }) => {
          idleFn = cb;
          idleTimeout = options?.timeout;
          return 11;
        }
      : undefined,
    cancelIdleCallback() {},
    setTimeout(fn: () => void, ms: number) {
      timerFn = fn;
      timeouts.push(ms);
      return 4;
    },
    clearTimeout() {},
    addEventListener(type: string, fn: Listener) {
      listeners.set(type, fn);
    },
    removeEventListener(type: string) {
      listeners.delete(type);
    },
  };
  Object.assign(globalThis, { window: windowMock });
  return {
    listeners,
    timeouts,
    idleFn: () => idleFn,
    idleTimeout: () => idleTimeout,
    timerFn: () => timerFn,
  };
}

test("ad libraries schedule on the first idle, with a short fallback", () => {
  const win = installWindow(true);
  let started = 0;
  scheduleAdsLibraries(() => {
    started += 1;
  });
  assert.equal(ADS_IDLE_TIMEOUT_MS, 2500);
  assert.equal(win.idleTimeout(), 2500);
  assert.equal(win.timeouts.length, 0);
  assert.equal(win.timeouts.some((ms) => ms >= 20000), false);
  win.idleFn()?.();
  win.listeners.get("pointerdown")?.();
  assert.equal(started, 1);
});

test("the first tap loads ad libraries once, before idle", () => {
  const win = installWindow(true);
  let started = 0;
  scheduleAdsLibraries(() => {
    started += 1;
  });
  win.listeners.get("pointerdown")?.();
  win.idleFn()?.();
  win.listeners.get("gvhs-load-ads")?.();
  assert.equal(started, 1);
});

test("each public page queues one PageView and only the first keeps the event id", () => {
  const queue: unknown[] = [];
  function fbq(this: unknown) {
    queue.push(Array.from(arguments));
  }
  Object.assign(globalThis, {
    window: {
      fbq,
      __gvhsPageViewId: "pv-landing",
      __gvhsAdsOptOut: false,
    },
  });
  assert.equal(pageViewKey("/search", "?area=Kitsilano"), pageViewKey("/search", "area=Kitsilano"));
  trackMetaPageView("1412153377363377", pageViewKey("/search", "area=Kitsilano"));
  trackMetaPageView("1412153377363377", pageViewKey("/search", "area=Kitsilano"));
  trackMetaPageView("1412153377363377", pageViewKey("/homedetails/bc/richmond/1/home", ""));
  const views = queue.filter((entry) => {
    const args = entry as unknown[];
    return args[0] === "track" && args[1] === "PageView";
  }) as unknown[][];
  assert.equal(views.length, 2);
  assert.equal((views[0][3] as { eventID?: string }).eventID, "pv-landing");
  assert.equal(views[1][3], undefined);
});

test("a busy browser still loads ad libraries within a few seconds", () => {
  const win = installWindow(false);
  let started = 0;
  scheduleAdsLibraries(() => {
    started += 1;
  });
  assert.deepEqual(win.timeouts, [2500]);
  win.timerFn()?.();
  assert.equal(started, 1);
});
