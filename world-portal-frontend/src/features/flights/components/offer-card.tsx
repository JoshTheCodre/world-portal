"use client";

import * as React from "react";
import Link from "next/link";

import { ArrowRight, ChevronDown, Luggage } from "lucide-react";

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
import { layoverMinutes, placeLabel } from "@/features/flights/results";
import type { FlightOffer, Segment, Slice } from "@/features/flights/types";
import { cn, formatCurrency } from "@/lib/utils";

function SliceRow({ slice }: { slice: Slice }) {
  const plusDays = dayOffset(slice.departAt, slice.arriveAt);
  const flightNumbers = slice.segments.map((s) => s.flightNumber).filter(Boolean);
  return (
    <div className="grid gap-1.5">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-5">
        <div>
          <p className="text-xl font-semibold tracking-tight tabular-nums">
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
          <p className="text-xl font-semibold tracking-tight tabular-nums">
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

const cabinName = (cabin: string | null) =>
  cabin
    ? (copy.form.cabins[cabin.toLowerCase() as keyof typeof copy.form.cabins] ?? cabin)
    : null;

function SegmentRow({ segment, next }: { segment: Segment; next?: Segment }) {
  const d = copy.results.details;
  const wait = next ? layoverMinutes(segment.arriveAt, next.departAt) : null;
  return (
    <li className="grid gap-1.5">
      <div className="rounded-xl bg-muted/60 px-3 py-2.5 text-[12.5px]">
        <p className="font-medium tabular-nums">
          {localTime(segment.departAt)} {segment.origin.iataCode}
          <span aria-hidden> → </span>
          <span className="sr-only"> to </span>
          {localTime(segment.arriveAt)} {segment.destination.iataCode}
          {segment.durationMinutes !== null ? (
            <span className="font-normal text-muted-foreground">
              {" "}
              · {duration(segment.durationMinutes)}
            </span>
          ) : null}
        </p>
        <p className="text-muted-foreground">
          {[
            d.flight(segment.carrier, segment.flightNumber),
            segment.aircraft,
            cabinName(segment.cabin),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      {next ? (
        <p className="px-3 text-[11.5px] font-medium text-warning-text">
          {d.layover(
            placeLabel(segment.destination.iataCode, segment.destination),
            duration(wait),
          )}
        </p>
      ) : null}
    </li>
  );
}

/** Every leg, the bag and the fare rules: what you check before you pay. */
function OfferDetails({ id, offer }: { id: string; offer: FlightOffer }) {
  const d = copy.results.details;
  const { refundable, changeable, estimate } = offer.conditions;
  return (
    <div
      id={id}
      className="grid gap-5 border-t border-border/70 pt-4 sm:col-span-2 md:grid-cols-[1.6fr_1fr]"
    >
      <div className="grid gap-4">
        {offer.slices.map((slice, i) => (
          <section key={i} className="grid gap-2">
            <h4 className="text-[12.5px] font-semibold">
              {placeLabel(slice.origin.iataCode, slice.origin)}
              <span aria-hidden> → </span>
              <span className="sr-only"> to </span>
              {placeLabel(slice.destination.iataCode, slice.destination)}
              <span className="font-normal text-muted-foreground">
                {" "}
                · {localDate(slice.departAt)}
              </span>
            </h4>
            <ol className="grid gap-2">
              {slice.segments.map((segment, j) => (
                <SegmentRow key={j} segment={segment} next={slice.segments[j + 1]} />
              ))}
            </ol>
          </section>
        ))}
      </div>
      <dl className="grid content-start gap-4 text-[12.5px]">
        <div className="grid gap-1">
          <dt className="font-semibold">{d.baggage}</dt>
          <dd className="text-muted-foreground">
            {offer.bag
              ? d.checkedBag(
                  formatCurrency(Number(offer.bag.price), offer.totalCurrency),
                  offer.bag.estimate,
                )
              : d.noCheckedBag}
          </dd>
        </div>
        <div className="grid gap-1">
          <dt className="font-semibold">{d.rules}</dt>
          <dd className="text-muted-foreground">
            {d.refunds}: {refundable ?? d.unknownRule}
          </dd>
          <dd className="text-muted-foreground">
            {d.changes}: {changeable ?? d.unknownRule}
          </dd>
          {estimate && (refundable || changeable) ? (
            <dd className="text-[11.5px] text-muted-foreground">{d.estimate}</dd>
          ) : null}
        </div>
      </dl>
    </div>
  );
}

export type OfferTag = "cheapest" | "fastest";

const tagText: Record<OfferTag, string> = {
  cheapest: copy.results.tagCheapest,
  fastest: copy.results.tagFastest,
};

/** The airline's code in a tile: what a logo would be, without a third party. */
function AirlineMark({ name, code }: { name: string; code: string | null }) {
  const mark =
    code ??
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 font-mono text-[12.5px] font-bold tracking-tight text-primary"
    >
      {mark}
    </span>
  );
}

/**
 * One flight in the results: times, stops, the bag and fare rules LetsFG knows
 * of, and the price for the whole party. "Details" opens every leg.
 */
export function OfferCard({
  offer,
  searchId,
  bookable,
  tags = [],
}: {
  offer: FlightOffer;
  searchId: string;
  /** False while prices are stale or not yet set by staff. */
  bookable: boolean;
  /** Set on the one cheapest and the one fastest flight in the list. */
  tags?: OfferTag[];
}) {
  const [open, setOpen] = React.useState(false);
  const detailsId = React.useId();
  // With pricing set, the total includes our fee and is what is charged.
  const total = offer.price
    ? usd(offer.price.total)
    : formatCurrency(Number(offer.totalAmount), offer.totalCurrency);
  const refundable = offer.conditions.refundable;
  return (
    <article
      className={cn(
        "grid gap-5 rounded-3xl border bg-card p-5 transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-xl hover:shadow-brand-950/5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6",
        tags.length ? "border-primary/30" : "border-border/80",
      )}
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <AirlineMark name={offer.airline.name} code={offer.airline.iataCode} />
          <span className="mr-1 text-[14px] font-semibold">{offer.airline.name}</span>
          {tags.map((tag) => (
            <Badge
              key={tag}
              variant={tag === "cheapest" ? "softSuccess" : "softInfo"}
              size="sm"
            >
              {tagText[tag]}
            </Badge>
          ))}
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
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((was) => !was)}
          className="inline-flex items-center gap-1 justify-self-start rounded-md text-[12.5px] font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {open ? copy.results.details.hide : copy.results.details.show}
          <ChevronDown
            className={cn("size-4 transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
        <div className="sm:text-right">
          <p className="text-2xl font-bold tracking-tight tabular-nums">{total}</p>
          <p className="text-[11.5px] text-muted-foreground tabular-nums">
            {copy.results.forTravellers(offer.seats)}
            {offer.price?.nairaEstimate
              ? ` · ${copy.results.aboutNaira(nairaEstimate(offer.price.nairaEstimate))}`
              : ""}
          </p>
        </div>
        {bookable ? (
          <Button asChild size="md" className="sm:min-w-36">
            <Link
              href={`/flights/book/${encodeURIComponent(offer.id)}?search=${encodeURIComponent(searchId)}`}
            >
              {copy.results.select}
              <ArrowRight className="size-4" />
            </Link>
          </Button>
        ) : (
          <Button size="md" className="sm:min-w-36" disabled>
            {copy.results.select}
            <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
      {open ? <OfferDetails id={detailsId} offer={offer} /> : null}
    </article>
  );
}
