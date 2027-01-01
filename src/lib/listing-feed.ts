import { CRM_PROPERTIES } from "./cinc-crm";
import { DEMO_LISTINGS, type DemoListing } from "./demo-listings";
import { properties } from "./properties";

function cityFromAddress(address: string): string {
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  return parts[1] || "";
}

function money(value: string): number {
  return Number(String(value).replace(/[^0-9.]/g, "")) || 0;
}

function officeType(value: string): string {
  if (/condo|apartment/i.test(value)) return "Condominium";
  if (/town/i.test(value)) return "Townhouse";
  if (/duplex|multi/i.test(value)) return "Multi-Family";
  return "Single Family";
}

function fromCrm(): DemoListing[] {
  return CRM_PROPERTIES.map((listing) => ({
    mls: listing.mls,
    address: listing.address.split(",")[0]?.trim() || listing.address,
    city: cityFromAddress(listing.address),
    area: cityFromAddress(listing.address),
    postal: listing.postal,
    price: money(listing.price),
    beds: listing.beds,
    baths: listing.baths,
    type: "Single Family",
    sqft: listing.sqft,
    status: listing.status === "Active Under Contract" ? "Active Under Contract" as const : "Active" as const,
    daysOnSite: 4,
    keywords: [],
  })).filter((listing) => listing.city);
}

function fromCatalog(): DemoListing[] {
  return properties.map((listing) => ({
    mls: listing.mlsNumber,
    address: listing.address,
    city: listing.city,
    area: listing.neighborhood || listing.city,
    postal: listing.postalCode,
    price: listing.price,
    beds: listing.beds,
    baths: listing.baths,
    type: officeType(listing.propertyType),
    sqft: listing.sqft,
    status: listing.status === "Pending" ? "Active Under Contract" : "Active",
    daysOnSite: listing.listedDaysAgo,
    keywords: listing.tags ?? [],
  }));
}

/** Office saved-search listings: demo areas plus every city already in the listing feed. */
export function officeSearchListings(): DemoListing[] {
  const seen = new Set<string>();
  const next: DemoListing[] = [];
  for (const listing of [...DEMO_LISTINGS, ...fromCrm(), ...fromCatalog()]) {
    const key = listing.mls.toLowerCase();
    if (seen.has(key) || !listing.city.trim()) continue;
    seen.add(key);
    next.push(listing);
  }
  return next;
}

/** Unique cities that currently have at least one listing. */
export function listingFeedCities(listings: { city: string }[] = officeSearchListings()): string[] {
  const seen = new Set<string>();
  const cities: string[] = [];
  for (const listing of listings) {
    const city = listing.city.trim();
    const key = city.toLowerCase();
    if (!city || seen.has(key)) continue;
    seen.add(key);
    cities.push(city);
  }
  return cities.sort((left, right) => left.localeCompare(right));
}
