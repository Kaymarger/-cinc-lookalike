import assert from "node:assert/strict";
import test from "node:test";
import { ADS_IDLE_TIMEOUT_MS, scheduleAdsLibraries } from "./ads-load.ts";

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
