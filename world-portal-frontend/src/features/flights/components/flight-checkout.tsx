"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Clock, Info, ShieldCheck, Wallet } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { ConfirmDialog, useNow } from "@/components/admin";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { flights as copy } from "@/content/flights";
import { useApplicantSession } from "@/features/applicant/hooks/use-applicant-session";
import { useBookFlight, useFlightQuote } from "@/features/flights/api/use-flights";
import {
  clock,
  duration,
  localDate,
  localTime,
  nairaEstimate,
  percent,
  secondsUntil,
  usd,
} from "@/features/flights/format";
import type { FlightQuote, Travellers, TravellerType } from "@/features/flights/types";
import { CountrySelect } from "@/features/trip/components/country-select";
import { ApiError } from "@/lib/api-client";
import { cn, formatCurrency } from "@/lib/utils";
import {
  type FlightBookingInput,
  flightBookingSchema,
  type FlightPassengerInput,
} from "@/validations/flights";

const errorText = (error: unknown) =>
  error instanceof ApiError && error.status === 402
    ? copy.checkout.notEnough
    : error instanceof ApiError || error instanceof Error
      ? error.message
      : copy.checkout.failed;

/** One slot per seat searched, adults first: the order the API checks. */
function travellerTypes(t: Travellers): TravellerType[] {
  return [
    ...Array<TravellerType>(t.adults).fill("adult"),
    ...Array<TravellerType>(t.children).fill("child"),
    ...Array<TravellerType>(t.infants).fill("infant"),
  ];
}

const blankTraveller = (): FlightPassengerInput => ({
  gender: "m",
  givenName: "",
  familyName: "",
  bornOn: "",
  nationality: "NG",
  passport: { number: "", issuingCountry: "NG", issuedOn: "", expiresOn: "" },
});

function BackLink() {
  return (
    <Link
      href="/flights"
      onClick={(e) => {
        // Back to the same results when we came from them.
        if (window.history.length > 1) {
          e.preventDefault();
          window.history.back();
        }
      }}
      className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      {copy.checkout.back}
    </Link>
  );
}

/** Opens the chosen flight at a locked price, then takes the travellers and payment. */
export function FlightCheckout({
  offerId,
  searchId,
}: {
  offerId: string;
  searchId: string | null;
}) {
  const quote = useFlightQuote();
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (opened.current || !searchId) return;
    opened.current = true;
    quote.mutate({ offerId, searchId });
  }, [offerId, searchId, quote]);

  return (
    <div className="grid gap-6">
      <BackLink />
      {!searchId ? (
        <Alert>
          <AlertDescription>{copy.checkout.missingSearch}</AlertDescription>
        </Alert>
      ) : quote.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{errorText(quote.error)}</AlertDescription>
        </Alert>
      ) : quote.data ? (
        <CheckoutForm key={quote.data.quoteId} quote={quote.data} />
      ) : (
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      )}
    </div>
  );
}

