import { z } from "zod";

/**
 * Flight forms (ADR 0018). One schema per form, shared by the page and the
 * route handler; the World Portal API checks the same rules again.
 */

const iata = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Choose an airport or city from the list");
const isoDay = z.iso.date("Choose a date");
const country = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Choose a country");

export const flightSearchSchema = z
  .object({
    origin: iata,
    destination: iata,
    departureDate: isoDay,
    returnDate: isoDay.optional(),
    adults: z.coerce.number().int().min(1).max(9),
    childAges: z.array(z.coerce.number().int().min(2).max(11)).max(8).optional(),
    infants: z.coerce.number().int().min(0).max(9).optional(),
    cabinClass: z.enum(["economy", "premium_economy", "business", "first"]).optional(),
    maxConnections: z.coerce.number().int().min(0).max(2).optional(),
  })
  .refine((v) => v.origin !== v.destination, {
    path: ["destination"],
    message: "Choose a different destination",
  })
  .refine((v) => !v.returnDate || v.returnDate >= v.departureDate, {
    path: ["returnDate"],
    message: "The return date is before the departure date",
  })
  .refine((v) => (v.infants ?? 0) <= v.adults, {
    path: ["infants"],
    message: "Each infant needs an adult",
  });

export type FlightSearchInput = z.infer<typeof flightSearchSchema>;

/** Which search an offer came from, sent when the offer is opened. */
export const quoteOfferSchema = z.object({ searchId: z.uuid() });

const today = () => new Date().toISOString().slice(0, 10);

/**
 * People type phone numbers the way they read them: "+234 801 234 5678",
 * "0801-234-5678", "(+44) 20 7946 0958", "00234…". Strip the spacing and
 * turn a leading "00" into "+", so the airline still gets plain E.164.
 */
export function normalisePhone(value: string): string {
  const bare = value.trim().replace(/[\s\-.()]/g, "");
  return bare.startsWith("00") ? `+${bare.slice(2)}` : bare;
}

/**
 * The passport rules. With `lastDay` (the last travel day, YYYY-MM-DD) the
 * passport must still be valid after it, the same check the API makes before
 * it charges the wallet; the message then names the real reason.
 */
const passportSchemaFor = (lastDay?: string) =>
  z.object({
    number: z.string().trim().min(4, "Enter the passport number").max(20),
    issuingCountry: country,
    issuedOn: isoDay.refine((d) => d <= today(), "The issue date is in the future"),
    expiresOn: isoDay
      .refine((d) => d > today(), "This passport has expired")
      .refine(
        (d) => !lastDay || d > lastDay,
        "This passport expires before your trip ends",
      ),
  });

const passengerSchemaFor = (lastDay?: string) =>
  z.object({
    gender: z.enum(["m", "f"]),
    givenName: z.string().trim().min(1, "Enter the first name").max(60),
    familyName: z.string().trim().min(1, "Enter the last name").max(60),
    bornOn: isoDay.refine((d) => d <= today(), "Check the date of birth"),
    nationality: country,
    passport: passportSchemaFor(lastDay),
  });

export const flightPassengerSchema = passengerSchemaFor();

/**
 * The booking form. The checkout page passes the trip's last day so a
 * passport that runs out mid-trip is caught before Pay; the route handler
 * uses `flightBookingSchema`, and the API checks the trip again either way.
 */
export const flightBookingSchemaFor = (lastDay?: string) =>
  z.object({
    quoteId: z.uuid(),
    contact: z.object({
      email: z.email("Enter a valid email").max(254),
      phone: z
        .string()
        .transform(normalisePhone)
        .pipe(
          z
            .string()
            .regex(
              /^\+[1-9]\d{6,14}$/,
              "Enter a full phone number, e.g. +234 801 234 5678",
            ),
        ),
    }),
    address: z.object({
      line1: z.string().trim().min(3, "Enter the street address").max(120),
      city: z.string().trim().min(2, "Enter the city").max(60),
      postalCode: z.string().trim().min(2, "Enter the postal code").max(12),
      country,
    }),
    passengers: z.array(passengerSchemaFor(lastDay)).min(1).max(18),
  });

export const flightBookingSchema = flightBookingSchemaFor();

export type FlightBookingInput = z.infer<typeof flightBookingSchema>;
export type FlightPassengerInput = z.infer<typeof flightPassengerSchema>;

/**
 * New pricing (managers only), same limits as the API: our fee, and an
 * optional naira rate used only for the "about ₦" line (ADR 0018 §4.4).
 */
export const flightPricingSchema = z.object({
  usdRate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce
      .number({ error: "Enter the rate as a number" })
      .gt(100, "The rate must be more than ₦100")
      .lt(100_000, "The rate must be less than ₦100,000")
      .refine((n) => Number(n.toFixed(6)) === n, "Use at most 6 decimal places")
      .optional(),
  ),
  // A blank fee is refused rather than read as 0%.
  serviceFeePercent: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.coerce
      .number({ error: "Enter the fee" })
      .min(0, "The fee can't be negative")
      .max(50, "The fee can't be more than 50%")
      .refine((n) => Number(n.toFixed(2)) === n, "Use at most 2 decimal places"),
  ),
  note: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined)),
});

export type FlightPricingInput = z.infer<typeof flightPricingSchema>;
