"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeftRight,
  Pencil,
  PlaneTakeoff,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import type { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import { flights as copy } from "@/content/flights";
import {
  useFlightSearch,
  useStartFlightSearch,
} from "@/features/flights/api/use-flights";
import { AirportField } from "@/features/flights/components/airport-field";
import { OfferCard } from "@/features/flights/components/offer-card";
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
import type {
  FlightOffer,
  FlightSearch as FlightSearchView,
} from "@/features/flights/types";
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

/**
 * Search flights, then pick one. The search runs on LetsFG in the background:
 * we start it, then follow its progress until the offers arrive. Once a
 * search is under way the form folds into a one-line summary ("Change
 * search" opens it again), and the results are sorted and filtered in place.
 */
export function FlightSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = React.useMemo(
    () => fromParams(new URLSearchParams(params.toString())),
    [params],
  );
  const searchId = params.get("search");
  const start = useStartFlightSearch();
  const results = useFlightSearch(searchId);
  const search = results.data;
  const [roundTrip, setRoundTrip] = React.useState(Boolean(initial?.returnDate));
  const [sort, setSort] = React.useState<Sort>("cheapest");
  const [stops, setStops] = React.useState<Stops>("any");
  // A search in the URL shows its summary; a fresh visit shows the form.
  const [editing, setEditing] = React.useState(!initial);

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
  const { errors } = form.formState;
  const childAges = useWatch({ control: form.control, name: "childAges" }) ?? [];
  const departureDate = useWatch({ control: form.control, name: "departureDate" });
  const adults = Number(useWatch({ control: form.control, name: "adults" }) ?? 1);
  const infants = Number(useWatch({ control: form.control, name: "infants" }) ?? 0);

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
    if (ran.current || !initial || searchId) return;
    ran.current = true;
    const parsed = flightSearchSchema.safeParse(initial);
    if (parsed.success) run(parsed.data);
  }, [initial, searchId, run]);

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
        (o) => stops === "any" || maxStops(o) <= Number(stops),
      ),
    [search, stops],
  );
  const offers = React.useMemo(() => sortOffers(filtered, sort), [filtered, sort]);
  const best = React.useMemo(() => bestOf(filtered), [filtered]);
  const chipValue: Record<Sort, string> = {
    cheapest: best.cheapest ? priceText(best.cheapest) : "",
    fastest: best.fastest ? duration(totalMinutes(best.fastest)) : "",
    earliest: best.earliest ? localTime(departsAt(best.earliest)) : "",
  };

  const swap = () => {
    const { origin, destination } = form.getValues();
    form.setValue("origin", destination);
    form.setValue("destination", origin);
  };

  // City names come with the offers; until then the codes do.
  const firstSlice = search?.offers[0]?.slices[0];

  return (
    <div className="grid gap-8">
      {initial && !editing ? (
        <SearchSummary
          values={initial}
          from={placeLabel(initial.origin.toUpperCase(), firstSlice?.origin)}
          to={placeLabel(initial.destination.toUpperCase(), firstSlice?.destination)}
          onChange={() => setEditing(true)}
        />
      ) : null}

      {/* Hidden, not unmounted: "Search again" still reads its values. */}
      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        aria-label={copy.form.search}
        className={cn(
          "grid gap-5 rounded-3xl border border-border/80 bg-card p-5 shadow-sm sm:p-7",
          !editing && "hidden",
        )}
      >
        <div className="flex gap-2" role="radiogroup" aria-label="Trip type">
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
              className={cn(
                "h-9 rounded-full px-4 text-[13px] font-medium transition-colors",
                roundTrip === option.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="grid items-end gap-3 md:grid-cols-[1fr_auto_1fr]">
          <div className="grid gap-1.5">
            <Label htmlFor="flight-from">{copy.form.from}</Label>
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
                />
              )}
            />
            <FieldError id="flight-from-error" message={errors.origin?.message} />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={copy.form.swap}
            onClick={swap}
            className="mb-1 hidden justify-self-center md:inline-flex"
          >
            <ArrowLeftRight />
          </Button>
          <div className="grid gap-1.5">
            <Label htmlFor="flight-to">{copy.form.to}</Label>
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
                />
              )}
            />
            <FieldError id="flight-to-error" message={errors.destination?.message} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="grid gap-1.5">
            <Label htmlFor="flight-depart">{copy.form.depart}</Label>
            <Input
              id="flight-depart"
              type="date"
              min={today()}
              {...form.register("departureDate")}
              aria-invalid={Boolean(errors.departureDate)}
            />
            <FieldError message={errors.departureDate?.message} />
          </div>
          {roundTrip ? (
            <div className="grid gap-1.5">
              <Label htmlFor="flight-return">{copy.form.return}</Label>
              <Input
                id="flight-return"
                type="date"
                min={departureDate || today()}
                {...form.register("returnDate", {
                  setValueAs: (v: string) => v || undefined,
                })}
                aria-invalid={Boolean(errors.returnDate)}
              />
              <FieldError message={errors.returnDate?.message} />
            </div>
          ) : null}
          <CountSelect
            id="flight-adults"
            label={copy.form.adults}
            min={1}
            max={9}
            value={adults}
            onChange={(n) => form.setValue("adults", n)}
          />
          <CountSelect
            id="flight-children"
            label={copy.form.children}
            min={0}
            max={8}
            value={childAges.length}
            onChange={(n) =>
              form.setValue(
                "childAges",
                n
                  ? Array.from({ length: n }, (_, i) => Number(childAges[i] ?? 8))
                  : undefined,
              )
            }
          />
          <div className="grid gap-1.5">
            <Label htmlFor="flight-cabin">{copy.form.cabin}</Label>
            <Controller
              control={form.control}
              name="cabinClass"
              render={({ field }) => (
                <Select value={field.value ?? "economy"} onValueChange={field.onChange}>
                  <SelectTrigger id="flight-cabin">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(copy.form.cabins).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>

        {childAges.length ? (
          <div className="flex flex-wrap gap-3">
            {childAges.map((age, i) => (
              <CountSelect
                key={i}
                id={`flight-child-${i}`}
                label={copy.form.childAge(i + 1)}
                min={2}
                max={11}
                value={Number(age)}
                onChange={(n) => {
                  const next = [...childAges];
                  next[i] = n;
                  form.setValue("childAges", next);
                }}
              />
            ))}
          </div>
        ) : null}

        <div className="flex flex-wrap items-end justify-between gap-3">
          <CountSelect
            id="flight-infants"
            label={copy.form.infants}
            min={0}
            max={4}
            value={infants}
            onChange={(n) => form.setValue("infants", n, { shouldValidate: true })}
            error={errors.infants?.message}
          />
          <div className="flex flex-wrap gap-2">
            {initial ? (
              <Button type="button" variant="ghost" size="md" onClick={closeForm}>
                <X className="size-4" />
                {copy.results.summary.close}
              </Button>
            ) : null}
            <Button
              type="submit"
              size="md"
              isLoading={start.isPending}
              loadingText={copy.form.searching}
            >
              <Search className="size-4" />
              {copy.form.search}
            </Button>
          </div>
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
        <section className="grid gap-4" aria-label="Results">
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
                    "grid gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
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
                  <span className="text-[14px] font-semibold tabular-nums sm:text-[15px]">
                    {chipValue[option]}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {offers.length === 0 ? (
            <EmptyState
              icon={PlaneTakeoff}
              title={copy.results.emptyTitle}
              description={copy.results.empty}
            />
          ) : (
            offers.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                searchId={search.id}
                bookable={search.priced && !search.stale}
              />
            ))
          )}
        </section>
      )}
    </div>
  );
}

/** The search on screen, folded to one line, with a way to change it. */
function SearchSummary({
  values,
  from,
  to,
  onChange,
}: {
  values: FormValues;
  from: string;
  to: string;
  onChange: () => void;
}) {
  const dates = values.returnDate
    ? `${localDate(values.departureDate)} – ${localDate(values.returnDate)}`
    : `${localDate(values.departureDate)} · ${copy.results.summary.oneWay}`;
  const cabin = copy.form.cabins[values.cabinClass ?? "economy"];
  return (
    <section
      aria-label={copy.results.summary.change}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3 shadow-sm sm:px-5"
    >
      <div className="min-w-0">
        <p className="text-[15px] font-semibold">
          {from}
          <span aria-hidden> → </span>
          <span className="sr-only"> to </span>
          {to}
        </p>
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
    </section>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-36 rounded-2xl" />
      ))}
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

function CountSelect({
  id,
  label,
  min,
  max,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (n: number) => void;
  error?: string;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger id={id} className="min-w-[120px]" aria-invalid={Boolean(error)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError message={error} />
    </div>
  );
}
