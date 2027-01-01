import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { leadMatchesListing, leadsAfterListReload } from "./buyer-match.ts";

const listing = { address: "7305 Coronado Dr, Burnaby", price: "$1,280,000", beds: 3 };

test("a lead named QA Test or Qasim survives reloading the lead list", () => {
  const leads = [
    { id: "lead-qa", name: "QA Test" },
    { id: "lead-qasim", name: "Qasim" },
  ];
  assert.deepEqual(leadsAfterListReload(leads).map((lead) => lead.name), ["QA Test", "Qasim"]);
  const route = readFileSync(new URL("../app/api/leads/route.ts", import.meta.url), "utf8");
  const db = readFileSync(new URL("./leads-db.ts", import.meta.url), "utf8");
  assert.equal(route.includes("purgeTrashedQaAuditLeads"), false);
  assert.equal(route.includes("DELETE FROM captured_leads"), false);
  assert.equal(db.includes("purgeTrashedQaAuditLeads"), false);
  assert.equal(db.includes("name ~*"), false);
});

test("Buyer Matches uses saved criteria and skips leads with none", () => {
  const blank = { id: "lead-new", name: "QA Test", savedSearches: [], searchLabel: "" };
  const burnaby = { id: "lead-city", name: "Qasim", searchLabel: "Burnaby · 2+ beds · under $1,400,000" };
  const vancouver = { id: "lead-van", name: "Alex", searchCriteria: [{ city: "Vancouver", minPrice: null, maxPrice: 2000000, beds: 2 }] };
  const trashed = { id: "lead-trash", name: "Sam", trashed: true, searchLabel: "Burnaby" };
  assert.equal(leadMatchesListing(blank, listing), false);
  assert.equal(leadMatchesListing(burnaby, listing), true);
  assert.equal(leadMatchesListing(vancouver, listing), false);
  assert.equal(leadMatchesListing(trashed, listing), false);
  assert.equal(leadMatchesListing(burnaby, { ...listing, beds: 1 }), false);
});
