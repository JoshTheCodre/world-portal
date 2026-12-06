"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Clock,
  Info,
  Lock,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";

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
  CheckoutSteps,
  StepHeading,
  type StepState,
} from "@/features/flights/components/checkout-steps";
import { LowBalanceCard } from "@/features/flights/components/low-balance-card";
import { PhoneField } from "@/features/flights/components/phone-field";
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
import { searchHrefFor, tripLastDay } from "@/features/flights/results";
import type { FlightQuote, Travellers, TravellerType } from "@/features/flights/types";
import { CountrySelect } from "@/features/trip/components/country-select";
import { ApiError } from "@/lib/api-client";
import { cn, formatCurrency } from "@/lib/utils";
import {
  type FlightBookingInput,
  flightBookingSchemaFor,
  type FlightPassengerInput,
} from "@/validations/flights";

/** The wallet was short (HTTP 402): nothing was taken, so it isn't an error. */
const isLowBalance = (error: unknown) =>
  error instanceof ApiError && error.status === 402;

/** The search is too old to price again, or the fare has gone: search afresh. */
const needsNewSearch = (error: unknown) =>
  error instanceof ApiError && (error.status === 409 || error.status === 404);

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof Error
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

/**
 * Done steps are ticked; the first one not done is where you are.
 * Pay is never "done" here: paying leaves this page.
 */
function stepStates(done: boolean[]): StepState[] {
  const current = done.findIndex((d) => !d);
  return done.map((d, i) => (d ? "done" : i === current ? "current" : "todo"));
}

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
        <CheckoutForm key={quote.data.offer.id} quote={quote.data} />
      ) : (
        <div className="grid gap-4" aria-busy="true">
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      )}
    </div>
  );
}

/**
 * Checkout in four numbered steps: ① the flight and its held price,
 * ② the travellers, ③ the contact details, ④ pay. Errors show once a field
 * is left and clear as soon as it is put right. When the held price runs out,
 * a new one is fetched in place, so nothing typed is lost.
 */
