import { MARKET_AREAS } from "./cinc-lists";
import { filterDemoListings, type DemoListing } from "./demo-listings";
import { listingFeedCities, officeSearchListings } from "./listing-feed";

export type SuggestKind = "City" | "Neighbourhood" | "Postal" | "MLS" | "Address" | "Keyword";

export type SuggestHit = { kind: SuggestKind; label: string };

const KEYWORDS = ["waterfront", "view", "renovated", "suite", "new construction", "garden", "laneway", "family home"];

export function suggestSearch(query: string, limit = 8, listings: DemoListing[] = officeSearchListings()): SuggestHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 1) return [];
  const hits: SuggestHit[] = [];
  const seen = new Set<string>();
  const cities = new Set(listingFeedCities(listings).map((city) => city.toLowerCase()));
  const push = (kind: SuggestKind, label: string) => {
    const key = `${kind}:${label.toLowerCase()}`;
    if (seen.has(key) || hits.length >= limit) return;
    if (!label.toLowerCase().includes(q)) return;
    seen.add(key);
    hits.push({ kind, label });
  };
  for (const city of listingFeedCities(listings)) push("City", city);
  for (const area of MARKET_AREAS) {
    if (area === "Combined" || cities.has(area.toLowerCase())) continue;
    push("Neighbourhood", area);
  }
  for (const listing of listings) {
    push("Postal", listing.postal);
    push("MLS", listing.mls);
    push("Address", listing.address);
  }
  for (const word of KEYWORDS) push("Keyword", word);
  return hits;
}

export function chipValue(hit: SuggestHit): string {
  return `${hit.kind}: ${hit.label}`;
}

export function listingsForSavedSearch(query: Parameters<typeof filterDemoListings>[0]): DemoListing[] {
  return filterDemoListings(query, officeSearchListings());
}
