import assert from "node:assert/strict";
import test from "node:test";
import { distanceKm, inGreaterVancouver, insideCircle, pointInPolygon } from "./geo";
import { marketStats, parseFilters } from "./search";

test("a point inside the drawn circle matches and one outside does not", () => {
  const circle = { lat: 49.25, lng: -123.1, km: 2 };
  assert.equal(insideCircle({ lat: 49.252, lng: -123.1 }, circle), true);
  assert.ok(distanceKm(49.25, -123.1, 49.3, -123.1) > 2);
  assert.equal(insideCircle({ lat: 49.3, lng: -123.1 }, circle), false);
});

test("a closed map shape keeps the point inside it", () => {
  const shape = [
    { lat: 49.25, lng: -123.15 },
    { lat: 49.25, lng: -123.05 },
    { lat: 49.3, lng: -123.05 },
    { lat: 49.3, lng: -123.15 },
  ];
  assert.equal(pointInPolygon({ lat: 49.27, lng: -123.1 }, shape), true);
  assert.equal(pointInPolygon({ lat: 49.4, lng: -123.1 }, shape), false);
});

test("map bounds stay in Greater Vancouver and bedroom averages skip empty listings", () => {
  assert.equal(inGreaterVancouver(49.28, -123.12), true);
  assert.equal(inGreaterVancouver(40.7, -74.0), false);
  assert.equal(parseFilters({ area: "Kitsilano" }).q, "Kitsilano");
  const stats = marketStats([
    { price: 50000, sqft: 0, beds: 0 },
    { price: 900000, sqft: 800, beds: 2 },
  ] as never);
  assert.equal(stats.avgBeds, 2);
});
