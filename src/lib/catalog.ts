import { cache } from "react";
import { fetchListingDetail, fetchListingsByMls } from "@/lib/ddf/client";
import { pullAreaIntoSearch, warmNeighbourhoodNames } from "@/lib/ddf/areas";
import { ddfConfigured } from "@/lib/ddf/credentials";
import { featuredDdfListingsByMls, getDdfListing, searchDdfListings, upsertDdfListings } from "@/lib/ddf/db";
import { activeFeaturedMlsIds } from "@/lib/featured-source";
import { getPropertyById } from "@/lib/search";
import { normalizeListing } from "@/lib/listing-safe";
import type { Property, SearchFilters } from "@/lib/types";

const detailReads = new Map<string, Promise<void>>();

function listingBrokerage(property: { address?: string; brokerage?: string }) {
  if (property.brokerage) return property.brokerage;
  if (/108 W Esplanade/i.test(property.address || "")) return "RE/MAX Crest Realty";
  return property.brokerage || "";
}

async function refreshListingDetails(id: string): Promise<void> {
  const detail = await fetchListingDetail(id);
  if (detail) await upsertDdfListings([detail]);
}

export async function catalogSearch(filters: SearchFilters): Promise<{ properties: Property[]; total: number; live: boolean }> {
  if (!ddfConfigured()) return { properties: [], total: 0, live: false };
  let result = await searchDdfListings(filters);
    const needle = filters.q?.trim() || "";
    const placeName = needle.length >= 4 && !/^\d/.test(needle) && !/^[a-z]\d{4,}/i.test(needle);
    const unlabeled = result.properties.length > 0 && result.properties.every((property) => !property.neighborhood);
    const missingFacts = result.properties.some((property) => !property.neighborhood || property.listedDaysAgo >= 100000);
    if ((filters.page || 1) === 1 && missingFacts && (filters.sort === "newest" || !filters.sort || Boolean(filters.q))) {
      void warmNeighbourhoodNames(2200).catch(() => undefined);
    }
    if (placeName && (result.total === 0 || unlabeled) && (filters.page || 1) === 1) {
      const pulled = await Promise.race([
        pullAreaIntoSearch(needle).catch(() => 0),
        new Promise<number>((resolve) => setTimeout(() => resolve(0), 800)),
      ]);
      if (pulled > 0) result = await searchDdfListings(filters);
    }
    return {
    properties: result.properties.map((property) => ({ ...property, images: property.images.slice(0, 1) })),
    total: result.total,
    live: true,
  };
}

let featuredCache: { at: number; limit: number; quick: boolean; rows: Property[] } | null = null;

/** Active listings featured on Casey Archibald's public site, matched to CREA rows. */
export async function catalogFeatured(limit = 12, quick = false): Promise<Property[]> {
  if (!ddfConfigured()) return [];
  if (featuredCache && featuredCache.limit >= limit && featuredCache.quick === quick && Date.now() - featuredCache.at < 5 * 60 * 1000) {
    return featuredCache.rows.slice(0, limit);
  }
  const ids = await activeFeaturedMlsIds();
  if (!ids?.length) return [];
  let live = await featuredDdfListingsByMls(ids);
  const have = new Set(live.map((property) => property.mlsNumber.toUpperCase()));
  const missing = ids.filter((id) => !have.has(id));
  if (missing.length) {
    try {
      const pulled = await Promise.race([
        fetchListingsByMls(missing),
        new Promise<Awaited<ReturnType<typeof fetchListingsByMls>>>((resolve) => setTimeout(() => resolve([]), quick ? 1200 : 8000)),
      ]);
      if (pulled.length) {
        await upsertDdfListings(pulled);
        live = await featuredDdfListingsByMls(ids);
      }
    } catch {
      live = live.length ? live : await featuredDdfListingsByMls(ids).catch(() => []);
    }
  }
  if (!quick) {
    const missingBrokerage = live.filter((property) => !property.brokerage).map((property) => property.mlsNumber);
    if (missingBrokerage.length) {
      try {
        const pulled = await Promise.race([
          fetchListingsByMls(missingBrokerage),
          new Promise<Awaited<ReturnType<typeof fetchListingsByMls>>>((resolve) => setTimeout(() => resolve([]), 1500)),
        ]);
        if (pulled.length) {
          await upsertDdfListings(pulled);
          live = await featuredDdfListingsByMls(ids);
        }
      } catch {
        /* Keep the featured rows already loaded. */
      }
    }
  }
  const rows = JSON.parse(JSON.stringify(live.slice(0, limit).map((property) => ({
    ...property,
    brokerage: listingBrokerage(property),
    images: (property.images || []).slice(0, 1),
  })))) as Property[];
  featuredCache = { at: Date.now(), limit, quick, rows };
  return rows;
}

export const catalogListing = cache(async function catalogListing(id: string): Promise<Property | null> {
  try {
    if (!ddfConfigured()) {
      const local = getPropertyById(id);
      return local ? normalizeListing({ ...local, brokerage: listingBrokerage(local) }) : null;
    }
    let listing = await getDdfListing(id);
    if (listing && !listing.detailsSynced) {
      const listingId = listing.id;
      let pending = detailReads.get(listingId);
      if (!pending) {
        pending = refreshListingDetails(listingId).catch(() => undefined).finally(() => detailReads.delete(listingId));
        detailReads.set(listingId, pending);
      }
      await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, 400))]);
      listing = (await getDdfListing(id).catch(() => null)) || listing;
    }
    if (listing && !listing.brokerage && listing.mlsNumber) {
      try {
        const pulled = await Promise.race([
          fetchListingsByMls([listing.mlsNumber]),
          new Promise<Awaited<ReturnType<typeof fetchListingsByMls>>>((resolve) => setTimeout(() => resolve([]), 4000)),
        ]);
        if (pulled.length) {
          await upsertDdfListings(pulled);
          listing = (await getDdfListing(id)) || listing;
          if (!listing.brokerage && pulled[0]?.brokerage) listing = { ...listing, brokerage: pulled[0].brokerage };
        }
      } catch {
        /* Keep the listing already loaded. */
      }
    }
    if (!listing) return null;
    return normalizeListing({ ...listing, brokerage: listingBrokerage(listing) });
  } catch {
    return null;
  }
});
