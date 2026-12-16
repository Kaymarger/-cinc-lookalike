"use client";

import { useEffect, useState } from "react";
import { TrackPropertySearch } from "@/components/meta-pixel";
import { SearchFiltersBar } from "@/components/search-filters";
import { SearchResults } from "@/components/search-results";
import type { Property, SearchFilters } from "@/lib/types";

export function SearchExperience({
  filters,
  properties,
  stats,
  heading,
}: {
  filters: SearchFilters;
  properties: Property[];
  stats: {
    count: number;
    avgPrice: number;
    avgSqft: number;
    avgBeds: number;
  };
  heading?: string;
}) {
  const [view, setView] = useState<"list" | "map" | "split">("split");
  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) setView("list");
  }, []);

  return (
    <div>
      <script
        dangerouslySetInnerHTML={{
          __html:
            'if(window.matchMedia("(max-width:1023px)").matches)document.documentElement.setAttribute("data-search-view","list");',
        }}
      />
      <TrackPropertySearch filters={filters} />
      <SearchFiltersBar
        initial={filters}
        resultCount={stats.count}
        view={view}
        onView={(mode) => {
          document.documentElement.removeAttribute("data-search-view");
          setView(mode);
        }}
        heading={heading}
      />
      <SearchResults
        properties={properties}
        stats={stats}
        view={view}
        filters={filters}
      />
    </div>
  );
}
