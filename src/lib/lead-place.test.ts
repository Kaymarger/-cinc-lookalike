import assert from "node:assert/strict";
import test from "node:test";
import { leadPlace } from "./lead-place.ts";

test("a lead city comes from the area note, the search, or the address", () => {
  assert.equal(leadPlace({ notes: "Area: Burnaby\nLooking soon" }), "Burnaby");
  assert.equal(leadPlace({ searchLabel: "Vancouver · 2+ beds · under $1,200,000" }), "Vancouver");
  assert.equal(leadPlace({ notes: "Watching Coal Harbour inventory." }), "Vancouver");
  assert.equal(leadPlace({ propertyAddress: "10 Sample St, Richmond, BC" }), "Richmond");
  assert.equal(leadPlace({ propertyAddress: "7305 Coronado Dr" }), "");
});
