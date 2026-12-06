import { describe, expect, it } from "vitest";

import {
  clock,
  dayOffset,
  duration,
  localDate,
  localTime,
  nairaEstimate,
  percent,
  secondsUntil,
  usd,
} from "@/features/flights/format";
import {
  flightBookingSchema,
  flightBookingSchemaFor,
  flightPricingSchema,
  flightSearchSchema,
} from "@/validations/flights";

describe("flight times are shown as the airport's own clock", () => {
  it("reads the time and date straight from the text", () => {
    expect(localTime("2026-12-20T09:05:00")).toBe("09:05");
    expect(localTime("2026-12-20T23:55:00.000Z")).toBe("23:55");
    expect(localDate("2026-12-20T23:55:00")).toBe("Sun 20 Dec");
  });

  it("marks an arrival the next day", () => {
    expect(dayOffset("2026-12-20T22:00:00", "2026-12-21T06:00:00")).toBe(1);
    expect(dayOffset("2026-12-20T08:00:00", "2026-12-20T14:00:00")).toBe(0);
  });

  it("writes durations and countdowns people can read", () => {
    expect(duration(390)).toBe("6h 30m");
    expect(duration(120)).toBe("2h");
    expect(duration(45)).toBe("45m");
    expect(clock(754)).toBe("12:34");
    expect(
      secondsUntil("2026-01-01T00:00:10Z", Date.parse("2026-01-01T00:00:00Z")),
    ).toBe(10);
    expect(secondsUntil("2020-01-01T00:00:00Z")).toBe(0);
  });
});

describe("flight search form", () => {
  const base = {
    origin: "los",
    destination: "LHR",
    departureDate: "2099-02-10",
    adults: 1,
  };

  it("upper-cases codes and accepts a one-way trip", () => {
    const parsed = flightSearchSchema.parse(base);
    expect(parsed.origin).toBe("LOS");
  });

  it("refuses the same origin and destination", () => {
    expect(flightSearchSchema.safeParse({ ...base, destination: "LOS" }).success).toBe(
      false,
    );
  });

  it("refuses a return before departure, and more infants than adults", () => {
    expect(
      flightSearchSchema.safeParse({ ...base, returnDate: "2099-02-01" }).success,
    ).toBe(false);
    expect(flightSearchSchema.safeParse({ ...base, infants: 2 }).success).toBe(false);
  });
});

