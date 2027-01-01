import assert from "node:assert/strict";
import test from "node:test";
import { dealPotentialAmount, officeAddedLead, registeredPhrase, templateAudienceFromChecks } from "./office-display.ts";

test("manual office leads are recognized after the notes rewrite", () => {
  assert.equal(officeAddedLead("Added by an agent"), true);
  assert.equal(officeAddedLead("Added by the office"), true);
  assert.equal(officeAddedLead("Sent a message"), false);
});

test("registration text does not repeat ago", () => {
  assert.equal(registeredPhrase("1 Minute Ago"), "1 minute ago");
  assert.equal(registeredPhrase("21 Hours Ago"), "21 hours ago");
});

test("deal potential is commission percent of price", () => {
  assert.equal(dealPotentialAmount("$500,000", "3", "3%"), 15000);
  assert.equal(dealPotentialAmount("$600,000", "3", "3%"), 18000);
  assert.equal(dealPotentialAmount("$500,000", "3", "$15,000"), 15000);
});

test("template audience follows the checked boxes", () => {
  assert.equal(templateAudienceFromChecks(true, false), "Buyers");
  assert.equal(templateAudienceFromChecks(true, true), "Buyers & Sellers");
  assert.equal(templateAudienceFromChecks(false, true), "Sellers");
});