export function CheckoutForm({ quote: opening }: { quote: FlightQuote }) {
  const router = useRouter();
  const session = useApplicantSession();
  const book = useBookFlight();
  const requote = useFlightQuote();
  const [quote, setQuote] = React.useState(opening);
  const [priceNote, setPriceNote] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  // The quote whose "price ran out" dialog was closed, so it stays closed.
  const [dismissed, setDismissed] = React.useState<string | null>(null);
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
  // The passport must outlast the trip: the same check the API makes.
  const schema = React.useMemo(
    () => flightBookingSchemaFor(tripLastDay(opening)),
    [opening],
  );

  const form = useForm<FlightBookingInput>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      quoteId: quote.quoteId,
      contact: { email: session.email ?? "", phone: "" },
      address: { line1: "", city: "", postalCode: "", country: "NG" },
      passengers: types.map(blankTraveller),
    },
  });
  const { errors } = form.formState;

  // Which steps are complete, from the same rules the Pay button checks.
  const values = useWatch({ control: form.control });
  const check = schema.safeParse(values);
  const missing = (...sections: string[]) =>
    !check.success &&
    check.error.issues.some((issue) => sections.includes(String(issue.path[0])));
  const ready = check.success;
  const [flightStep, travellersStep, contactStep, payStep] = stepStates([
    true,
    !missing("passengers"),
    !missing("address", "contact"),
    false,
  ]);

  const refresh = () => {
    setPriceNote(null);
    requote.mutate(
      { offerId: offer.id, searchId: quote.searchId },
      {
        onSuccess: (next) => {
          const before = quote.offer.price?.total;
          const after = next.offer.price?.total;
          setQuote(next);
          form.setValue("quoteId", next.quoteId);
          book.reset();
          setPriceNote(
            before && after && Number(before) !== Number(after)
              ? copy.checkout.priceChanged(usd(before), usd(after))
              : copy.checkout.priceSame,
          );
        },
      },
    );
  };

  const pay = form.handleSubmit(
    async (input) => {
      try {
        const result = await book.mutateAsync(input);
        router.push(
          `/flights/bookings/${encodeURIComponent(result.booking.reference)}`,
        );
      } catch {
        setConfirming(false);
        document
          .getElementById("checkout-pay")
          ?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    },
    () => setConfirming(false),
  );

  // After topping up: pay again with the same details (a new price first if
  // the held one ran out). Nothing was taken the first time.
  const retry = () => {
    if (expired) {
      refresh();
    } else {
      book.reset();
      setConfirming(true);
    }
  };

  // The browser's own focus scroll can leave the field under the phone's
  // pay bar, so bring the first problem to the middle of the screen.
  const showFirstProblem = () =>
    window.setTimeout(() => {
      const first = document.querySelector<HTMLElement>(
        '#checkout-form [aria-invalid="true"]',
      );
      first?.scrollIntoView({ block: "center" });
      first?.focus({ preventScroll: true });
    }, 0);

  const tooOld = requote.isError && needsNewSearch(requote.error);
  const showPriceEnded =
    expired && dismissed !== quote.quoteId && !book.isPending && !confirming;

  // `short` is the phone bar's label: the total already sits beside it.
  const payButton = (className?: string, short = false) =>
    expired ? (
      <Button
        type="button"
        size="lg"
        onClick={refresh}
        isLoading={requote.isPending}
        loadingText={copy.checkout.gettingPrice}
        className={className}
      >
        <RefreshCw className="size-4" />
        {copy.checkout.newPrice}
      </Button>
    ) : (
      <Button
        type="submit"
        size="lg"
        disabled={!price}
        isLoading={book.isPending}
        loadingText={copy.checkout.paying}
        className={className}
      >
        {ready ? <Wallet className="size-4" /> : <Lock className="size-4" />}
        {short ? copy.checkout.payNow : copy.checkout.pay(total)}
      </Button>
    );

  return (
    <div className="grid gap-6 pb-28 md:pb-0">
      <CheckoutSteps
        steps={[
          { name: copy.checkout.steps.flight, state: flightStep },
          { name: copy.checkout.steps.travellers, state: travellersStep },
          { name: copy.checkout.steps.contact, state: contactStep },
          { name: copy.checkout.steps.pay, state: payStep },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        {/* ① first on phones; beside the form from lg up. */}
        <aside
          aria-labelledby="step-flight"
          className="grid gap-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6 lg:sticky lg:top-28 lg:col-start-2 lg:row-start-1"
        >
          <StepHeading
            n={1}
            id="step-flight"
            title={copy.checkout.steps.flight}
            body={offer.airline.name}
            state={flightStep}
          />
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
                ? "bg-warning-wash text-warning-text"
                : "bg-muted text-muted-foreground",
            )}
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
        </aside>

        <form
          id="checkout-form"
          noValidate
          onSubmit={(e) =>
            void form.handleSubmit(() => setConfirming(true), showFirstProblem)(e)
          }
          className="grid gap-6 lg:col-start-1 lg:row-start-1"
        >
          <section
            aria-labelledby="step-travellers"
            className="grid gap-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6"
          >
            <StepHeading
              n={2}
              id="step-travellers"
              title={copy.checkout.steps.travellers}
              body={copy.checkout.passengersBody}
              state={travellersStep}
            />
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
                        aria-invalid={Boolean(e?.givenName)}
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
                        aria-invalid={Boolean(e?.familyName)}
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
                        aria-invalid={Boolean(e?.bornOn)}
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
                        aria-invalid={Boolean(e?.passport?.number)}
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
                        aria-invalid={Boolean(e?.passport?.issuedOn)}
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
                        aria-invalid={Boolean(e?.passport?.expiresOn)}
                        {...form.register(`passengers.${i}.passport.expiresOn`)}
                      />
                    </Field>
                  </div>
                </fieldset>
              );
            })}
          </section>

          <section
            aria-labelledby="step-contact"
            className="grid gap-5 rounded-2xl border border-border/80 bg-card p-5 sm:p-6"
          >
            <StepHeading
              n={3}
              id="step-contact"
              title={copy.checkout.steps.contact}
              body={copy.checkout.contactBody}
              state={contactStep}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                id="contact-email"
                label={copy.checkout.email}
                error={errors.contact?.email?.message}
              >
                <Input
                  id="contact-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={Boolean(errors.contact?.email)}
                  {...form.register("contact.email")}
                />
              </Field>
              <Controller
                control={form.control}
                name="contact.phone"
                render={({ field }) => (
                  <PhoneField
                    id="contact-phone"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.contact?.phone?.message}
                  />
                )}
              />
            </div>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              {/* Padding, not margin: a legend sits outside the grid's gaps. */}
              <legend className="pb-3 text-[13px] font-semibold">
                {copy.checkout.address}
                <span className="block text-[12px] font-normal text-muted-foreground">
                  {copy.checkout.addressBody}
                </span>
              </legend>
              <div className="sm:col-span-2">
                <Field
                  id="address-line1"
                  label={copy.checkout.line1}
                  error={errors.address?.line1?.message}
                >
                  <Input
                    id="address-line1"
                    autoComplete="address-line1"
                    aria-invalid={Boolean(errors.address?.line1)}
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
                  aria-invalid={Boolean(errors.address?.city)}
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
                  aria-invalid={Boolean(errors.address?.postalCode)}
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
            </fieldset>
          </section>

          <section
            id="checkout-pay"
            aria-labelledby="step-pay"
            className="grid gap-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6"
          >
            <StepHeading
              n={4}
              id="step-pay"
              title={copy.checkout.steps.pay}
              body={ready ? copy.checkout.confirmBody(total) : copy.checkout.payLocked}
              state={payStep}
            />
            {priceNote ? (
              <p role="status" className="rounded-xl bg-muted p-3 text-[12.5px]">
                {priceNote}
              </p>
            ) : null}
            {isLowBalance(book.error) ? (
              <LowBalanceCard
                amount={total}
                onRetry={retry}
                retryLabel={expired ? copy.checkout.newPrice : undefined}
                retrying={requote.isPending}
              />
            ) : book.isError ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(book.error)}</AlertDescription>
              </Alert>
            ) : null}
            {requote.isError && !tooOld ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(requote.error)}</AlertDescription>
              </Alert>
            ) : null}
            {payButton("hidden md:inline-flex md:justify-self-start")}
            <p className="flex items-start gap-2 text-[12px] text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              {copy.checkout.noChanges}
            </p>
          </section>

          {/* Phones: the total and Pay stay in reach while you scroll. */}
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg md:hidden">
            <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[17px] leading-tight font-bold tabular-nums">
                  {total}
                </p>
                <p
                  className={cn(
                    "text-[11.5px] tabular-nums",
                    expired ? "text-warning-text" : "text-muted-foreground",
                  )}
                >
                  {expired
                    ? copy.checkout.heldEnded
                    : copy.checkout.heldFor(clock(left))}
                </p>
              </div>
              {payButton("shrink-0", true)}
            </div>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        tone="default"
        title={copy.checkout.confirmTitle(total)}
        description={copy.checkout.confirmBody(total)}
        confirmLabel={copy.checkout.confirmAction}
        isPending={book.isPending}
        confirmDisabled={expired}
        onConfirm={() => void pay()}
      />

      <ConfirmDialog
        open={showPriceEnded}
        onOpenChange={(open) => (!open ? setDismissed(quote.quoteId) : undefined)}
        tone="default"
        title={copy.checkout.priceEnded.title}
        description={
          tooOld ? copy.checkout.priceEnded.tooOld : copy.checkout.priceEnded.body
        }
        cancelLabel={copy.checkout.priceEnded.notNow}
        confirmLabel={
          tooOld ? copy.checkout.priceEnded.newSearch : copy.checkout.newPrice
        }
        isPending={requote.isPending}
        onConfirm={() => (tooOld ? router.push(searchHrefFor(quote)) : refresh())}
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
