import { describe, expect, it } from "vitest";

import { toFlightsQuery } from "@/features/flights/components/hero-flight-search";
import type { FlightSearch } from "@/features/flights/search";

const trip = (patch: Partial<FlightSearch> = {}): FlightSearch => ({
  trip: "return",
  from: "LOS",
  to: "LHR",
  depart: "2099-12-25",
  back: "2099-12-31",
  travellers: { adults: 1, children: 0, infants: 0 },
  cabin: "economy",
  ...patch,
});

const read = (s: FlightSearch) =>
  Object.fromEntries(new URLSearchParams(toFlightsQuery(s)));

describe("the home page's flight search, handed to /flights", () => {
  it("sends the route, dates, travellers and cabin in the names /flights reads", () => {
    expect(read(trip())).toEqual({
      from: "LOS",
      to: "LHR",
      depart: "2099-12-25",
      return: "2099-12-31",
      adults: "1",
      cabin: "economy",
    });
  });

  it("drops the return date on a one-way trip", () => {
    expect(read(trip({ trip: "one-way" }))).not.toHaveProperty("return");
  });

  it("names premium the way /flights does", () => {
    expect(read(trip({ cabin: "premium" })).cabin).toBe("premium_economy");
  });

  it("sends infants, and asks for children's ages rather than guessing them", () => {
    const q = read(trip({ travellers: { adults: 2, children: 1, infants: 1 } }));

    expect(q.adults).toBe("2");
    expect(q.infants).toBe("1");
    expect(q).not.toHaveProperty("children");
    expect(q.edit).toBe("1");
  });
});
