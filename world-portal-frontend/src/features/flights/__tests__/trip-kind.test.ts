import { describe, expect, it } from "vitest";

import {
  airportCountry,
  fitsScope,
  offerKind,
  tripKind,
} from "@/features/flights/trip-kind";

import { makeOffer, makeSegment, makeSlice } from "./fixtures";

describe("tripKind", () => {
  it("calls a trip inside one country local", () => {
    expect(tripKind("LOS", "ABV")).toMatchObject({
      kind: "local",
      from: { code: "NG" },
      to: { code: "NG" },
    });
  });

  it("calls a trip across a border international", () => {
    expect(tripKind("LOS", "LHR")).toMatchObject({
      kind: "international",
      from: { code: "NG" },
      to: { code: "GB" },
    });
  });

  it("uses the offers' place for an airport it doesn't know", () => {
    const place = {
      iataCode: "LCY",
      name: "London City",
      city: "London",
      country: "GB",
    };
    expect(airportCountry("LCY", place)?.code).toBe("GB");
    expect(tripKind("LOS", "LCY", null, place)?.kind).toBe("international");
  });

  it("says nothing while a country is unknown", () => {
    expect(tripKind("LOS", "ZZZ")).toBeNull();
  });
});

describe("offerKind", () => {
  const LHR = { iataCode: "LHR", name: "Heathrow", city: "London" };
  const ACC = { iataCode: "ACC", name: "Kotoka", city: "Accra" };
  const MYSTERY = { iataCode: "ZZZ", name: "Nowhere", city: null };

  it("calls a flight inside Nigeria local", () => {
    const offer = makeOffer();
    expect(offerKind(offer)).toBe("local");
    expect(fitsScope(offer, "local")).toBe(true);
    expect(fitsScope(offer, "international")).toBe(false);
    expect(fitsScope(offer, "all")).toBe(true);
  });

  it("calls a flight across a border international", () => {
    const offer = makeOffer({
      slices: [makeSlice([makeSegment({ destination: LHR })])],
    });
    expect(offerKind(offer)).toBe("international");
  });

  it("calls a connection abroad international, even between two Nigerian airports", () => {
    const offer = makeOffer({
      slices: [
        makeSlice([makeSegment({ destination: ACC }), makeSegment({ origin: ACC })]),
      ],
    });
    expect(offerKind(offer)).toBe("international");
  });

  it("says nothing when no airport's country is known", () => {
    const offer = makeOffer({
      slices: [makeSlice([makeSegment({ origin: MYSTERY, destination: MYSTERY })])],
    });
    expect(offerKind(offer)).toBeNull();
    expect(fitsScope(offer, "local")).toBe(false);
    expect(fitsScope(offer, "all")).toBe(true);
  });
});