function CheckoutForm({ quote }: { quote: FlightQuote }) {
  const router = useRouter();
  const session = useApplicantSession();
  const book = useBookFlight();
  const [confirming, setConfirming] = React.useState(false);
  const now = useNow(1_000);
  const left = secondsUntil(quote.expiresAt, now);
  const expired = left === 0;
  const { offer } = quote;
  const types = React.useMemo(
    () => travellerTypes(quote.travellers),
    [quote.travellers],
  );
  const price = offer.price;
  const total = price ? usd(price.total) : "";

  const form = useForm<FlightBookingInput>({
    resolver: zodResolver(flightBookingSchema),
    defaultValues: {
      quoteId: quote.quoteId,
      contact: { email: session.email ?? "", phone: "" },
      address: { line1: "", city: "", postalCode: "", country: "NG" },
      passengers: types.map(blankTraveller),
    },
  });
  const { errors } = form.formState;

  const pay = form.handleSubmit(
    async (values) => {
      try {
        const result = await book.mutateAsync(values);
        router.push(
          `/flights/bookings/${encodeURIComponent(result.booking.reference)}`,
        );
      } catch {
        setConfirming(false);
      }
    },
    () => setConfirming(false),
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.trigger().then((ok) => ok && setConfirming(true));
        }}
        className="grid gap-6"
      >
        <section className="grid gap-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6">
          <div>
            <h2 className="text-base font-semibold">{copy.checkout.passengers}</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {copy.checkout.passengersBody}
            </p>
          </div>
          {types.map((type, i) => {
            const e = errors.passengers?.[i];
            return (
              <fieldset
                key={i}
                className="grid gap-4 rounded-xl border border-border/70 p-4"
              >
                <legend className="px-1 text-[12.5px] font-semibold">
                  {copy.checkout.passenger(i + 1, type)}
                </legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id={`p${i}-given`}
                    label={copy.checkout.givenName}
                    error={e?.givenName?.message}
                  >
                    <Input
                      id={`p${i}-given`}
                      autoComplete={i === 0 ? "given-name" : "off"}
                      {...form.register(`passengers.${i}.givenName`)}
                    />
                  </Field>
                  <Field
                    id={`p${i}-family`}
                    label={copy.checkout.familyName}
                    error={e?.familyName?.message}
                  >
                    <Input
                      id={`p${i}-family`}
                      autoComplete={i === 0 ? "family-name" : "off"}
                      {...form.register(`passengers.${i}.familyName`)}
                    />
                  </Field>
                  <Controller
                    control={form.control}
                    name={`passengers.${i}.gender`}
                    render={({ field }) => (
                      <Choice
                        id={`p${i}-gender`}
                        label={copy.checkout.gender}
                        value={field.value}
                        options={copy.checkout.genders}
                        onChange={field.onChange}
                      />
                    )}
                  />
                  <Field
                    id={`p${i}-born`}
                    label={copy.checkout.bornOn}
                    error={e?.bornOn?.message}
                  >
                    <Input
                      id={`p${i}-born`}
                      type="date"
                      {...form.register(`passengers.${i}.bornOn`)}
                    />
                  </Field>
                  <Controller
                    control={form.control}
                    name={`passengers.${i}.nationality`}
                    render={({ field }) => (
                      <CountrySelect
                        label={copy.checkout.nationality}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id={`p${i}-pp`}
                    label={copy.checkout.passport}
                    error={e?.passport?.number?.message}
                  >
                    <Input
                      id={`p${i}-pp`}
                      autoComplete="off"
                      className="font-mono uppercase"
                      {...form.register(`passengers.${i}.passport.number`)}
                    />
                  </Field>
                  <Controller
                    control={form.control}
                    name={`passengers.${i}.passport.issuingCountry`}
                    render={({ field }) => (
                      <CountrySelect
                        label={copy.checkout.passportCountry}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                  <Field
                    id={`p${i}-ppi`}
                    label={copy.checkout.passportIssued}
                    error={e?.passport?.issuedOn?.message}
                  >
                    <Input
                      id={`p${i}-ppi`}
                      type="date"
                      {...form.register(`passengers.${i}.passport.issuedOn`)}
                    />
                  </Field>
                  <Field
                    id={`p${i}-ppe`}
                    label={copy.checkout.passportExpiry}
                    error={e?.passport?.expiresOn?.message}
                  >
                    <Input
                      id={`p${i}-ppe`}
                      type="date"
                      {...form.register(`passengers.${i}.passport.expiresOn`)}
                    />
                  </Field>
                </div>
              </fieldset>
            );
          })}
        </section>

        <section className="grid gap-3 rounded-2xl border border-border/80 bg-card p-5 sm:grid-cols-2 sm:p-6">
          <div className="sm:col-span-2">
            <h2 className="text-base font-semibold">{copy.checkout.address}</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {copy.checkout.addressBody}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Field
              id="address-line1"
              label={copy.checkout.line1}
              error={errors.address?.line1?.message}
            >
              <Input
                id="address-line1"
                autoComplete="address-line1"
                {...form.register("address.line1")}
              />
            </Field>
          </div>
          <Field
            id="address-city"
            label={copy.checkout.city}
            error={errors.address?.city?.message}
          >
            <Input
              id="address-city"
              autoComplete="address-level2"
              {...form.register("address.city")}
            />
          </Field>
          <Field
            id="address-postal"
            label={copy.checkout.postalCode}
            error={errors.address?.postalCode?.message}
          >
            <Input
              id="address-postal"
              autoComplete="postal-code"
              {...form.register("address.postalCode")}
            />
          </Field>
          <Controller
            control={form.control}
            name="address.country"
            render={({ field }) => (
              <CountrySelect
                label={copy.checkout.country}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </section>

        <section className="grid gap-3 rounded-2xl border border-border/80 bg-card p-5 sm:grid-cols-2 sm:p-6">
          <div className="sm:col-span-2">
            <h2 className="text-base font-semibold">{copy.checkout.contact}</h2>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {copy.checkout.contactBody}
            </p>
          </div>
          <Field
            id="contact-email"
            label={copy.checkout.email}
            error={errors.contact?.email?.message}
          >
            <Input
              id="contact-email"
              type="email"
              autoComplete="email"
              {...form.register("contact.email")}
            />
          </Field>
          <Field
            id="contact-phone"
            label={copy.checkout.phone}
            error={errors.contact?.phone?.message}
          >
            <Input
              id="contact-phone"
              type="tel"
              autoComplete="tel"
              placeholder="+234"
              {...form.register("contact.phone")}
            />
          </Field>
        </section>

        {book.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{errorText(book.error)}</AlertDescription>
          </Alert>
        ) : null}

        <Button
          type="submit"
          size="lg"
          disabled={expired || !price}
          isLoading={book.isPending}
          loadingText={copy.checkout.paying}
          className="sm:justify-self-start"
        >
          <Wallet className="size-4" />
          {copy.checkout.pay(total)}
        </Button>
      </form>

      <aside className="grid gap-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6 lg:sticky lg:top-28">
        <div>
          <p className="text-[12px] font-medium text-muted-foreground">
            {copy.checkout.title}
          </p>
          <p className="mt-0.5 text-base font-semibold">{offer.airline.name}</p>
        </div>
        <div className="grid gap-3">
          {offer.slices.map((s, i) => (
            <div key={i} className="grid gap-0.5 text-[13px]">
              <p className="font-semibold">
                {s.origin.iataCode} → {s.destination.iataCode}
              </p>
              <p className="text-muted-foreground">
                {localDate(s.departAt)} · {localTime(s.departAt)}–
                {localTime(s.arriveAt)} · {duration(s.durationMinutes)} ·{" "}
                {s.stops === 0 ? copy.results.direct1 : copy.results.stops(s.stops)}
              </p>
            </div>
          ))}
        </div>
        {price ? (
          <dl className="grid gap-1.5 border-t border-border/70 pt-4 text-[13px]">
            <Row label={copy.checkout.fare} value={usd(price.fare)} />
            <Row
              label={copy.checkout.fee(percent(price.serviceFeePercent))}
              value={usd(price.serviceFee)}
            />
            <Row label={copy.checkout.total} value={total} strong />
            <p className="text-right text-[11.5px] text-muted-foreground tabular-nums">
              {copy.checkout.perSeat(
                formatCurrency(Number(offer.pricePerSeat), offer.totalCurrency),
                offer.seats,
              )}
            </p>
            {price.nairaEstimate ? (
              <p className="text-right text-[11.5px] text-muted-foreground tabular-nums">
                {copy.checkout.aboutNaira(nairaEstimate(price.nairaEstimate))}
              </p>
            ) : null}
          </dl>
        ) : null}
        <p
          className={cn(
            "flex items-center gap-2 rounded-xl p-3 text-[12.5px]",
            expired
              ? "bg-destructive-wash text-destructive-text"
              : "bg-muted text-muted-foreground",
          )}
          role="status"
        >
          <Clock className="size-4 shrink-0" aria-hidden />
          {expired ? copy.checkout.expired : copy.checkout.priceHolds(clock(left))}
        </p>
        <p className="flex items-start gap-2 text-[12px] text-muted-foreground">
          <ShieldCheck
            className="mt-0.5 size-4 shrink-0 text-success-text"
            aria-hidden
          />
          {copy.checkout.confirmBody(total)}
        </p>
        <p className="flex items-start gap-2 text-[12px] text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {copy.checkout.noChanges}
        </p>
      </aside>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={copy.checkout.confirmTitle(total)}
        description={copy.checkout.confirmBody(total)}
        confirmLabel={copy.checkout.confirmAction}
        isPending={book.isPending}
        confirmDisabled={expired}
        onConfirm={() => void pay()}
      />
    </div>
  );
}

function Row({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt
        className={cn(
          strong ? "font-semibold text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
      </dt>
      <dd className={cn("tabular-nums", strong && "text-base font-bold")}>{value}</dd>
    </div>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-[11.5px] text-destructive-text">{error}</p> : null}
    </div>
  );
}

function Choice({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(options).map(([v, text]) => (
            <SelectItem key={v} value={v}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
