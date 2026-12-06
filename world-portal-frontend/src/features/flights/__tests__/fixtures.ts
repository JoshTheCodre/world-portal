import type {
  FlightOffer,
  FlightQuote,
  FlightSearch,
  Place,
  Segment,
  Slice,
} from "@/features/flights/types";

/**
 * Made-up flights for tests: real airport codes, invented fares and flight
 * numbers. Dates are in 2099 so "the trip ends" is always in the future.
 */

const place = (iataCode: string, city: string): Place => ({
  iataCode,
  name: `${city} airport`,
  city,
});

export const LOS = place("LOS", "Lagos");
export const ABV = place("ABV", "Abuja");
export const ACC = place("ACC", "Accra");

export function makeSegment(over: Partial<Segment> = {}): Segment {
  return {
    flightNumber: "XX 101",
    carrier: "Test Air",
    carrierCode: "XX",
    origin: LOS,
    destination: ABV,
    departAt: "2099-12-20T06:30:00",
    arriveAt: "2099-12-20T07:45:00",
    durationMinutes: 75,
    cabin: "economy",
    aircraft: "Boeing 737",
    ...over,
  };
}

export function makeSlice(segments: Segment[]): Slice {
  const first = segments[0];
  const last = segments.at(-1) ?? first;
  return {
    origin: first.origin,
    destination: last.destination,
    departAt: first.departAt,
    arriveAt: last.arriveAt,
    // Each leg's flying time, plus an hour to change planes between legs.
    durationMinutes: segments.reduce(
      (sum, s, i) => sum + (s.durationMinutes ?? 0) + (i > 0 ? 60 : 0),
      0,
    ),
    stops: segments.length - 1,
    segments,
  };
}

export function makeOffer({
  id = "off_1",
  airline = "Test Air",
  total = "98.70",
  slices = [makeSlice([makeSegment()])],
  ...over
}: Omit<Partial<FlightOffer>, "airline"> & {
  total?: string;
  airline?: string;
} = {}): FlightOffer {
  return {
    id,
    airline: { name: airline, iataCode: "XX" },
    pricePerSeat: total,
    seats: 1,
    totalAmount: total,
    totalCurrency: "USD",
    price: {
      currency: "USD",
      fare: total,
      serviceFee: "0.00",
      serviceFeePercent: "0",
      total,
      nairaEstimate: null,
    },
    slices,
    bag: null,
    conditions: { refundable: null, changeable: null, estimate: false },
    seatsLeft: null,
    ...over,
  };
}

export function makeQuote(over: Partial<FlightQuote> = {}): FlightQuote {
  return {
    quoteId: "7f9c5c34-31a8-4a2e-9a9b-2f1c2c1e6b11",
    expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    searchId: "0d4f0f7e-0b7e-4a5e-8f39-6a3f6a1c2b10",
    departureDate: "2099-12-20",
    returnDate: null,
    travellers: { adults: 1, children: 0, infants: 0 },
    offer: makeOffer(),
    ...over,
  };
}

export function makeSearch(over: Partial<FlightSearch> = {}): FlightSearch {
  return {
    id: "0d4f0f7e-0b7e-4a5e-8f39-6a3f6a1c2b10",
    status: "complete",
    progress: null,
    origin: "LOS",
    destination: "ABV",
    departureDate: "2099-12-20",
    returnDate: null,
    travellers: { adults: 1, children: 0, infants: 0 },
    priced: true,
    stale: false,
    offers: [],
    ...over,
  };
}