describe("flight booking form", () => {
  const passenger = {
    gender: "f",
    givenName: "Ada",
    familyName: "Okafor",
    bornOn: "1990-04-12",
    nationality: "ng",
    passport: {
      number: "A01234567",
      issuingCountry: "NG",
      issuedOn: "2022-01-10",
      expiresOn: "2099-01-09",
    },
  };
  const base = {
    quoteId: "7f9c5c34-31a8-4a2e-9a9b-2f1c2c1e6b11",
    contact: { email: "ada@example.test", phone: "+2348012345678" },
    address: {
      line1: "12 Marina Road",
      city: "Lagos",
      postalCode: "101001",
      country: "NG",
    },
    passengers: [passenger],
  };

  it("accepts a complete booking and upper-cases country codes", () => {
    const parsed = flightBookingSchema.parse(base);
    expect(parsed.passengers[0].nationality).toBe("NG");
  });

  it("wants an international phone number", () => {
    expect(
      flightBookingSchema.safeParse({
        ...base,
        contact: { ...base.contact, phone: "08012345678" },
      }).success,
    ).toBe(false);
  });

  it("takes a phone number with spaces, dashes and brackets, and sends it bare", () => {
    const phone = (typed: string) =>
      flightBookingSchema.parse({ ...base, contact: { ...base.contact, phone: typed } })
        .contact.phone;
    expect(phone("+234 801 234 5678")).toBe("+2348012345678");
    expect(phone("+234-801-234-5678")).toBe("+2348012345678");
    expect(phone("(+44) 20 7946.0958")).toBe("+442079460958");
    expect(phone("00234 801 234 5678")).toBe("+2348012345678");
  });

  it("refuses a passport that runs out before the trip ends", () => {
    const expiring = (expiresOn: string) =>
      flightBookingSchemaFor("2099-12-28").safeParse({
        ...base,
        passengers: [{ ...passenger, passport: { ...passenger.passport, expiresOn } }],
      });
    const early = expiring("2099-12-27");
    expect(early.success).toBe(false);
    expect(early.error?.issues[0].message).toBe(
      "This passport expires before your trip ends",
    );
    // Expiring on the last day isn't enough either, as the API says.
    expect(expiring("2099-12-28").success).toBe(false);
    expect(expiring("2099-12-29").success).toBe(true);
    // Without a trip (the route handler), only "valid today" applies.
    expect(
      flightBookingSchema.safeParse({
        ...base,
        passengers: [
          {
            ...passenger,
            passport: { ...passenger.passport, expiresOn: "2099-12-27" },
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("needs the whole passport, valid today", () => {
    const withPassport = (passport: Record<string, string>) => ({
      ...base,
      passengers: [{ ...passenger, passport: { ...passenger.passport, ...passport } }],
    });
    expect(
      flightBookingSchema.safeParse(withPassport({ issuingCountry: "NGA" })).success,
    ).toBe(false);
    expect(
      flightBookingSchema.safeParse(withPassport({ expiresOn: "2020-01-01" })).success,
    ).toBe(false);
    expect(
      flightBookingSchema.safeParse(withPassport({ issuedOn: "2099-01-01" })).success,
    ).toBe(false);
    const { passport: _dropped, ...noPassport } = passenger;
    expect(
      flightBookingSchema.safeParse({ ...base, passengers: [noPassport] }).success,
    ).toBe(false);
  });

  it("needs the home address the airline asks for", () => {
    expect(
      flightBookingSchema.safeParse({ ...base, address: { ...base.address, city: "" } })
        .success,
    ).toBe(false);
  });

  it("sends nothing the API doesn't declare", () => {
    const parsed = flightBookingSchema.parse({
      ...base,
      passengers: [{ ...passenger, title: "ms" }],
      extra: true,
    });
    expect(parsed).not.toHaveProperty("extra");
    expect(parsed.passengers[0]).not.toHaveProperty("title");
  });
});

describe("flight pricing form", () => {
  it("takes a rate and fee within the API's limits", () => {
    expect(
      flightPricingSchema.parse({
        usdRate: "1620.25",
        serviceFeePercent: "7.5",
        note: "",
      }),
    ).toEqual({ usdRate: 1620.25, serviceFeePercent: 7.5 });
  });

  it("refuses a rate or fee outside them", () => {
    const bad = (input: Record<string, unknown>) =>
      flightPricingSchema.safeParse({ usdRate: 1600, serviceFeePercent: 5, ...input })
        .success;
    expect(bad({ usdRate: 100 })).toBe(false);
    expect(bad({ usdRate: 100_000 })).toBe(false);
    expect(bad({ serviceFeePercent: 51 })).toBe(false);
    expect(bad({ serviceFeePercent: 5.125 })).toBe(false);
    expect(bad({})).toBe(true);
  });

  it("needs the fee but not the naira rate, which is only for display", () => {
    expect(flightPricingSchema.parse({ serviceFeePercent: "5", usdRate: "" })).toEqual({
      serviceFeePercent: 5,
    });
    expect(flightPricingSchema.parse({ serviceFeePercent: 0 })).toEqual({
      serviceFeePercent: 0,
    });
    expect(flightPricingSchema.safeParse({ usdRate: 1600 }).success).toBe(false);
    expect(flightPricingSchema.safeParse({ serviceFeePercent: "" }).success).toBe(
      false,
    );
  });
});

describe("prices", () => {
  it("are charged in dollars to the cent, with naira as a whole-number estimate", () => {
    expect(usd("35.7")).toBe("$35.70");
    expect(usd("34.00")).toBe("$34.00");
    expect(usd(1234.5)).toBe("$1,234.50");
    expect(nairaEstimate("57120")).toBe("₦57,120");
    expect(nairaEstimate("57119.6")).toBe("₦57,120");
  });
});

describe("percentages", () => {
  it("are written as people write them", () => {
    expect(percent("5.00")).toBe("5");
    expect(percent("7.50")).toBe("7.5");
  });
});
