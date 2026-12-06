"use client";

import * as React from "react";
import Link from "next/link";

import {
  Check,
  CheckCircle2,
  Hourglass,
  Loader2,
  Mail,
  Plane,
  XCircle,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { flights as copy } from "@/content/flights";
import { useMyFlight } from "@/features/flights/api/use-flights";
import { FlightStatusBadge } from "@/features/flights/components/flight-status-badge";
import { localDate, localTime, nairaEstimate, usd } from "@/features/flights/format";
import { trackerFor, type TrackerStep } from "@/features/flights/results";
import type { FlightBooking, FlightBookingStatus } from "@/features/flights/types";
import { ApiError } from "@/lib/api-client";
import { cn, formatDate } from "@/lib/utils";

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof Error
    ? error.message
    : "Something went wrong.";

const pending = { Icon: Hourglass, tone: "bg-warning-wash text-warning-text" } as const;
const banner = {
  CONFIRMED: { Icon: CheckCircle2, tone: "bg-success-wash text-success-text" },
  TICKETING: pending,
  PAID: pending,
  PENDING_PAYMENT: pending,
  FAILED: { Icon: XCircle, tone: "bg-destructive-wash text-destructive-text" },
  CANCELLED: { Icon: XCircle, tone: "bg-muted text-muted-foreground" },
} as const;

/** Where the customer's money is, once a booking has ended without a ticket. */
function moneyLine(b: FlightBooking): string | null {
  const amount = usd(b.price.total);
  switch (b.payment) {
    case "none":
      return copy.booking.money.none;
    case "refunding":
      return copy.booking.money.refunding(amount);
    case "refunded":
      return copy.booking.money.refunded(amount);
    case "paid":
      return null;
  }
}

function headline(b: FlightBooking): { title: string; body: string | null } {
  switch (b.status) {
    case "CONFIRMED":
      return { title: copy.booking.confirmedTitle, body: copy.booking.confirmedBody };
    case "PENDING_PAYMENT":
      return { title: copy.booking.checkingTitle, body: copy.booking.checkingBody };
    case "PAID":
    case "TICKETING":
      return {
        title: copy.booking.pendingTitle,
        body: copy.booking.pendingBody(usd(b.price.total)),
      };
    case "FAILED":
      return {
        title: copy.booking.failedTitle,
        body: [b.failureReason, moneyLine(b)].filter(Boolean).join(" "),
      };
    case "CANCELLED":
      return {
        title: copy.booking.cancelledTitle,
        body: b.payment === "paid" ? null : moneyLine(b),
      };
  }
}

/**
 * One booking: the code to show at check-in and what was paid. It refreshes
 * on its own while the airline is issuing the ticket. Changes and
 * cancellations go through the support desk (ADR 0018 §4.6).
 */
export function FlightBookingDetail({ reference }: { reference: string }) {
  const booking = useMyFlight(reference);

  if (booking.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorText(booking.error)}</AlertDescription>
      </Alert>
    );
  }
  if (!booking.data) return <Skeleton className="h-80 rounded-2xl" aria-busy="true" />;

  const b = booking.data;
  const { Icon, tone } = banner[b.status];
  const { title, body } = headline(b);
  const mailto = `mailto:${siteConfig.contact.email}?subject=${encodeURIComponent(
    `Flight booking ${b.reference}`,
  )}`;

  return (
    <div className="grid gap-6">
      <section
        className={cn("flex items-start gap-3 rounded-2xl p-5", tone)}
        role="status"
        aria-live="polite"
      >
        <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div>
          <h1 className="text-lg font-semibold">{title}</h1>
          {body ? <p className="mt-1 text-[13.5px]">{body}</p> : null}
        </div>
      </section>

      <BookingTracker status={b.status} />

      <section className="grid gap-5 rounded-2xl border border-border/80 bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-medium text-muted-foreground">
              {copy.booking.pnr}
            </p>
            <p className="font-mono text-3xl font-bold tracking-widest">
              {b.bookingReference ?? "—"}
            </p>
          </div>
          <FlightStatusBadge status={b.status} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-semibold">
          <Plane className="size-5 text-primary" aria-hidden />
          {b.origin} → {b.destination}
          {b.returnAt ? ` → ${b.origin}` : ""}
          <span className="text-[13px] font-normal text-muted-foreground">
            · {b.airline} · {localDate(b.departAt)} {localTime(b.departAt)}
          </span>
        </div>
        <dl className="grid gap-3 text-[13px] sm:grid-cols-2">
          <Item
            label={copy.booking.reference}
            value={<span className="font-mono">{b.reference}</span>}
          />
          <Item
            label={copy.booking.total}
            value={
              <>
                {usd(b.price.total)}
                {b.price.nairaEstimate ? (
                  <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">
                    {copy.booking.aboutNaira(nairaEstimate(b.price.nairaEstimate))}
                  </span>
                ) : null}
              </>
            }
          />
          <Item
            label={copy.booking.passengers}
            value={b.passengerNames.map((p) => `${p.given} ${p.family}`).join(", ")}
          />
          <Item label={copy.booking.booked} value={formatDate(b.createdAt)} />
        </dl>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="outline" size="md">
          <Link href="/applicant/flights">{copy.booking.myFlights}</Link>
        </Button>
        {b.status === "FAILED" ? (
          <Button asChild size="md">
            <Link href="/flights">{copy.booking.searchAgain}</Link>
          </Button>
        ) : null}
        {b.status === "CONFIRMED" ? (
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            {copy.booking.help}
            <a
              href={mailto}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <Mail className="size-3.5" aria-hidden />
              {copy.booking.contact}
            </a>
          </p>
        ) : null}
      </div>
    </div>
  );
}

const trackerSteps: { key: TrackerStep; name: string }[] = [
  { key: "paid", name: copy.booking.tracker.paid },
  { key: "ticketing", name: copy.booking.tracker.ticketing },
  { key: "confirmed", name: copy.booking.tracker.confirmed },
];

/**
 * Paid → Issuing ticket → Confirmed, so a booking in progress shows how far
 * it got. Not shown once a booking has failed or been cancelled.
 */
export function BookingTracker({ status }: { status: FlightBookingStatus }) {
  const states = trackerFor(status);
  if (!states) return null;
  const t = copy.booking.tracker;
  return (
    <ol
      aria-label={t.label}
      className="grid grid-cols-3 gap-3 rounded-2xl border border-border/80 bg-card p-4 sm:p-5"
    >
      {trackerSteps.map(({ key, name }) => {
        const state = states[key];
        return (
          <li
            key={key}
            aria-current={state === "now" ? "step" : undefined}
            className="grid gap-2.5"
          >
            <span
              aria-hidden
              className={cn(
                "h-1 rounded-full",
                state === "done"
                  ? "bg-success"
                  : state === "now"
                    ? "bg-primary"
                    : "bg-border",
              )}
            />
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full",
                  state === "done" && "bg-success text-success-foreground",
                  state === "now" && "bg-primary text-primary-foreground",
                  state === "next" && "bg-muted text-muted-foreground",
                )}
              >
                {state === "done" ? (
                  <Check className="size-3.5" />
                ) : state === "now" ? (
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <span className="size-1.5 rounded-full bg-current" />
                )}
              </span>
              <span
                className={cn(
                  "text-[12.5px] font-medium",
                  state === "next" ? "text-muted-foreground" : "text-foreground",
                )}
              >
                {name}
                <span className="sr-only"> ({t[state]})</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
