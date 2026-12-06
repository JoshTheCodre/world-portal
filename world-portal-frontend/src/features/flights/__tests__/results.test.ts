import { describe, expect, it } from "vitest";

import { flights as copy } from "@/content/flights";
import {
  bestOf,
  composePhone,
  layoverMinutes,
  searchHrefFor,
  sortOffers,
  splitPhone,
  trackerFor,
  tripLastDay,
} from "@/features/flights/results";

import {
  ABV,
  ACC,
  LOS,
  makeOffer,
  makeQuote,
  makeSegment,
  makeSlice,
} from "./fixtures";

const direct = (id: string, total: string, departAt: string, minutes: number) =>
  makeOffer({
    id,
    total,
    slices: [makeSlice([makeSegment({ departAt, durationMinutes: minutes })])],
  });

const cheap = direct("cheap", "80.00", "2099-12-20T14:00:00", 150);
const fast = direct("fast", "120.00", "2099-12-20T09:00:00", 60);
const early = direct("early", "100.00", "2099-12-20T05:45:00", 90);

describe("sorting the results", () => {
  it("sorts by price, by time in the air, or by first departure", () => {
    const offers = [fast, cheap, early];
    expect(sortOffers(offers, "cheapest").map((o) => o.id)).toEqual([
      "cheap",
      "early",
      "fast",
    ]);
    expect(sortOffers(offers, "fastest").map((o) => o.id)).toEqual([
      "fast",
      "early",
      "cheap",
    ]);
    expect(sortOffers(offers, "earliest").map((o) => o.id)).toEqual([
      "early",
      "fast",
      "cheap",
    ]);
    // The list it was given is left as it was.
    expect(offers.map((o) => o.id)).toEqual(["fast", "cheap", "early"]);
  });

  it("puts the cheaper of two equally fast flights first", () => {
    const pricier = direct("pricier", "150.00", "2099-12-20T09:00:00", 60);
    expect(sortOffers([pricier, fast], "fastest")[0].id).toBe("fast");
  });

  it("names the winner of each sort for the chips", () => {
    const best = bestOf([fast, cheap, early]);
    expect(best.cheapest?.id).toBe("cheap");
    expect(best.fastest?.id).toBe("fast");
    expect(best.earliest?.id).toBe("early");
    expect(bestOf([])).toEqual({ cheapest: null, fastest: null, earliest: null });
  });
});

describe("a change of planes", () => {
  it("is timed on the airport's own clock", () => {
    expect(layoverMinutes("2099-12-20T07:45:00", "2099-12-20T09:55:00")).toBe(130);
    expect(layoverMinutes("2099-12-20T23:30:00", "2099-12-21T01:00:00")).toBe(90);
  });

  it("is left blank when the times don't make sense", () => {
    expect(layoverMinutes("", "2099-12-20T09:55:00")).toBeNull();
    expect(layoverMinutes("2099-12-20T09:00:00", "2099-12-20T08:00:00")).toBeNull();
  });
});

describe("the last day of the trip", () => {
  it("is the final arrival, so an overnight return counts its landing day", () => {
    const quote = makeQuote({
      returnDate: "2099-12-27",
      offer: makeOffer({
        slices: [
          makeSlice([makeSegment()]),
          makeSlice([
            makeSegment({
              origin: ABV,
              destination: LOS,
              departAt: "2099-12-27T23:10:00",
              arriveAt: "2099-12-28T00:25:00",
            }),
          ]),
        ],
      }),
    });
    expect(tripLastDay(quote)).toBe("2099-12-28");
  });

  it("falls back to the trip's dates when the times are missing", () => {
    const quote = makeQuote({
      returnDate: "2099-12-27",
      offer: makeOffer({ slices: [] }),
    });
    expect(tripLastDay(quote)).toBe("2099-12-27");
  });
});

describe("the phone field", () => {
  it("joins the country code and the number as people type it", () => {
    expect(composePhone("+234", "0801 234 5678")).toBe("+2348012345678");
    expect(composePhone("+234", "801-234-5678")).toBe("+2348012345678");
    expect(composePhone("+44", "(020) 7946 0958")).toBe("+442079460958");
    expect(composePhone("+234", "")).toBe("");
  });

  it("keeps a number typed with its own country code", () => {
    expect(composePhone("+234", "+44 20 7946 0958")).toBe("+442079460958");
    expect(composePhone("+234", "00233 24 123 4567")).toBe("+233241234567");
  });

  it("splits a stored number back into its code and the rest", () => {
    expect(splitPhone("+2348012345678")).toEqual({
      code: "+234",
      local: "8012345678",
    });
    expect(splitPhone("+12025550123")).toEqual({ code: "+1", local: "2025550123" });
    expect(splitPhone("")).toEqual({ code: "+234", local: "" });
  });
});

describe("searching again for the same trip", () => {
  it("links to the results with the route, dates and travellers", () => {
    const quote = makeQuote({
      returnDate: "2099-12-27",
      travellers: { adults: 2, children: 1, infants: 1 },
      offer: makeOffer({
        slices: [
          makeSlice([
            makeSegment({ origin: LOS, destination: ACC, cabin: "BUSINESS" }),
          ]),
        ],
      }),
    });
    const url = new URL(searchHrefFor(quote), "https://example.test");
    expect(url.pathname).toBe("/flights");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: "LOS",
      to: "ACC",
      depart: "2099-12-20",
      return: "2099-12-27",
      adults: "2",
      children: "8",
      infants: "1",
      cabin: "business",
    });
    // No search id: the page searches afresh for today's prices.
    expect(url.searchParams.has("search")).toBe(false);
  });
});

describe("the booking tracker", () => {
  it("follows Paid → Issuing ticket → Confirmed", () => {
    expect(trackerFor("PENDING_PAYMENT")).toEqual({
      paid: "now",
      ticketing: "next",
      confirmed: "next",
    });
    expect(trackerFor("TICKETING")).toEqual({
      paid: "done",
      ticketing: "now",
      confirmed: "next",
    });
    expect(trackerFor("CONFIRMED")).toEqual({
      paid: "done",
      ticketing: "done",
      confirmed: "done",
    });
  });

  it("isn't shown for a booking that failed or was cancelled", () => {
    expect(trackerFor("FAILED")).toBeNull();
    expect(trackerFor("CANCELLED")).toBeNull();
  });
});

describe("search progress", () => {
  it("shows how many flights have come back, not LetsFG's working notes", () => {
    expect(
      copy.progress.checked(
        "49 offers so far, still enriching Google Flights, 3 connectors running",
      ),
    ).toBe("Found 49 flights so far…");
    expect(copy.progress.checked("1 offer")).toBe("Found 1 flight so far…");
    expect(copy.progress.checked("3/12")).toBe("Checked 3 of 12 airlines…");
  });

  it("falls back to the plain line for anything else", () => {
    expect(copy.progress.checked("0 offers so far")).toBe(copy.progress.body);
    expect(copy.progress.checked("connector kiwi_v2 warming")).toBe(copy.progress.body);
  });
});
