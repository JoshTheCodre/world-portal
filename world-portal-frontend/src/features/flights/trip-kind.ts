import { findAirport } from "@/features/flights/airports";
import type { Place } from "@/features/flights/types";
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
