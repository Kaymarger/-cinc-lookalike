const PLACES = [
  "North Vancouver",
  "West Vancouver",
  "New Westminster",
  "Port Coquitlam",
  "Port Moody",
  "Maple Ridge",
  "Pitt Meadows",
  "White Rock",
  "Coal Harbour",
  "Kitsilano",
  "Vancouver",
  "Burnaby",
  "Richmond",
  "Surrey",
  "Coquitlam",
  "Langley",
  "Delta",
];

export type PlaceLead = {
  propertyAddress?: string;
  searchLabel?: string;
  notes?: string;
  savedSearches?: string[];
  attribution?: { landingPath?: string };
};

/** City or area named on the lead. Empty when the lead does not name one. */
export function leadPlace(lead: PlaceLead): string {
  const area = lead.notes?.match(/Area:\s*([^\n]+)/i)?.[1]?.trim();
  if (area) return area;
  const blob = [
    lead.searchLabel,
    lead.notes,
    lead.propertyAddress,
    lead.attribution?.landingPath,
    ...(lead.savedSearches ?? []),
  ]
    .filter(Boolean)
    .join("\n");
  const found = PLACES.find((place) => blob.toLowerCase().includes(place.toLowerCase()));
  if (found === "Coal Harbour" || found === "Kitsilano") return "Vancouver";
  if (found) return found;
  const label = (lead.searchLabel || "").split("·")[0]?.trim() || "";
  if (label && label.length < 32 && !/\d/.test(label) && !/greater vancouver|all areas|home search|home value/i.test(label)) {
    return label;
  }
  const parts = (lead.propertyAddress || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const city = parts.find((part, index) => index > 0 && !/^(bc|british columbia)$/i.test(part) && !/^[A-Z]\d[A-Z]/i.test(part));
  return city || "";
}
