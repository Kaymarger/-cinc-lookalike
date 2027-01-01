import assert from "node:assert/strict";
import test from "node:test";
import { listingFeedCities, officeSearchListings } from "./listing-feed.ts";
import { listingsForSavedSearch, suggestSearch } from "./search-suggest.ts";

test("saved-search city suggestions include every listing-feed city", () => {
  const cities = listingFeedCities();
  assert.ok(cities.includes("Vancouver"));
  assert.ok(cities.includes("Burnaby"));
  assert.ok(cities.includes("Coquitlam"));
  for (const city of cities) {
    const hits = suggestSearch(city, 12);
    assert.equal(hits.some((hit) => hit.kind === "City" && hit.label === city), true, city);
  }
});

test("Burnaby and Coquitlam suggestions match listings in those cities", () => {
  assert.equal(suggestSearch("Burnaby").some((hit) => hit.kind === "City" && hit.label === "Burnaby"), true);
  assert.equal(suggestSearch("Coquitlam").some((hit) => hit.kind === "City" && hit.label === "Coquitlam"), true);
  assert.ok(listingsForSavedSearch({ places: ["City: Burnaby"] }).every((listing) => listing.city === "Burnaby"));
  assert.ok(listingsForSavedSearch({ places: ["City: Coquitlam"] }).length > 0);
  assert.ok(officeSearchListings().some((listing) => listing.city === "Coquitlam"));
});
