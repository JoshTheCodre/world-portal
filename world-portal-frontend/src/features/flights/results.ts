import type {
  FlightBookingStatus,
  FlightOffer,
  FlightQuote,
  Place,
} from "@/features/flights/types";

/**
 * Pure rules behind the flights pages: sorting the results, the values on the
 * sort chips, the trip's last day, the phone field and the booking tracker.
 * Kept out of the components so they can be tested on their own.
 */

export type Sort = "cheapest" | "fastest" | "earliest";

/** What the traveller pays, falling back to the airline's figure unpriced. */
export const priceOf = (o: FlightOffer) => Number(o.price?.total ?? o.totalAmount);

/** Time in the air and on the ground, every slice together. */
export const totalMinutes = (o: FlightOffer) =>
  o.slices.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0);

export const maxStops = (o: FlightOffer) =>
  Math.max(0, ...o.slices.map((s) => s.stops));

/** The first departure, as the airport's own clock ("2026-12-20T06:30:00"). */
export const departsAt = (o: FlightOffer) => o.slices[0]?.departAt ?? "";

const compare: Record<Sort, (a: FlightOffer, b: FlightOffer) => number> = {
  cheapest: (a, b) => priceOf(a) - priceOf(b),
  fastest: (a, b) => totalMinutes(a) - totalMinutes(b),
  // Local clock text compares in order: same format, same zone per airport.
  earliest: (a, b) => departsAt(a).localeCompare(departsAt(b)),
};

/** A sorted copy; ties keep the airlines' order, then the cheaper one first. */
export function sortOffers(offers: readonly FlightOffer[], sort: Sort): FlightOffer[] {
  return [...offers].sort(
    (a, b) =>
      compare[sort](a, b) || (sort === "cheapest" ? 0 : priceOf(a) - priceOf(b)),
  );
}

/** The winner of each sort, for the values shown on the chips. */
export function bestOf(
  offers: readonly FlightOffer[],
): Record<Sort, FlightOffer | null> {
  const first = (sort: Sort) => sortOffers(offers, sort)[0] ?? null;
  return {
    cheapest: first("cheapest"),
    fastest: first("fastest"),
    earliest: first("earliest"),
  };
}

/** Minutes from the airport-local clock text, without any timezone shift. */
const clockMinutes = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60_000 : Number.NaN;
};

/**
 * The wait between two flights at the same airport. Both times are that
 * airport's own clock, so the difference is real; null if it can't be told.
 */
export function layoverMinutes(arriveAt: string, departAt: string): number | null {
  const wait = clockMinutes(departAt) - clockMinutes(arriveAt);
  return Number.isFinite(wait) && wait >= 0 ? wait : null;
}

/** "Lagos (LOS)" when we know the city, else just the code. */
export const placeLabel = (code: string, place?: Place | null) =>
  place?.city ? `${place.city} (${code})` : code;

/**
 * The last day of the trip (YYYY-MM-DD): the final arrival when we have it,
 * else the return or departure date. The passport must outlast it.
 */
export function tripLastDay(quote: FlightQuote): string {
  const last = quote.offer.slices.at(-1);
  return (
    (last?.arriveAt ?? "").slice(0, 10) ||
    (last?.departAt ?? "").slice(0, 10) ||
    quote.returnDate ||
    quote.departureDate
  );
}

const CABINS = ["economy", "premium_economy", "business", "first"];

/**
 * The results page for the same trip, with no search id, so it searches
 * afresh on arrival. Children's ages aren't kept on a quote; 8 is the age
 * the search form starts each child at, and every age 2–11 is a child fare.
 */
export function searchHrefFor(quote: FlightQuote): string {
  const first = quote.offer.slices[0];
  if (!first) return "/flights";
  const { adults, children, infants } = quote.travellers;
  const p = new URLSearchParams({
    from: first.origin.iataCode,
    to: first.destination.iataCode,
    depart: quote.departureDate,
    adults: String(adults),
  });
  if (quote.returnDate) p.set("return", quote.returnDate);
  if (children) p.set("children", Array<string>(children).fill("8").join(","));
  if (infants) p.set("infants", String(infants));
  const cabin = first.segments[0]?.cabin?.toLowerCase();
  if (cabin && cabin !== "economy" && CABINS.includes(cabin)) p.set("cabin", cabin);
  return `/flights?${p.toString()}`;
}

/** Calling codes for the phone field, most-used first. */
export const dialCodes = [
  { country: "NG", code: "+234", name: "Nigeria" },
  { country: "GH", code: "+233", name: "Ghana" },
  { country: "KE", code: "+254", name: "Kenya" },
  { country: "ZA", code: "+27", name: "South Africa" },
  { country: "GB", code: "+44", name: "United Kingdom" },
  { country: "US", code: "+1", name: "United States / Canada" },
  { country: "AE", code: "+971", name: "United Arab Emirates" },
  { country: "DE", code: "+49", name: "Germany" },
  { country: "FR", code: "+33", name: "France" },
  { country: "CN", code: "+86", name: "China" },
  { country: "IN", code: "+91", name: "India" },
  { country: "SA", code: "+966", name: "Saudi Arabia" },
  { country: "CM", code: "+237", name: "Cameroon" },
  { country: "BJ", code: "+229", name: "Benin" },
  { country: "SN", code: "+221", name: "Senegal" },
  { country: "CI", code: "+225", name: "Côte d'Ivoire" },
  { country: "RW", code: "+250", name: "Rwanda" },
  { country: "EG", code: "+20", name: "Egypt" },
] as const;

/**
 * "+234" and "0801 234 5678" → "+2348012345678": digits only, and the
 * national leading 0 dropped, as it is when you dial from abroad. A number
 * typed with its own "+" or "00" keeps that country code instead.
 */
export function composePhone(code: string, local: string): string {
  const typed = local.trim();
  if (typed.startsWith("+") || typed.startsWith("00")) {
    const digits = typed.replace(/\D/g, "");
    return `+${typed.startsWith("00") ? digits.slice(2) : digits}`;
  }
  const digits = typed.replace(/\D/g, "").replace(/^0+/, "");
  return digits ? `${code}${digits}` : "";
}

/** Splits a stored "+2348012345678" back into the code and the number. */
export function splitPhone(phone: string, fallback = "+234") {
  // Longest code first, so "+1" never swallows "+12…" countries' numbers.
  const match = [...dialCodes]
    .sort((a, b) => b.code.length - a.code.length)
    .find((d) => phone.startsWith(d.code));
  // A code not on the list stays in the number box, "+" and all;
  // composePhone keeps a number typed with its own "+".
  return match
    ? { code: match.code as string, local: phone.slice(match.code.length) }
    : { code: fallback, local: phone };
}

export type TrackerStep = "paid" | "ticketing" | "confirmed";
export type TrackerState = "done" | "now" | "next";

/**
 * Where a booking is on Paid → Issuing ticket → Confirmed, or null when the
 * tracker doesn't apply (it failed, was cancelled, or isn't paid yet).
 */
export function trackerFor(
  status: FlightBookingStatus,
): Record<TrackerStep, TrackerState> | null {
  switch (status) {
    case "PAID":
    case "TICKETING":
      return { paid: "done", ticketing: "now", confirmed: "next" };
    case "CONFIRMED":
      return { paid: "done", ticketing: "done", confirmed: "done" };
    case "PENDING_PAYMENT":
      return { paid: "now", ticketing: "next", confirmed: "next" };
    default:
      return null;
  }
}
