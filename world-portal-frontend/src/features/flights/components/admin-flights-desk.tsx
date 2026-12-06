"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, Plane } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { TableError } from "@/components/admin";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { flightBookings as copy } from "@/content/admin";
import {
  useFlightPricing,
  useFlightProvider,
  useSetFlightPricing,
} from "@/features/flights/api/use-admin-flights";
import { percent } from "@/features/flights/format";
import type { FlightPricing } from "@/features/flights/types";
import { cn, formatRelative } from "@/lib/utils";
import type { AdminRole } from "@/types";
import { type FlightPricingInput, flightPricingSchema } from "@/validations/flights";

const rate = (value: string) =>
  Number(value).toLocaleString("en-NG", { maximumFractionDigits: 6 });

/** The rate line for one pricing row: the "about ₦" rate, or none set. */
const rateLine = (p: FlightPricing) =>
  p.usdRate ? copy.pricing.rate(rate(p.usdRate)) : copy.pricing.noRate;

/** The two cards above the bookings: our fee (and naira display rate) and the LetsFG account. */
export function AdminFlightsDesk({ role }: { role: AdminRole }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <PricingCard canManage={role === "MANAGER"} />
      <ProviderCard />
    </div>
  );
}

function PricingCard({ canManage }: { canManage: boolean }) {
  const pricing = useFlightPricing();

  if (pricing.isPending) {
    return (
      <Card variant="solid" radius="lg" className="gap-4 p-6">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </Card>
    );
  }
  if (pricing.isError) {
    return (
      <TableError
        title={copy.pricing.loadFailed}
        error={pricing.error}
        onRetry={() => void pricing.refetch()}
        isRetrying={pricing.isRefetching}
      />
    );
  }

  const { current, history } = pricing.data;
  return (
    <Card variant="solid" radius="lg" className="p-6">
      <CardHeader className="p-0 pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Banknote className="size-4 text-primary" aria-hidden />
          {copy.pricing.title}
        </CardTitle>
        <CardDescription>{copy.pricing.body}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5 p-0">
        {current ? (
          <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
            <p className="text-lg font-semibold tabular-nums">
              {copy.pricing.fee(percent(current.serviceFeePercent))}
            </p>
            <p className="text-[13px] text-muted-foreground">{rateLine(current)}</p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {copy.pricing.setBy(
                current.setByEmail,
                formatRelative(current.createdAt),
              )}
              {current.note ? ` · ${current.note}` : ""}
            </p>
          </div>
        ) : (
          <Alert>
            <AlertDescription>{copy.pricing.none}</AlertDescription>
          </Alert>
        )}

        {/* Remounts after a save, so the form starts from the new values. */}
        <PricingForm
          key={current?.id ?? "none"}
          current={current}
          canManage={canManage}
        />

        {history.length > 1 ? (
          <details className="text-[12.5px]">
            <summary className="cursor-pointer font-medium text-muted-foreground">
              {copy.pricing.history}
            </summary>
            <ul className="mt-2 grid gap-1.5">
              {history.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap justify-between gap-2 border-b border-border/50 pb-1.5 last:border-0"
                >
                  <span className="tabular-nums">
                    {copy.pricing.fee(percent(p.serviceFeePercent))} ·{" "}
                    {copy.pricing.historyRate(p.usdRate ? rate(p.usdRate) : null)}
                  </span>
                  <span className="text-muted-foreground">
                    {p.setByEmail} · {formatRelative(p.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}

function PricingForm({
  current,
  canManage,
}: {
  current: FlightPricing | null;
  canManage: boolean;
}) {
  const save = useSetFlightPricing();
  const form = useForm<
    z.input<typeof flightPricingSchema>,
    unknown,
    FlightPricingInput
  >({
    resolver: zodResolver(flightPricingSchema),
    defaultValues: {
      usdRate: current?.usdRate ? Number(current.usdRate) : "",
      serviceFeePercent: current ? Number(current.serviceFeePercent) : 5,
      note: "",
    },
  });
  const { errors, isDirty } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync(values);
      toast.success(copy.pricing.saved);
    } catch {
      // Shown in the alert below.
    }
  });

  if (!canManage) {
    return (
      <p className="text-[12px] text-muted-foreground">{copy.pricing.managerOnly}</p>
    );
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="grid gap-4" noValidate>
      {save.isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {save.error instanceof Error ? save.error.message : copy.pricing.loadFailed}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          id="flight-service-fee"
          label={copy.pricing.serviceFee}
          hint={copy.pricing.serviceFeeHint}
          error={errors.serviceFeePercent?.message}
          step="0.01"
          {...form.register("serviceFeePercent")}
        />
        <NumberField
          id="flight-usd-rate"
          label={copy.pricing.usdRate}
          hint={copy.pricing.usdRateHint}
          error={errors.usdRate?.message}
          step="0.01"
          {...form.register("usdRate")}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="flight-pricing-note">{copy.pricing.note}</Label>
        <Input
          id="flight-pricing-note"
          maxLength={200}
          placeholder={copy.pricing.notePlaceholder}
          {...form.register("note")}
        />
      </div>
      <Button
        type="submit"
        size="sm"
        className="justify-self-start"
        disabled={current !== null && !isDirty}
        isLoading={save.isPending}
      >
        {copy.pricing.save}
      </Button>
    </form>
  );
}

function NumberField({
  id,
  label,
  hint,
  error,
  ...input
}: {
  id: string;
  label: string;
  hint: string;
  error?: string;
} & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint`}
        {...input}
      />
      <p
        id={`${id}-hint`}
        className={cn(
          "text-[11.5px]",
          error ? "text-destructive-text" : "text-muted-foreground",
        )}
      >
        {error ?? hint}
      </p>
    </div>
  );
}

function ProviderCard() {
  const provider = useFlightProvider();

  if (provider.isPending) {
    return (
      <Card variant="solid" radius="lg" className="gap-4 p-6">
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-24" />
      </Card>
    );
  }
  if (provider.isError) {
    return (
      <TableError
        title={copy.provider.loadFailed}
        error={provider.error}
        onRetry={() => void provider.refetch()}
        isRetrying={provider.isRefetching}
      />
    );
  }

  const p = provider.data;
  return (
    <Card variant="solid" radius="lg" className="p-6">
      <CardHeader className="p-0 pb-4">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Plane className="size-4 text-primary" aria-hidden />
          {copy.provider.title}
          <Badge variant={p.mode === "live" ? "softSuccess" : "softWarning"} size="sm">
            {copy.provider.mode[p.mode]}
          </Badge>
        </CardTitle>
        <CardDescription>{copy.provider.body}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {!p.reachable ? (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{copy.provider.unreachable}</AlertDescription>
          </Alert>
        ) : null}
        <dl className="grid gap-3 text-[13px]">
          <Fact
            label={copy.provider.balance}
            value={p.balanceUsd === null ? "—" : `US$${p.balanceUsd}`}
          />
          <Fact
            label={copy.provider.searches}
            value={p.searchesRemaining === null ? "—" : String(p.searchesRemaining)}
          />
          <Fact
            label={copy.provider.payment}
            value={p.paymentReady ? copy.provider.yes : copy.provider.no}
            warn={p.reachable && !p.paymentReady}
          />
          <Fact
            label={copy.provider.payments}
            value={copy.provider.wallet[p.wallet]}
            warn={p.wallet === "unavailable"}
          />
        </dl>
      </CardContent>
    </Card>
  );
}

function Fact({
  label,
  value,
  warn = false,
}: {
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/50 pb-2 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("text-right font-medium", warn && "text-destructive-text")}>
        {value}
      </dd>
    </div>
  );
}
