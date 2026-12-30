import assert from "node:assert/strict";
import test from "node:test";
import { listingMetadataDescription, normalizeListing } from "./listing-safe.ts";
import { listingNeighbourhood, heatingLabel } from "./home-type.ts";
import { propertyHref } from "./listing-url.ts";
import { formatPrice } from "./search.ts";

test("a listing with missing feed fields gets safe fallbacks", () => {
  const listing = normalizeListing({
    id: "30470156",
    description: null as unknown as string,
    images: null as unknown as string[],
    features: null as unknown as string[],
    price: null as unknown as number,
    beds: null as unknown as number,
    baths: null as unknown as number,
    address: null as unknown as string,
    city: null as unknown as string,
    postalCode: null as unknown as string,
    brokerage: null as unknown as string,
    lat: null as unknown as number,
    lng: null as unknown as number,
    openHouses: null as unknown as PropertyOpenHouses,
  });
  assert.ok(listing);
  assert.equal(listing?.description, "No description is available for this listing.");
  assert.deepEqual(listing?.images, []);
  assert.deepEqual(listing?.features, []);
  assert.equal(listing?.price, 0);
  assert.equal(listing?.beds, 0);
  assert.equal(listing?.baths, 0);
  assert.equal(listing?.address, "Address unavailable");
  assert.equal(listing?.city, "Greater Vancouver");
  assert.equal(listing?.brokerage, "Brokerage unavailable");
  assert.equal(listing?.lat, 0);
  assert.equal(listing?.lng, 0);
  assert.deepEqual(listing?.openHouses, []);
  assert.equal(listingMetadataDescription(listing!).includes("No description"), true);
  assert.equal(formatPrice(listing!.price), "$0");
  assert.match(propertyHref(listing!), /^\/homedetails\/bc\//);
  assert.equal(listingNeighbourhood(listing!.city, listing!.neighborhood, listing!.description), "");
  assert.equal(heatingLabel(listing!.description), "");
});

test("a listing with no id is treated as unavailable", () => {
  assert.equal(normalizeListing({ address: "1 Main" }), null);
  assert.equal(normalizeListing(null), null);
});

test("open houses and photos drop incomplete entries", () => {
  const listing = normalizeListing({
    id: "1",
    images: ["https://example.com/a.jpg", "", "not-a-url"] as string[],
    openHouses: [{ date: "", start: "1:00", end: "2:00", remarks: "" }, { date: "2027-01-03", start: "12:00", end: "14:00", remarks: "Open" }],
  });
  assert.deepEqual(listing?.images, ["https://example.com/a.jpg"]);
  assert.equal(listing?.openHouses?.length, 1);
  assert.equal(listing?.openHouses?.[0]?.date, "2027-01-03");
});

type PropertyOpenHouses = { date: string; start: string; end: string; remarks: string }[];
