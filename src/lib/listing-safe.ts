import type { Property } from "./types";

function text(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function openHouses(value: unknown): NonNullable<Property["openHouses"]> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as { date?: unknown; start?: unknown; end?: unknown; remarks?: unknown };
    const date = text(row.date);
    if (!date) return [];
    return [{ date, start: text(row.start), end: text(row.end), remarks: text(row.remarks) }];
  });
}

function floorPlans(value: unknown): NonNullable<Property["floorPlans"]> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as { url?: unknown; label?: unknown };
    const url = text(row.url);
    if (!url) return [];
    return [{ url, label: text(row.label, "Floor plan") }];
  });
}

/** Fill every listing field so a detail page can render incomplete feed data. */
export function normalizeListing(input: Partial<Property> | null | undefined): Property | null {
  if (!input || typeof input !== "object") return null;
  const id = text(input.id) || text(input.mlsNumber);
  if (!id) return null;
  const address = text(input.address, "Address unavailable");
  const city = text(input.city, "Greater Vancouver");
  const description = text(input.description, "No description is available for this listing.");
  const images = strings(input.images).filter((url) => /^https?:\/\//i.test(url) || url.startsWith("/"));
  const houses = openHouses(input.openHouses);
  const status = input.status === "Pending" || input.status === "Sold" ? input.status : "Active";
  return {
    id,
    mlsNumber: text(input.mlsNumber, id),
    price: Math.max(0, num(input.price)),
    address,
    city,
    province: "BC",
    postalCode: text(input.postalCode),
    beds: Math.max(0, num(input.beds)),
    baths: Math.max(0, num(input.baths)),
    sqft: Math.max(0, num(input.sqft)),
    propertyType: text(input.propertyType, "Home"),
    yearBuilt: Math.max(0, num(input.yearBuilt)),
    description,
    features: strings(input.features),
    images,
    status,
    listedDaysAgo: Math.max(0, num(input.listedDaysAgo)),
    brokerage: text(input.brokerage, "Brokerage unavailable"),
    lat: num(input.lat),
    lng: num(input.lng),
    neighborhood: text(input.neighborhood) || undefined,
    featured: Boolean(input.featured),
    openHouse: text(input.openHouse) || undefined,
    openHouses: houses,
    virtualTour: Boolean(input.virtualTour),
    virtualTourUrl: text(input.virtualTourUrl) || undefined,
    videoUrl: text(input.videoUrl) || undefined,
    floorPlans: floorPlans(input.floorPlans),
    detailsSynced: Boolean(input.detailsSynced),
    tags: strings(input.tags),
    feed: input.feed === "ddf" ? "ddf" : undefined,
    realtorUrl: text(input.realtorUrl) || undefined,
  };
}

export function listingMetadataDescription(property: Property): string {
  const remarks = text(property.description, "No description is available for this listing.");
  return `${property.beds} beds · ${property.baths} baths · ${remarks.slice(0, 140)}`;
}
