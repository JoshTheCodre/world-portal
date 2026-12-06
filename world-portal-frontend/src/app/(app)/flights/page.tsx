import { Suspense } from "react";
import { notFound } from "next/navigation";

import { flightsEnabled } from "@/config/env";
import { flights } from "@/content/flights";
import { FlightSearch } from "@/features/flights/components/flight-search";
import {
  FlightsHero,
  SearchCardSkeleton,
} from "@/features/flights/components/flights-hero";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: flights.meta.title,
  description: flights.meta.description,
  path: "/flights",
});

export default function FlightsPage() {
  if (!flightsEnabled) notFound();
  return (
    <div className="pb-16 sm:pb-24">
      {/* The search reads the address bar; until then the hero still paints. */}
      <Suspense
        fallback={
          <FlightsHero>
            <SearchCardSkeleton />
          </FlightsHero>
        }
      >
        <FlightSearch />
      </Suspense>
    </div>
  );
}
