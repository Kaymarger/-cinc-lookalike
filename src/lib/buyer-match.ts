/** Buyer Matches use saved search criteria. A lead with no criteria matches nothing. */

export type BuyerCriteria = {
  city?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  beds?: number | null;
};

export type MatchListing = {
  address: string;
  price: string;
  beds: number;
};

export type MatchLead = {
  id: string;
  name?: string;
  trashed?: boolean;
  searchLabel?: string;
  savedSearches?: string[];
  searchCriteria?: BuyerCriteria[];
};

function money(value: string): number {
  return Number(String(value).replace(/[^0-9.]/g, "")) || 0;
}

function hasCriteria(criteria: BuyerCriteria): boolean {
  return Boolean((criteria.city || "").trim() || criteria.minPrice || criteria.maxPrice || criteria.beds);
}

export function parseSearchLabel(label: string): BuyerCriteria {
  const text = label.trim();
  const beds = text.match(/(\d+)\s*\+?\s*beds?/i);
  const under = text.match(/under\s*\$?\s*([\d,.]+)\s*(m)?/i);
  const between = text.match(/\$?\s*([\d,.]+)\s*(m)?\s*[-–]\s*\$?\s*([\d,.]+)\s*(m)?/i);
  const city = text.split(/[·|,]/)[0]?.replace(/\d+\s*\+?\s*beds?/i, "").replace(/under\s*\$?[\d,.]+\s*m?/i, "").trim();
  const scale = (raw: string, million?: string) => {
    const amount = Number(raw.replace(/,/g, ""));
    if (!amount) return null;
    return million ? amount * 1_000_000 : amount;
  };
  return {
    city: city && !/^\$?\d/.test(city) ? city : "",
    minPrice: between ? scale(between[1], between[2]) : null,
    maxPrice: under ? scale(under[1], under[2]) : between ? scale(between[3], between[4]) : null,
    beds: beds ? Number(beds[1]) : null,
  };
}

export function leadCriteria(lead: MatchLead): BuyerCriteria[] {
  const structured = (lead.searchCriteria ?? []).filter(hasCriteria);
  const labels = [...(lead.savedSearches ?? []), lead.searchLabel ?? ""].map(parseSearchLabel).filter(hasCriteria);
  return [...structured, ...labels];
}

function listingCity(address: string): string {
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  return (parts[1] || parts[0] || "").toLowerCase();
}

export function criteriaMatchListing(criteria: BuyerCriteria, listing: MatchListing): boolean {
  if (!hasCriteria(criteria)) return false;
  const city = (criteria.city || "").trim().toLowerCase();
  if (city && !listing.address.toLowerCase().includes(city) && listingCity(listing.address) !== city) return false;
  const price = money(listing.price);
  if (criteria.minPrice && price && price < criteria.minPrice) return false;
  if (criteria.maxPrice && price && price > criteria.maxPrice) return false;
  if (criteria.beds && listing.beds < criteria.beds) return false;
  return true;
}

export function leadMatchesListing(lead: MatchLead, listing: MatchListing, trashedIds: string[] = []): boolean {
  if (lead.trashed || trashedIds.includes(lead.id)) return false;
  return leadCriteria(lead).some((criteria) => criteriaMatchListing(criteria, listing));
}

/** Reloading the office lead list keeps every lead, including names such as QA Test or Qasim. */
export function leadsAfterListReload<T extends { id: string; name: string }>(leads: T[]): T[] {
  return leads;
}
