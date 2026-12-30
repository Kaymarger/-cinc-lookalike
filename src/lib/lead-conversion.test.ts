import assert from "node:assert/strict";
import test from "node:test";
import { trackLeadConversion } from "./lead-intake.ts";

type QueueCall = { name: string; args: unknown[] };

function installDom() {
  const dataLayer: unknown[] = [];
  const fbqQueue: unknown[] = [];
  const scripts: string[] = [];
  const store = new Map<string, string>();
  const gtag = function gtag(this: unknown) {
    dataLayer.push(arguments);
  };
  const windowMock = {
    dataLayer,
    gtag,
    __gvhsAds: { meta: "1412153377363377", google: "AW-18552742214", label: "7Zc_CNnK48AdEMbC0Y5F" },
    __gvhsGtagConfigured: true,
    __gvhsAdsOptOut: false,
    dispatchEvent() {},
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    __gvhsPageViewQueued: true,
  };
  const documentMock = {
    querySelector() {
      return null;
    },
    createElement() {
      return { async: true, dataset: {} as Record<string, string>, src: "" };
    },
    head: {
      appendChild(el: { src: string }) {
        scripts.push(el.src);
      },
    },
  };
  Object.assign(globalThis, {
    window: windowMock,
    document: documentMock,
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
    localStorage: {
      getItem: () => null,
    },
  });
  return {
    dataLayer,
    fbqQueue,
    scripts,
    windowMock,
  };
}

function conversionCount(dataLayer: unknown[]): number {
  return dataLayer.filter((entry) => {
    const args = entry as ArrayLike<unknown>;
    return args[0] === "event" && args[1] === "conversion";
  }).length;
}

function leadCount(queue: unknown[]): number {
  return queue.filter((entry) => {
    const args = entry as ArrayLike<unknown>;
    return args[0] === "track" && args[1] === "Lead";
  }).length;
}

test("a signup records one Google conversion and one Meta Lead", async () => {
  const dom = installDom();
  const contact = { email: "buyer@example.com", phone: "6045550199" };
  await trackLeadConversion("buyer_signup", "lead-once", contact);
  const fbq = (globalThis as { window: { fbq?: { queue: unknown[] } } }).window.fbq;
  await trackLeadConversion("buyer_signup", "lead-once", contact);
  assert.equal(conversionCount(dom.dataLayer), 1);
  assert.equal(leadCount(fbq?.queue || []), 1);
  const lead = (fbq?.queue || []).find((entry) => (entry as ArrayLike<unknown>)[1] === "Lead") as ArrayLike<unknown>;
  assert.equal((lead[3] as { eventID?: string }).eventID, "lead-once");
  assert.equal(dom.scripts.filter((src) => src.includes("fbevents.js")).length, 1);
});
