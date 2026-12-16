import assert from "node:assert/strict";
import test from "node:test";
import { assigneeName, leadPlace, leadSourceLabel, listCity, registeredAt } from "./lead-place.ts";

test("a lead city comes from the area note, the search, or the address", () => {
  assert.equal(leadPlace({ notes: "Area: Burnaby\nLooking soon" }), "Burnaby");
  assert.equal(leadPlace({ searchLabel: "Vancouver · 2+ beds · under $1,200,000" }), "Vancouver");
  assert.equal(leadPlace({ notes: "Watching Coal Harbour inventory." }), "Vancouver");
  assert.equal(leadPlace({ propertyAddress: "10 Sample St, Richmond, BC" }), "Richmond");
  assert.equal(leadPlace({ propertyAddress: "7305 Coronado Dr" }), "");
  assert.equal(leadPlace({ attribution: { utmTerm: "Kitsilano" } }), "Kitsilano");
  assert.equal(leadSourceLabel({ source: "registration" }), "Website signup");
  assert.equal(leadSourceLabel({ source: "general", attribution: { utmSource: "google", gclid: "click" } }), "Google Ads · Website inquiry");
  assert.equal(assigneeName("Unassigned"), "Casey Archibald");
  assert.equal(assigneeName("Kayla Gerak"), "Kayla Gerak");
  assert.equal(listCity({ city: "Surrey" }), "Surrey");
  assert.equal(listCity({ city: "Burnaby", searchLabel: "something else" }), "Burnaby");
  assert.equal(listCity({ searchLabel: "Vancouver" }), "Vancouver");
  assert.equal(listCity({ searchLabel: "Inquiry" }), "");
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(registeredAt("3 days", now), now - 3 * 86400000);
});
