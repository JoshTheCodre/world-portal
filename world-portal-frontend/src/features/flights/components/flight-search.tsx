"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Globe,
  Pencil,
  Plane,
  PlaneTakeoff,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { flushSync } from "react-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { flights as copy } from "@/content/flights";
import {
  useFlightSearch,
  useStartFlightSearch,
} from "@/features/flights/api/use-flights";
import {
  AirportField,
  rememberPlace,
} from "@/features/flights/components/airport-field";
import {
  bareInput,
  fieldBox,
  fieldLabel,
  fieldSlot,
} from "@/features/flights/components/field-box";
import { FlightsHero } from "@/features/flights/components/flights-hero";
import {
  FlightsFaq,
  type PopularRoute,
  PopularRoutes,
  TrustPoints,
} from "@/features/flights/components/flights-landing";
import { OfferCard, type OfferTag } from "@/features/flights/components/offer-card";
import {
  type Cabin,
  TravellersPicker,
} from "@/features/flights/components/travellers-picker";
import { duration, localDate, localTime, usd } from "@/features/flights/format";
import {
  bestOf,
  departsAt,
  maxStops,
  placeLabel,
  type Sort,
  sortOffers,
  totalMinutes,
} from "@/features/flights/results";
import {
  fitsScope,
  TRIP_SCOPES,
  type TripKind,
  tripKind,
  type TripScope,
} from "@/features/flights/trip-kind";
import type {
  FlightOffer,
  FlightSearch as FlightSearchView,
} from "@/features/flights/types";
import { resolveVisaRoute } from "@/features/visa/requirement";
import { ApiError } from "@/lib/api-client";
import { cn, formatCurrency } from "@/lib/utils";
import { type FlightSearchInput, flightSearchSchema } from "@/validations/flights";

type FormValues = z.input<typeof flightSearchSchema>;
type Stops = "any" | "0" | "1";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Reads a search back out of the URL. With `search=<id>` the same results
 * come back (Back from checkout) without asking the airlines again.
 */
function fromParams(params: URLSearchParams): FormValues | null {
  const origin = params.get("from");
  const destination = params.get("to");
  const departureDate = params.get("depart");
  if (!origin || !destination || !departureDate) return null;
  const childAges = (params.get("children") ?? "")
    .split(",")
    .filter(Boolean)
    .map(Number);
  return {
    origin,
    destination,
    departureDate,
    returnDate: params.get("return") ?? undefined,
    adults: Number(params.get("adults") ?? 1),
    childAges: childAges.length ? childAges : undefined,
    infants: Number(params.get("infants") ?? 0),
    cabinClass: (params.get("cabin") as FormValues["cabinClass"]) ?? "economy",
  };
}

function toParams(v: FlightSearchInput) {
  const p = new URLSearchParams({
    from: v.origin,
    to: v.destination,
    depart: v.departureDate,
    adults: String(v.adults),
  });
  if (v.returnDate) p.set("return", v.returnDate);
  if (v.childAges?.length) p.set("children", v.childAges.join(","));
  if (v.infants) p.set("infants", String(v.infants));
  if (v.cabinClass && v.cabinClass !== "economy") p.set("cabin", v.cabinClass);
  return p.toString();
}

/** What the traveller pays for an offer, as shown on its card. */
const priceText = (o: FlightOffer) =>
  o.price ? usd(o.price.total) : formatCurrency(Number(o.totalAmount), o.totalCurrency);

const sorts: Sort[] = ["cheapest", "fastest", "earliest"];
const sortLabel: Record<Sort, string> = {
  cheapest: copy.results.sortCheapest,
  fastest: copy.results.sortFastest,
  earliest: copy.results.sortEarliest,
};

const errorText = (error: unknown, fallback: string) =>
  error instanceof ApiError || error instanceof Error ? error.message : fallback;

/** Flights on one page of results. */
const PAGE_SIZE = 10;

