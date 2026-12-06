"use client";

import Link from "next/link";

import { ArrowRight, PlaneTakeoff } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { flights as copy } from "@/content/flights";
import { useMyFlights } from "@/features/flights/api/use-flights";
import { FlightStatusBadge } from "@/features/flights/components/flight-status-badge";
import { localDate, usd } from "@/features/flights/format";
import { ApiError } from "@/lib/api-client";

/** The applicant's flights, newest first, each opening its booking page. */
export function MyFlights() {
  const flights = useMyFlights();

  if (flights.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {flights.error instanceof ApiError || flights.error instanceof Error
            ? flights.error.message
            : "Could not load your flights."}
        </AlertDescription>
      </Alert>
    );
  }
  if (!flights.data) {
    return (
      <div className="grid gap-3" aria-busy="true">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (flights.data.length === 0) {
    return (
      <EmptyState
        icon={PlaneTakeoff}
        title={copy.mine.emptyTitle}
        description={copy.mine.empty}
        action={
          <Button asChild size="sm">
            <Link href="/flights">{copy.mine.book}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <ul className="grid gap-3">
      {flights.data.map((b) => (
        <li key={b.reference}>
          <Link
            href={`/flights/bookings/${encodeURIComponent(b.reference)}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-4 transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:p-5"
          >
            <div className="min-w-0">
              <p className="text-[15px] font-semibold">
                {b.origin} → {b.destination}
                {b.returnAt ? ` → ${b.origin}` : ""}
              </p>
              <p className="text-[12.5px] text-muted-foreground">
                {localDate(b.departAt)} · {b.airline} ·{" "}
                <span className="font-mono">{b.bookingReference ?? b.reference}</span>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-semibold tabular-nums">
                {usd(b.price.total)}
              </span>
              <FlightStatusBadge status={b.status} />
              <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
