import { describe, expect, it } from "vitest";

import { airportCountry, tripKind } from "@/features/flights/trip-kind";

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
