import { PLACES } from "./places";

/** Words in the listing remarks that identify a home type the subtype field missed. */
export const REMARKS_TYPE_SQL: Record<string, string> = {
  condo: "\\y(condo|condominium|penthouse)s?\\y",
  apartment: "\\yapartments?\\y",
  townhouse: "\\y(townhouses?|townhomes?|row houses?)\\y",
};

export const BUILDING_TYPE_SQL: Record<string, string> = {
  condo: "condo|condominium|strata|apartment",
  apartment: "apartment",
  townhouse: "townhouse|townhome|row",
  house: "house|single|detached|duplex",
  "half duplex": "duplex|semi",
  business: "business|commercial|office|retail|industrial",
  land: "vacant|land|lot",
};

/** Property types that are not homes. Kept out of the default search, map, and counts. */
export const NON_RESIDENTIAL_SQL =
  "\\y(business|commercial|office|retail|industrial|business land|commercial land|land for business)\\y";

const NON_RESIDENTIAL_RE =
  /\b(business|commercial|office|retail|industrial|business land|commercial land|land for business)\b/i;

export function isBusinessListing(input: { propertyType?: string; buildingType?: string; address?: string; postalCode?: string }): boolean {
  const type = `${input.propertyType || ""} ${input.buildingType || ""}`;
  const postal = (input.postalCode || "").replace(/\s/g, "");
  if (NON_RESIDENTIAL_RE.test(type)) return true;
  if (/confidential/i.test(input.address || "")) return true;
  return /^v0v0v0$/i.test(postal);
}

export function displayHomeType(input: { propertyType?: string; buildingType?: string; description?: string }): string {
  const raw = (input.propertyType || "").trim();
  const building = (input.buildingType || "").toLowerCase();
  const remarks = input.description || "";
  const blob = `${building} ${remarks}`.toLowerCase();
  if (NON_RESIDENTIAL_RE.test(`${raw} ${building}`)) return "Business";
  if (/townhouse|townhome|row\s*\/\s*townhouse|row house/.test(blob) || /\b(townhouses?|townhomes?)\b/i.test(remarks)) return "Townhouse";
  if (/condo|condominium|strata|penthouse/.test(building) || /\b(condo|condominium|penthouse)s?\b/i.test(remarks)) return "Condo";
  if (/\bapartments?\b/i.test(blob) || /\bapartment\b/i.test(raw)) return "Apartment";
  if (/duplex|semi/.test(`${raw} ${building}`.toLowerCase())) return "Half Duplex";
  if (/vacant|land|lot/.test(raw.toLowerCase())) return "Land";
  if (/single|detached|house/.test(raw.toLowerCase())) return "House";
  return raw || "Home";
}

export function matchesHomeType(
  filter: string,
  input: { propertyType?: string; buildingType?: string; description?: string }
): boolean {
  const want = filter.trim().toLowerCase();
  if (!want) return true;
  const shown = displayHomeType(input).toLowerCase();
  if (shown === want) return true;
  if (want === "condo" && (shown === "condo" || shown === "apartment")) return true;
  if (want === "apartment" && shown === "apartment") return true;
  const raw = (input.propertyType || "").toLowerCase();
  return raw === want;
}

export function listingNeighbourhood(city: string, neighborhood: string | undefined, remarks: string): string {
  const stored = (neighborhood || "").trim();
  const sameCity = stored.toLowerCase() === city.trim().toLowerCase();
  if (stored && !sameCity) return stored;
  const lower = remarks.toLowerCase();
  const places = PLACES.filter(
    (place) => place.kind === "neighbourhood" && place.city.toLowerCase() === city.trim().toLowerCase()
  ).sort((a, b) => b.label.length - a.label.length);
  for (const place of places) {
    if (lower.includes(place.label.toLowerCase())) return place.label;
  }
  return sameCity ? "" : stored;
}

export function spacedCommas(value: string): string {
  return value.replace(/,(?=\S)/g, ", ");
}

export function exteriorLabel(remarks: string): string {
  const hits = [
    [/balcony/i, "Balcony"],
    [/patio/i, "Patio"],
    [/\bdeck\b/i, "Deck"],
    [/garden/i, "Garden"],
    [/\byard\b/i, "Yard"],
  ] as const;
  return hits.filter(([pattern]) => pattern.test(remarks)).map(([, label]) => label).join(", ");
}

export function lotLabel(remarks: string): string {
  const hits = [
    [/\bview\b/i, "View"],
    [/\byard\b/i, "Yard"],
    [/garden/i, "Garden"],
    [/\blot\b/i, "Lot"],
  ] as const;
  return hits.filter(([pattern]) => pattern.test(remarks)).map(([, label]) => label).join(", ");
}

export function heatingLabel(remarks: string): string {
  if (/heat pump/i.test(remarks)) return "Heat pump";
  if (/forced air/i.test(remarks)) return "Forced air";
  if (/baseboard/i.test(remarks)) return "Baseboard";
  if (/radiant/i.test(remarks)) return "Radiant";
  if (/natural gas|gas furnace|gas heat/i.test(remarks)) return "Natural gas";
  if (/electric heat/i.test(remarks)) return "Electric";
  return "";
}

export function laundryLabel(remarks: string): string {
  if (/in-?\s*suite laundry|in-?\s*unit laundry|laundry in (suite|unit)/i.test(remarks)) return "In suite";
  if (/shared laundry/i.test(remarks)) return "Shared";
  return "";
}