/** A choice pill: the trip type, and All / Local / International. */
const pill = (active: boolean) =>
  cn(
    "h-9 rounded-full border px-4 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    active
      ? "border-primary/40 bg-primary/10 text-primary"
      : "border-transparent bg-muted text-muted-foreground hover:text-foreground",
  );

/**
 * Search flights, then pick one. The page opens on a photo hero with the
 * search card over it, and under that the promises, popular routes and
 * questions. Once a search is under way the hero folds to a strip, the form
 * to a one-line summary ("Change search" opens it again), and the results
 * take the page, sorted and filtered in place. The search itself runs on
 * LetsFG in the background: we start it, then follow it until offers arrive.
 */
export function FlightSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = React.useMemo(
    () => fromParams(new URLSearchParams(params.toString())),
    [params],
  );
  const searchId = params.get("search");
  // The home page's search counts children but can't ask their ages, so it
  // sends `edit=1`: the form opens for them rather than searching without.
  const editFirst = params.get("edit") === "1";
  const start = useStartFlightSearch();
  const results = useFlightSearch(searchId);
  const search = results.data;
  const [roundTrip, setRoundTrip] = React.useState(Boolean(initial?.returnDate));
  const [sort, setSort] = React.useState<Sort>("cheapest");
  const [stops, setStops] = React.useState<Stops>("any");
  // All / Local / International: filters the results, like Stops.
  const [scope, setScope] = React.useState<TripScope>("all");
  // The page of results on screen, for the list it was chosen on. Another
  // search, sort or filter is another list, so it starts at page 1.
  const [paging, setPaging] = React.useState({ list: "", page: 0 });
  // A search in the URL shows its summary; a fresh visit shows the form.
  const [editing, setEditing] = React.useState(!initial || editFirst);
  // Nothing searched yet: the full hero, the promises, routes and questions.
  const landing = !initial && !searchId && !start.isPending;

  const form = useForm<FormValues, unknown, FlightSearchInput>({
    resolver: zodResolver(flightSearchSchema),
    defaultValues: initial ?? {
      origin: "",
      destination: "",
      departureDate: "",
      returnDate: undefined,
      adults: 1,
      childAges: undefined,
      infants: 0,
      cabinClass: "economy",
    },
  });
  const { errors, isSubmitted } = form.formState;
  const childAges = useWatch({ control: form.control, name: "childAges" }) ?? [];
  const departureDate = useWatch({ control: form.control, name: "departureDate" });
  const adults = Number(useWatch({ control: form.control, name: "adults" }) ?? 1);
  const infants = Number(useWatch({ control: form.control, name: "infants" }) ?? 0);
  const cabin = (useWatch({ control: form.control, name: "cabinClass" }) ??
    "economy") as Cabin;

  const run = React.useCallback(
    (input: FlightSearchInput) =>
      start.mutate(input, {
        onSuccess: (started) =>
          router.replace(
            `/flights?${toParams(input)}&search=${encodeURIComponent(started.id)}`,
            { scroll: false },
          ),
      }),
    [router, start],
  );

  // A shared link with a route but no search id searches once on arrival.
  const ran = React.useRef(false);
  React.useEffect(() => {
    if (ran.current || !initial || searchId || editFirst) return;
    ran.current = true;
    const parsed = flightSearchSchema.safeParse(initial);
    if (parsed.success) run(parsed.data);
  }, [initial, searchId, editFirst, run]);

  // A form that can't be sent opens up, so its errors are seen.
  const submit = form.handleSubmit(
    (values) => {
      setEditing(false);
      run(roundTrip ? values : { ...values, returnDate: undefined });
    },
    () => setEditing(true),
  );

  // Close puts back the search on screen, so the summary and form agree.
  const closeForm = () => {
    if (initial) {
      form.reset(initial);
      setRoundTrip(Boolean(initial.returnDate));
    }
    setEditing(false);
  };

  const filtered = React.useMemo(
    () =>
      (search?.status === "complete" ? search.offers : []).filter(
        (o) => (stops === "any" || maxStops(o) <= Number(stops)) && fitsScope(o, scope),
      ),
    [search, stops, scope],
  );
  // Flights the Local / International filter alone hid, to say so.
  const hiddenByScope =
    scope !== "all" &&
    filtered.length === 0 &&
    (search?.status === "complete" ? search.offers : []).some(
      (o) => stops === "any" || maxStops(o) <= Number(stops),
    );
  const offers = React.useMemo(() => sortOffers(filtered, sort), [filtered, sort]);
  const pageCount = Math.max(1, Math.ceil(offers.length / PAGE_SIZE));
  const list = `${search?.id ?? ""}|${sort}|${stops}|${scope}`;
  const page = paging.list === list ? Math.min(paging.page, pageCount - 1) : 0;
  const shown = offers.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const goToPage = (next: number) => {
    setPaging({ list, page: next });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById("flight-results")
      ?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  };
  const best = React.useMemo(() => bestOf(filtered), [filtered]);
  const chipValue: Record<Sort, string> = {
    cheapest: best.cheapest ? priceText(best.cheapest) : "",
    fastest: best.fastest ? duration(totalMinutes(best.fastest)) : "",
    earliest: best.earliest ? localTime(departsAt(best.earliest)) : "",
  };
  // One flight can't be "the cheapest" of anything.
  const tagsFor = (offer: FlightOffer): OfferTag[] =>
    filtered.length < 2
      ? []
      : [
          ...(best.cheapest?.id === offer.id ? (["cheapest"] as const) : []),
          ...(best.fastest?.id === offer.id ? (["fastest"] as const) : []),
        ];

  // Fields set from outside are checked again only once the form was sent.
  const set = <K extends keyof FormValues>(name: K, value: FormValues[K]) =>
    form.setValue(name as never, value as never, { shouldValidate: isSubmitted });

  const swap = () => {
    const values = form.getValues();
    set("origin", values.destination);
    set("destination", values.origin);
  };

  const addReturn = () => {
    flushSync(() => setRoundTrip(true));
    document.getElementById("flight-return")?.focus();
  };

  // A popular route fills From and To, then hands over to the dates.
  const pickRoute = (route: PopularRoute) => {
    rememberPlace(route.from, route.fromCity);
    rememberPlace(route.to, route.toCity);
    set("origin", route.from);
    set("destination", route.to);
    const depart = document.getElementById("flight-depart");
    depart?.scrollIntoView({ block: "center", behavior: "smooth" });
    depart?.focus({ preventScroll: true });
  };

  // City names come with the offers; until then the codes do.
  const firstSlice = search?.offers[0]?.slices[0];

  return (
    <div className="grid gap-14 sm:gap-20">
      <FlightsHero compact={!landing}>
        {initial && !editing ? (
          <SearchSummary
            values={initial}
            from={placeLabel(initial.origin.toUpperCase(), firstSlice?.origin)}
            to={placeLabel(initial.destination.toUpperCase(), firstSlice?.destination)}
            trip={tripKind(
              initial.origin.toUpperCase(),
              initial.destination.toUpperCase(),
              firstSlice?.origin,
              firstSlice?.destination,
            )}
            onChange={() => setEditing(true)}
          />
        ) : null}

        {/* Hidden, not unmounted: "Search again" still reads its values. */}
        <form
          onSubmit={(e) => void submit(e)}
          noValidate
          aria-label={copy.form.search}
          className={cn(
            "grid gap-4 rounded-3xl border border-border/60 bg-card p-4 shadow-2xl shadow-brand-950/15 sm:p-6",
            !editing && "hidden",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex gap-2"
              role="radiogroup"
              aria-label={copy.form.tripType}
            >
              {[
                { label: copy.form.roundTrip, value: true },
                { label: copy.form.oneWay, value: false },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={roundTrip === option.value}
                  onClick={() => setRoundTrip(option.value)}
                  className={pill(roundTrip === option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {initial ? (
              <Button type="button" variant="ghost" size="sm" onClick={closeForm}>
                <X className="size-4" />
                {copy.results.summary.close}
              </Button>
            ) : null}
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]">
            {/* From | To, one box, the swap button on the seam. */}
            <div className="grid content-start gap-1.5 md:col-span-2 lg:col-span-1">
              <div className={cn(fieldBox, "relative grid sm:grid-cols-2")}>
                <div className={cn(fieldSlot, "h-16 pr-14 sm:pr-6")}>
                  <Label htmlFor="flight-from" className={fieldLabel}>
                    {copy.form.from}
                  </Label>
                  <Controller
                    control={form.control}
                    name="origin"
                    render={({ field }) => (
                      <AirportField
                        id="flight-from"
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={copy.form.fromPlaceholder}
                        invalid={Boolean(errors.origin)}
                        describedBy="flight-from-error"
                        className={bareInput}
                      />
                    )}
                  />
                </div>
                <div
                  className={cn(
                    fieldSlot,
                    "h-16 border-t border-border/70 pr-14 sm:border-t-0 sm:border-l sm:pr-4 sm:pl-7",
                  )}
                >
                  <Label htmlFor="flight-to" className={fieldLabel}>
                    {copy.form.to}
                  </Label>
                  <Controller
                    control={form.control}
                    name="destination"
                    render={({ field }) => (
                      <AirportField
                        id="flight-to"
                        value={field.value}
                        onChange={field.onChange}
                        placeholder={copy.form.toPlaceholder}
                        invalid={Boolean(errors.destination)}
                        describedBy="flight-to-error"
                        className={bareInput}
                      />
                    )}
                  />
                </div>
                <button
                  type="button"
                  aria-label={copy.form.swap}
                  onClick={swap}
                  className="absolute top-1/2 right-4 z-10 grid size-9 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-primary shadow-sm transition-[transform,border-color] hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-95 sm:right-auto sm:left-1/2 sm:-translate-x-1/2"
                >
                  <ArrowLeftRight
                    className="size-4 rotate-90 sm:rotate-0"
                    aria-hidden
                  />
                </button>
              </div>
              <FieldError id="flight-from-error" message={errors.origin?.message} />
              <FieldError id="flight-to-error" message={errors.destination?.message} />
            </div>

            {/* Depart | Return, one box; one-way offers to add a return. */}
            <div className="grid content-start gap-1.5">
              <div className={cn(fieldBox, "grid grid-cols-2")}>
                <div className={cn(fieldSlot, "h-16")}>
                  <Label htmlFor="flight-depart" className={fieldLabel}>
                    {copy.form.depart}
                  </Label>
                  <Input
                    id="flight-depart"
                    type="date"
                    min={today()}
                    {...form.register("departureDate")}
                    aria-invalid={Boolean(errors.departureDate)}
                    className={bareInput}
                  />
                </div>
                <div className={cn(fieldSlot, "h-16 border-l border-border/70")}>
                  {roundTrip ? (
                    <>
                      <Label htmlFor="flight-return" className={fieldLabel}>
                        {copy.form.return}
                      </Label>
                      <Input
                        id="flight-return"
                        type="date"
                        min={departureDate || today()}
                        {...form.register("returnDate", {
                          setValueAs: (v: string) => v || undefined,
                        })}
                        aria-invalid={Boolean(errors.returnDate)}
                        className={bareInput}
                      />
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={addReturn}
                      className="grid gap-0.5 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span className={fieldLabel}>{copy.form.return}</span>
                      <span className="flex h-6 items-center gap-1 text-[14px] font-semibold whitespace-nowrap text-primary">
                        <Plus className="size-4" aria-hidden />
                        {copy.form.addReturn}
                      </span>
                    </button>
                  )}
                </div>
              </div>
              <FieldError message={errors.departureDate?.message} />
              <FieldError message={errors.returnDate?.message} />
            </div>

            <TravellersPicker
              id="flight-travellers"
              className="content-start"
              value={{ adults, childAges: childAges.map(Number), infants, cabin }}
              onChange={(next) => {
                set("adults", next.adults);
                set("childAges", next.childAges.length ? next.childAges : undefined);
                set("infants", next.infants);
                set("cabinClass", next.cabin);
              }}
              error={
                errors.infants?.message ??
                errors.adults?.message ??
                errors.childAges?.message
              }
            />

            <Button
              type="submit"
              size="lg"
              isLoading={start.isPending}
              loadingText={copy.form.searching}
              className="h-14 rounded-2xl px-7 text-[15px] md:col-span-2 lg:col-span-1 lg:h-16"
            >
              <Search className="size-5" />
              {copy.form.searchShort}
            </Button>
          </div>
        </form>

        {start.isError ? (
          <Alert variant="destructive">
            <AlertDescription>
              {errorText(start.error, copy.progress.failed)}
            </AlertDescription>
          </Alert>
        ) : null}

        {start.isPending ? (
          <ResultsSkeleton />
        ) : results.isError ? (
          <SearchAgain
            message={
              results.error instanceof ApiError && results.error.status === 404
                ? copy.progress.gone
                : errorText(results.error, copy.progress.failed)
            }
            onClick={() => void submit()}
          />
        ) : !search ? (
          searchId ? (
            <ResultsSkeleton />
          ) : null
        ) : search.status === "searching" ? (
          <SearchProgress search={search} />
        ) : search.status === "failed" ? (
          <SearchAgain message={copy.progress.failed} onClick={() => void submit()} />
        ) : (
          <section
            id="flight-results"
            className="grid scroll-mt-28 gap-4"
            aria-label="Results"
          >
            {!search.priced ? (
              <Alert>
                <AlertDescription>{copy.results.notPriced}</AlertDescription>
              </Alert>
            ) : null}
            {search.stale ? (
              <SearchAgain message={copy.results.stale} onClick={() => void submit()} />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">
                  {copy.results.title(offers.length)}
                </h2>
                {search.priced ? (
                  <p className="text-[12px] text-muted-foreground">
                    {copy.results.estimate}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label={copy.results.scope.label}
                  className="inline-flex rounded-full bg-muted p-1"
                >
                  {TRIP_SCOPES.map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={scope === option}
                      onClick={() => setScope(option)}
                      className={cn(
                        "h-7 rounded-full px-3 text-[12.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        scope === option
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {copy.results.scope[option]}
                    </button>
                  ))}
                </div>
                <Select value={stops} onValueChange={(v) => setStops(v as Stops)}>
                  <SelectTrigger className="h-9 w-[150px]" aria-label="Stops">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">{copy.results.anyStops}</SelectItem>
                    <SelectItem value="0">{copy.results.direct}</SelectItem>
                    <SelectItem value="1">{copy.results.oneStop}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {offers.length > 0 ? (
              <div
                role="group"
                aria-label={copy.results.sortBy}
                className="grid grid-cols-3 gap-2"
              >
                {sorts.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={sort === option}
                    onClick={() => setSort(option)}
                    className={cn(
                      "grid gap-0.5 rounded-2xl border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-4 sm:py-3",
                      sort === option
                        ? "border-primary bg-primary/10 ring-1 ring-primary"
                        : "border-border/80 bg-card hover:border-primary/50",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[12px] font-medium",
                        sort === option ? "text-primary" : "text-muted-foreground",
                      )}
                    >
                      {sortLabel[option]}
                    </span>
                    <span className="text-[14px] font-semibold tabular-nums sm:text-[16px]">
                      {chipValue[option]}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {offers.length === 0 && hiddenByScope ? (
              <EmptyState
                icon={PlaneTakeoff}
                title={copy.results.scopeEmpty(copy.results.scope[scope])}
                description={copy.results.scopeEmptyBody(
                  copy.results.scope[scope === "local" ? "international" : "local"],
                )}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setScope("all")}
                  >
                    {copy.results.showAll}
                  </Button>
                }
              />
            ) : offers.length === 0 ? (
              <EmptyState
                icon={PlaneTakeoff}
                title={copy.results.emptyTitle}
                description={copy.results.empty}
              />
            ) : (
              shown.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  searchId={search.id}
                  bookable={search.priced && !search.stale}
                  tags={tagsFor(offer)}
                />
              ))
            )}
            {pageCount > 1 ? (
              <ResultsPager
                page={page}
                pageCount={pageCount}
                total={offers.length}
                onPage={goToPage}
              />
            ) : null}
          </section>
        )}
      </FlightsHero>

      {landing ? (
        <Container className="grid gap-14 sm:gap-20">
          <TrustPoints />
          <PopularRoutes onPick={pickRoute} />
          <FlightsFaq />
        </Container>
      ) : null}
    </div>
  );
}

/** The search on screen, folded to one line, with a way to change it. */
function SearchSummary({
  values,
  from,
  to,
  trip,
  onChange,
}: {
  values: FormValues;
  from: string;
  to: string;
  /** Local or international, once both countries are known. */
  trip: TripKind | null;
  onChange: () => void;
}) {
  const dates = values.returnDate
    ? `${localDate(values.departureDate)} – ${localDate(values.returnDate)}`
    : `${localDate(values.departureDate)} · ${copy.results.summary.oneWay}`;
  const cabin = copy.form.cabins[values.cabinClass ?? "economy"];
  const s = copy.results.summary;
  const visa =
    trip?.kind === "international"
      ? resolveVisaRoute(trip.from.code, trip.to.code).route
      : null;
  return (
    <section
      aria-label={copy.results.summary.change}
      className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border/60 bg-card px-5 py-4 shadow-2xl shadow-brand-950/15 sm:px-6"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <p className="text-[15px] font-semibold">
            {from}
            <span aria-hidden> → </span>
            <span className="sr-only"> to </span>
            {to}
          </p>
          {trip ? (
            <Badge
              variant={trip.kind === "local" ? "softNeutral" : "softInfo"}
              size="sm"
              data-trip-kind={trip.kind}
              className="gap-1.5"
            >
              <span aria-hidden>
                {trip.kind === "local"
                  ? trip.from.flag
                  : `${trip.from.flag} → ${trip.to.flag}`}
              </span>
              {s.kind[trip.kind]}
              <span className="sr-only">
                ,{" "}
                {trip.kind === "local"
                  ? s.within(trip.from.name)
                  : s.between(trip.from.name, trip.to.name)}
              </span>
            </Badge>
          ) : null}
        </div>
        <p className="text-[12.5px] text-muted-foreground">
          {[
            dates,
            copy.results.summary.travellers(
              Number(values.adults ?? 1),
              values.childAges?.length ?? 0,
              Number(values.infants ?? 0),
            ),
            cabin,
          ].join(" · ")}
        </p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onChange}>
        <Pencil className="size-4" />
        {copy.results.summary.change}
      </Button>
      {trip && visa ? (
        <p className="flex basis-full items-start gap-2 border-t border-border/60 pt-3 text-[12.5px] text-muted-foreground">
          <Globe className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          <span>
            {visa === "visa-free"
              ? s.visaFree(trip.from.name, trip.to.name)
              : s.visaNeeded(trip.from.name, trip.to.name)}
            {visa === "visa-free" ? null : (
              <>
                {" "}
                <Link
                  href="/apply"
                  className="font-medium text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {s.visaCheck}
                </Link>
              </>
            )}
          </span>
        </p>
      ) : null}
    </section>
  );
}

/** Previous, the page numbers (from sm) and Next, under the results. */
function ResultsPager({
  page,
  pageCount,
  total,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const text = copy.results.pages;
  return (
    <nav
      aria-label={text.label}
      className="flex flex-wrap items-center justify-between gap-3 pt-1"
    >
      <p
        className="text-[12.5px] text-muted-foreground tabular-nums"
        aria-live="polite"
      >
        {text.showing(
          page * PAGE_SIZE + 1,
          Math.min(total, (page + 1) * PAGE_SIZE),
          total,
        )}
      </p>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="size-4" />
          {text.previous}
        </Button>
        {Array.from({ length: pageCount }, (_, i) => (
          <Button
            key={i}
            type="button"
            variant={i === page ? "primary" : "ghost"}
            size="sm"
            aria-label={text.page(i + 1)}
            aria-current={i === page ? "page" : undefined}
            onClick={() => onPage(i)}
            className="hidden min-w-9 px-0 tabular-nums sm:inline-flex"
          >
            {i + 1}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
        >
          {text.next}
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </nav>
  );
}

/** Staggers the sweep so the cards shine one after another. */
const SHIMMER_DELAYS = [
  "[--shimmer-delay:0s]",
  "[--shimmer-delay:0.18s]",
  "[--shimmer-delay:0.36s]",
];

/** Three placeholder flights, shaped like the cards about to replace them. */
function ResultsSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true" data-flight-skeleton>
      <p className="sr-only">{copy.progress.loading}</p>
      {SHIMMER_DELAYS.map((delay) => (
        <OfferSkeleton key={delay} className={delay} />
      ))}
    </div>
  );
}

/** One grey block of a placeholder. */
function Bone({ className }: { className?: string }) {
  return <span className={cn("block rounded-md bg-muted", className)} />;
}

/** The outline of an OfferCard: airline, times and route, price and button. */
function OfferSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "shimmer grid gap-5 rounded-3xl border border-border/80 bg-card p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6",
        className,
      )}
    >
      <div className="grid gap-4">
        <div className="flex items-center gap-2">
          <Bone className="size-10 rounded-xl" />
          <Bone className="h-4 w-28" />
          <Bone className="h-5 w-16 rounded-full" />
        </div>
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-5">
          <div className="grid gap-1.5">
            <Bone className="h-6 w-14" />
            <Bone className="h-3 w-10" />
          </div>
          <div className="flex min-w-0 flex-col items-center gap-1.5">
            <Bone className="h-3 w-12" />
            <span className="relative h-px w-full border-t border-dashed border-border">
              <Plane className="absolute top-1/2 left-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 bg-card text-muted-foreground/50" />
            </span>
            <Bone className="h-3 w-14" />
          </div>
          <div className="grid justify-items-end gap-1.5">
            <Bone className="h-6 w-14" />
            <Bone className="h-3 w-10" />
          </div>
        </div>
        <Bone className="h-3 w-20" />
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
        <div className="grid gap-1.5 sm:justify-items-end">
          <Bone className="h-7 w-24" />
          <Bone className="h-3 w-16" />
        </div>
        <Bone className="h-10 w-32 rounded-xl sm:w-36" />
      </div>
    </div>
  );
}

/** While LetsFG asks the airlines: what is happening, and how far it got. */
function SearchProgress({ search }: { search: FlightSearchView }) {
  return (
    <section className="grid gap-4" aria-busy="true" aria-live="polite">
      <div className="flex items-start gap-3 rounded-2xl bg-muted p-4">
        <PlaneTakeoff className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="text-[14px] font-semibold">{copy.progress.title}</p>
          <p className="text-[12.5px] text-muted-foreground">
            {search.progress
              ? copy.progress.checked(search.progress)
              : copy.progress.body}
          </p>
        </div>
      </div>
      <ResultsSkeleton />
    </section>
  );
}

function SearchAgain({ message, onClick }: { message: string; onClick: () => void }) {
  return (
    <Alert>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{message}</span>
        <Button type="button" size="sm" variant="outline" onClick={onClick}>
          <RefreshCw className="size-4" />
          {copy.results.searchAgain}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function FieldError({ id, message }: { id?: string; message?: string }) {
  return message ? (
    <p id={id} className="text-[11.5px] text-destructive-text">
      {message}
    </p>
  ) : null;
}
