import assert from "node:assert/strict";
import test from "node:test";
import {
  displayHomeType,
  heatingLabel,
  isBusinessListing,
  laundryLabel,
  listingNeighbourhood,
  matchesHomeType,
  spacedCommas,
} from "./home-type.ts";

test("a single-family subtype with strata or townhouse wording maps to the filter", () => {
  const condo = {
    propertyType: "Single Family",
    buildingType: "Condominium/Strata",
    description: "Top-floor penthouse in Kitsilano.",
  };
  assert.equal(displayHomeType(condo), "Condo");
  assert.equal(matchesHomeType("Condo", condo), true);
  assert.equal(matchesHomeType("Townhouse", { propertyType: "Single Family", description: "Spacious townhouse with a yard." }), true);
  assert.equal(displayHomeType({ propertyType: "Single Family", buildingType: "Row / Townhouse" }), "Townhouse");
  assert.equal(displayHomeType({ propertyType: "Single Family" }), "House");
});

test("confidential business rows stay out of a residential search", () => {
  assert.equal(isBusinessListing({ address: "11769 CONFIDENTIAL STREET", postalCode: "V0V 0V0", propertyType: "Single Family" }), true);
  assert.equal(isBusinessListing({ address: "404 1990 Dunbar Street", postalCode: "V6R 3M3", propertyType: "Single Family" }), false);
  assert.equal(isBusinessListing({ propertyType: "Business" }), true);
  assert.equal(isBusinessListing({ propertyType: "Office" }), true);
  assert.equal(isBusinessListing({ propertyType: "Retail" }), true);
  assert.equal(isBusinessListing({ propertyType: "Industrial" }), true);
  assert.equal(isBusinessListing({ propertyType: "Single Family" }), false);
});

test("listing facts use the remark neighbourhood and real heating text", () => {
  assert.equal(
    listingNeighbourhood("Vancouver", "Vancouver", "A rare opportunity to enjoy Kitsilano living."),
    "Kitsilano"
  );
  assert.equal(listingNeighbourhood("Vancouver", "Kitsilano", ""), "Kitsilano");
  assert.equal(heatingLabel("Forced air heating and a heat pump."), "Heat pump");
  assert.equal(laundryLabel("In-suite laundry on the main floor."), "In suite");
  assert.equal(spacedCommas("11769 CONFIDENTIAL STREET,Vancouver"), "11769 CONFIDENTIAL STREET, Vancouver");
});
