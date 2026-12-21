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
  attribution?: { landingPath?: string; utmTerm?: string; utmSource?: string; gclid?: string; gbraid?: string; wbraid?: string; fbclid?: string };
  source?: string;
  assignedTo?: string | null;
  trashed?: boolean;
};

function queryPlace(path: string | undefined): string {
  if (!path) return "";
  const query = path.split("?")[1] || "";
  const params = new URLSearchParams(query);
  return (params.get("area") || params.get("city") || "").trim();
}

/** City or area named on the lead. Empty when the lead does not name one. */
export function leadPlace(lead: PlaceLead): string {
  const area = lead.notes?.match(/Area:\s*([^\n]+)/i)?.[1]?.trim();
  if (area) return area;
  const fromQuery = queryPlace(lead.attribution?.landingPath);
  if (fromQuery) return fromQuery;
  const term = (lead.attribution?.utmTerm || "").trim();
  if (term && term.length < 40 && !/\d/.test(term) && !/greater vancouver|all areas/i.test(term)) return term;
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

const SOURCE_LABEL: Record<string, string> = {
  registration: "Website signup",
  buyer_signup: "Website signup",
  seller_signup: "Seller signup",
  general: "Website inquiry",
  showing_request: "Showing request",
  ask_question: "Ask a question",
  photo_gate: "Photo gallery",
  search_alert: "Search alert",
  home_valuation: "Home valuation",
};

/** Office chart label: ad channel or UTM source when the lead has one, otherwise the signup type. */
export function leadSourceLabel(lead: PlaceLead): string {
  const kind = SOURCE_LABEL[lead.source || ""] || lead.source || "Website";
  const attribution = lead.attribution;
  const utm = (attribution?.utmSource || "").trim();
  if (attribution?.gclid || attribution?.gbraid || attribution?.wbraid || /^(google|adwords|googleads|google-ads)$/i.test(utm)) return `Google Ads · ${kind}`;
  if (attribution?.fbclid || /^(facebook|meta|instagram|ig|fb|fbads)$/i.test(utm)) return `Meta · ${kind}`;
  if (utm) return `${utm} · ${kind}`;
  return kind;
}

/** The city column on the leads list: the CRM city, otherwise the saved search label. */
export function listCity(lead: { city?: string; searchLabel?: string }): string {
  const city = (lead.city || "").trim();
  if (city && city !== "—" && city !== "n/a" && city !== "Inquiry") return city;
  const label = (lead.searchLabel || "").trim();
  if (!label || label === "—" || label === "n/a" || label === "Inquiry") return "";
  return label;
}

/** A city name safe to chart. Lead titles and test notes are not cities. */
export function chartCity(value: string): string {
  const city = value.trim();
  if (!city || city.length > 28) return "";
  if (/please|ignore|test lead|@|\d{2,}|,/.test(city.toLowerCase())) return "";
  if (city.split(/\s+/).length > 3) return "";
  const known = PLACES.find((place) => place.toLowerCase() === city.toLowerCase());
  if (known === "Coal Harbour" || known === "Kitsilano") return "Vancouver";
  return known || city;
}

/** Turn a leads-list "registered ago" phrase into a timestamp. */
export function registeredAt(ago: string, now = Date.now()): number {
  const hours = /(\d+)\s*hour/i.exec(ago);
  if (hours) return now - Number(hours[1]) * 3600000;
  const days = /(\d+)\s*day/i.exec(ago);
  if (days) return now - Number(days[1]) * 86400000;
  return now;
}

/** Unassigned and QA-audit rows belong to the office owner. */
export function assigneeName(assignedTo?: string | null): string {
  const who = (assignedTo || "").trim();
  if (!who || /^unassigned$/i.test(who) || /^qa\b/i.test(who)) return "Casey Archibald";
  return who;
}
