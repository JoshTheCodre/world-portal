"use client";

import { useSearchParams } from "next/navigation";

import { AlertTriangle, Plane } from "lucide-react";

import {
  type AdminColumn,
  AdminDataTable,
  DataTablePagination,
  DataTableToolbar,
  DateRangeFilter,
  ExportCsvButton,
  StatusTabs,
} from "@/components/admin";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { flightBookings as copy } from "@/content/admin";
import { flights as siteCopy } from "@/content/flights";
import { useAdminFlights } from "@/features/flights/api/use-admin-flights";
import { FlightStatusBadge } from "@/features/flights/components/flight-status-badge";
import { localDate, localTime, usd } from "@/features/flights/format";
import type { AdminFlightBooking, FlightBookingStatus } from "@/features/flights/types";
import { useListParams } from "@/hooks/use-list-params";
import { formatRelative } from "@/lib/utils";

const STATUSES: FlightBookingStatus[] = [
  "CONFIRMED",
  "TICKETING",
  "PAID",
  "PENDING_PAYMENT",
  "FAILED",
];

const columns: AdminColumn<AdminFlightBooking>[] = [
  {
    id: "reference",
    header: copy.columns.reference,
    primary: true,
    required: true,
    cell: (b) => (
      <div className="min-w-0">
        <p className="font-mono text-[13px] font-semibold">{b.reference}</p>
        <p className="font-mono text-[11.5px] text-muted-foreground">
          {b.bookingReference ?? "—"}
        </p>
      </div>
    ),
  },
  {
    id: "traveller",
    header: copy.columns.traveller,
    cell: (b) => (
      <div className="min-w-0">
        <p className="truncate text-[13px]">
          {b.passengerNames[0]
            ? `${b.passengerNames[0].given} ${b.passengerNames[0].family}`
            : "—"}
          {b.passengerCount > 1 ? (
            <span className="text-muted-foreground"> +{b.passengerCount - 1}</span>
          ) : null}
        </p>
        <p className="truncate text-[11.5px] text-muted-foreground">{b.contactEmail}</p>
      </div>
    ),
  },
  {
    id: "route",
    header: copy.columns.route,
    cell: (b) => (
      <span className="text-[13px] font-medium">
        {b.origin} → {b.destination}
        {b.returnAt ? ` → ${b.origin}` : ""}
      </span>
    ),
  },
  {
    id: "departs",
    header: copy.columns.departs,
    sortKey: "departAt",
    className: "text-[12.5px] whitespace-nowrap text-muted-foreground",
    cell: (b) => `${localDate(b.departAt)} · ${localTime(b.departAt)}`,
  },
  {
    id: "status",
    header: copy.columns.status,
    cell: (b) => (
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <FlightStatusBadge status={b.status} />
          {b.needsAttention ? (
            <Badge variant="softDestructive" size="sm">
              <AlertTriangle className="size-3" aria-hidden />
              {copy.attention}
            </Badge>
          ) : null}
        </div>
        {b.providerState && b.status !== "CONFIRMED" ? (
          <p className="font-mono text-[11px] text-muted-foreground">
            {copy.providerState(b.providerState)}
          </p>
        ) : null}
      </div>
    ),
  },
  {
    id: "paid",
    header: copy.columns.paid,
    sortKey: "total",
    sortFirst: "desc",
    align: "right",
    className: "font-medium tabular-nums",
    cell: (b) => (
      <div className="grid justify-items-end gap-0.5">
        <span>{usd(b.price.total)}</span>
        {b.payment === "refunding" || b.payment === "refunded" ? (
          <span className="text-[11px] font-normal text-muted-foreground">
            {copy.payment[b.payment]}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    id: "booked",
    header: copy.columns.booked,
    sortKey: "createdAt",
    sortFirst: "desc",
    align: "right",
    className: "text-[12.5px] whitespace-nowrap text-muted-foreground",
    cell: (b) => formatRelative(b.createdAt),
  },
];

/** Flight bookings for the desk: who, where, the airline code, and what needs a person. */
export function AdminFlightsTable() {
  const { params, set } = useListParams();
  const searchParams = useSearchParams();
  const attention = searchParams.get("attention") === "true";
  const query = useAdminFlights({ ...params, attention });

  const setAttention = (on: boolean) => set({ attention: on ? "true" : undefined });

  return (
    <Card variant="solid" radius="lg" padding="none" className="gap-0 overflow-hidden">
      <DataTableToolbar
        search={params.q}
        onSearch={(q) => set({ q })}
        placeholder={copy.searchPlaceholder}
      >
        <DateRangeFilter
          from={params.from}
          to={params.to}
          onChange={(range) => set(range)}
        />
        <div className="flex items-center gap-2">
          <Switch
            id="flights-attention"
            checked={attention}
            onCheckedChange={setAttention}
          />
          <Label htmlFor="flights-attention" className="text-[12.5px] font-normal">
            {copy.attentionOnly}
          </Label>
        </div>
        <ExportCsvButton endpoint="/api/admin/flights" />
      </DataTableToolbar>
      <StatusTabs
        label={copy.filterLabel}
        value={params.status}
        onChange={(status) => set({ status })}
        counts={query.data?.meta.counts}
        options={STATUSES.map((value) => ({ value, label: siteCopy.status[value] }))}
      />
      <AdminDataTable
        columns={columns}
        rows={query.data?.data}
        getRowId={(b) => b.reference}
        getRowLabel={(b) => b.reference}
        isPending={query.isPending}
        isError={query.isError}
        error={query.error}
        onRetry={() => void query.refetch()}
        isRefetching={query.isRefetching}
        isPlaceholderData={query.isPlaceholderData}
        errorTitle={copy.loadFailed}
        empty={
          <EmptyState
            icon={Plane}
            title={copy.empty.title}
            description={copy.empty.body}
            className="border-0"
          />
        }
        sort={params.sort}
        dir={params.dir}
        onSort={(sort, dir) => set({ sort, dir })}
      />
      {query.data ? (
        <DataTablePagination
          meta={query.data.meta}
          onPage={(page) => set({ page })}
          noun="bookings"
        />
      ) : null}
    </Card>
  );
}
