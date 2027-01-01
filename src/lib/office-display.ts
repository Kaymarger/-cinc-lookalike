/** Display helpers for the office SPA. Synthetic labels only. */

export function officeAddedLead(notes = "", activityTitle = ""): boolean {
  return notes.startsWith("Added by an agent")
    || notes.startsWith("Added by the office")
    || activityTitle === "Added by the office";
}

export function registeredPhrase(value: string): string {
  const clean = value.replace(/\b1 hours\b/g, "1 hour").replace(/\b1 days\b/g, "1 day").replace(/\s*ago$/i, "").trim().toLowerCase();
  return clean ? `${clean} ago` : "just now";
}

export function dealPotentialAmount(price: string, commission = "", stored = ""): number {
  const amount = Number(String(price).replace(/[^0-9.]/g, "")) || 0;
  const rate = Number(String(commission || "").replace(/[^0-9.]/g, "")) || 0;
  const saved = Number(String(stored).replace(/[^0-9.]/g, "")) || 0;
  if (/%/.test(stored) || (rate > 0 && rate <= 20 && (saved === 0 || saved === rate))) {
    return Math.round(amount * ((rate || saved) / 100));
  }
  if (saved > 0 && saved !== rate) return saved;
  if (amount && rate) return Math.round(amount * (rate / 100));
  return saved;
}

export function templateAudienceFromChecks(buyers: boolean, sellers: boolean): string {
  if (buyers && sellers) return "Buyers & Sellers";
  if (sellers) return "Sellers";
  if (buyers) return "Buyers";
  return "Buyers";
}

export function officeDateLabel(date = new Date()): string {
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}-${date.getFullYear()}`;
}

/** QA audit leads, such as "QA Newlead" or "QA Retest". A real name like Qasim does not match. */
export function isQaTestLead(lead: { name?: string; email?: string }): boolean {
  const name = (lead.name || "").trim();
  const email = (lead.email || "").trim().toLowerCase();
  return /^qa\b/i.test(name) || /^qa[-+.]/.test(email) || email.includes("+qa") || email.startsWith("qa-");
}

export function isQaTestTemplate(template: { name?: string }): boolean {
  return /^qa\b/i.test((template.name || "").trim());
}

export function featuredBedsBaths(beds?: number | null, baths?: number | null): string {
  const parts: string[] = [];
  if (Number(beds) > 0) parts.push(`${Number(beds)} beds`);
  if (Number(baths) > 0) parts.push(`${Number(baths)} baths`);
  return parts.length ? ` | ${parts.join(" | ")}` : "";
}
