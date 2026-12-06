import Link from "next/link";

import { ArrowRight, Luggage } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { flights as copy } from "@/content/flights";
import {
  dayOffset,
  duration,
  localDate,
  localTime,
  nairaEstimate,
  usd,
} from "@/features/flights/format";
import type { FlightOffer, Slice } from "@/features/flights/types";
import { cn, formatCurrency } from "@/lib/utils";

function SliceRow({ slice }: { slice: Slice }) {
  const plusDays = dayOffset(slice.departAt, slice.arriveAt);
  const flightNumbers = slice.segments.map((s) => s.flightNumber).filter(Boolean);
  return (
    <div className="grid gap-1.5">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-5">
        <div>
          <p className="text-lg font-semibold tabular-nums">
            {localTime(slice.departAt)}
          </p>
          <p className="text-[12px] text-muted-foreground">
            {slice.origin.iataCode} · {localDate(slice.departAt)}
          </p>
        </div>
        <div className="flex min-w-0 flex-col items-center gap-1">
          <span className="text-[11.5px] text-muted-foreground">
            {duration(slice.durationMinutes)}
          </span>
          <span className="relative h-px w-full bg-border">
            {slice.stops > 0 ? (
              <span className="absolute top-1/2 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warning" />
            ) : null}
          </span>
          <span
            className={cn(
              "text-[11.5px] font-medium",
              slice.stops === 0 ? "text-success-text" : "text-warning-text",
            )}
          >
            {slice.stops === 0 ? copy.results.direct1 : copy.results.stops(slice.stops)}
          </span>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums">
            {localTime(slice.arriveAt)}
            {plusDays > 0 ? (
              <sup className="ml-0.5 text-[10px] font-semibold text-muted-foreground">
                +{plusDays}
              </sup>
            ) : null}
          </p>
          <p className="text-[12px] text-muted-foreground">
            {slice.destination.iataCode}
          </p>
        </div>
      </div>
      {flightNumbers.length ? (
        <p className="font-mono text-[11px] text-muted-foreground">
          {flightNumbers.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * One flight in the results: times, stops, the bag and fare rules LetsFG knows
 * of, and the price for the whole party.
 */
export function OfferCard({
  offer,
  searchId,
  bookable,
}: {
  offer: FlightOffer;
  searchId: string;
  /** False while prices are stale or not yet set by staff. */
  bookable: boolean;
}) {
  // With pricing set, the total includes our fee and is what is charged.
  const total = offer.price
    ? usd(offer.price.total)
    : formatCurrency(Number(offer.totalAmount), offer.totalCurrency);
  const refundable = offer.conditions.refundable;
  return (
    <article className="grid gap-5 rounded-2xl border border-border/80 bg-card p-5 transition-shadow hover:shadow-md sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold">{offer.airline.name}</span>
          {offer.bag ? (
            <Badge variant="softNeutral" size="sm">
              <Luggage className="size-3" aria-hidden />
              {copy.results.bag(
                formatCurrency(Number(offer.bag.price), offer.totalCurrency),
                offer.bag.estimate,
              )}
            </Badge>
          ) : null}
          {refundable ? (
            <Badge
              variant={/^refundable/i.test(refundable) ? "softSuccess" : "softNeutral"}
              size="sm"
            >
              {refundable}
              {offer.conditions.estimate ? " (est.)" : ""}
            </Badge>
          ) : null}
          {offer.seatsLeft !== null && offer.seatsLeft <= 5 ? (
            <Badge variant="softWarning" size="sm">
              {copy.results.seatsLeft(offer.seatsLeft)}
            </Badge>
          ) : null}
        </div>
        <div className="grid gap-4">
          {offer.slices.map((slice, i) => (
            <SliceRow key={i} slice={slice} />
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
        <div className="sm:text-right">
          <p className="text-xl font-bold tabular-nums">{total}</p>
          <p className="text-[11.5px] text-muted-foreground tabular-nums">
            {copy.results.forTravellers(offer.seats)}
            {offer.price?.nairaEstimate
              ? ` · ${copy.results.aboutNaira(nairaEstimate(offer.price.nairaEstimate))}`
              : ""}
          </p>
        </div>
        {bookable ? (
          <Button asChild size="sm">
            <Link
              href={`/flights/book/${encodeURIComponent(offer.id)}?search=${encodeURIComponent(searchId)}`}
            >
              {copy.results.select}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        ) : (
          <Button size="sm" disabled>
            {copy.results.select}
            <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </article>
  );
}
