import { findAirport } from "@/features/flights/airports";
import type { FlightOffer, Place } from "@/features/flights/types";
import { type Country, findCountry } from "@/lib/countries";

export type TripKind = {
  kind: "local" | "international";
  from: Country;
  to: Country;
};

/**
 * The country an airport is in: the built-in list first, else the place the
 * offers named for that end of the trip (an airport only the API knows, or a
 * city code such as LON, whose offers leave from LHR or LGW).
 */
export function airportCountry(
  code: string,
  place?: Place | null,
): Country | undefined {
  return findCountry(findAirport(code)?.country ?? place?.country);
}

/**
 * Whether a trip stays inside one country. Null when either end's country is
 * not known yet, so the page says nothing rather than guess.
 */
export function tripKind(
  fromCode: string,
  toCode: string,
  fromPlace?: Place | null,
  toPlace?: Place | null,
): TripKind | null {
  const from = airportCountry(fromCode, fromPlace);
  const to = airportCountry(toCode, toPlace);
  if (!from || !to) return null;
  return { kind: from.code === to.code ? "local" : "international", from, to };
}

/** The All / Local / International filter on the flight results. */
export type TripScope = "all" | TripKind["kind"];
export const TRIP_SCOPES: readonly TripScope[] = ["all", "local", "international"];

/**
 * Whether a flight stays inside one country, judged from every airport it
 * touches, so a connection abroad makes it international. Null when no
 * airport's country is known.
 */
export function offerKind(offer: FlightOffer): TripKind["kind"] | null {
  const countries = new Set<string>();
  for (const slice of offer.slices) {
    for (const segment of slice.segments) {
      for (const place of [segment.origin, segment.destination]) {
        const country = airportCountry(place.iataCode, place)?.code;
        if (country) countries.add(country);
      }
    }
  }
  if (countries.size === 0) return null;
  return countries.size === 1 ? "local" : "international";
}

/** Whether a flight belongs under the filter. All keeps every flight. */
export const fitsScope = (offer: FlightOffer, scope: TripScope) =>
  scope === "all" || offerKind(offer) === scope;
