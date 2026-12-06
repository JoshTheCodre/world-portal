/**
 * The flight shapes the World Portal API returns (worldPortal
 * `src/flights/flight-views.ts` and `flights.service.ts`, ADR 0018). Keep the
 * two in step.
 */

export type Place = {
  iataCode: string;
  name: string;
  city: string | null;
  country?: string | null;
};

export type Segment = {
  flightNumber: string;
  carrier: string;
  carrierCode: string | null;
  origin: Place;
  destination: Place;
  /** Airport-local time, no offset. */
  departAt: string;
  arriveAt: string;
  durationMinutes: number | null;
  cabin: string | null;
  aircraft: string | null;
};

export type Slice = {
  origin: Place;
  destination: Place;
  departAt: string;
  arriveAt: string;
  durationMinutes: number | null;
  stops: number;
  segments: Segment[];
};

/**
 * What a flight costs at the current pricing (ADR 0018 §4.4). Charged in
 * US dollars from the WorldStreet Dollar Account; naira is only an estimate.
 */
export type PriceView = {
  /** The currency charged. */
  currency: "USD";
  /** The party fare, in USD. */
  fare: string;
  serviceFee: string;
  serviceFeePercent: string;
  /** What is charged, in USD. */
  total: string;
  /** Whole naira, shown as "about ₦…"; null until staff set a rate. */
  nairaEstimate: string | null;
};

export type FlightOffer = {
  id: string;
  airline: { name: string; iataCode: string | null };
  /** Per seat, for the whole trip (both ways on a return). */
  pricePerSeat: string;
  seats: number;
  totalAmount: string;
  totalCurrency: string;
  /** Null until staff set pricing. Locked only on a quote. */
  price: PriceView | null;
  slices: Slice[];
  bag: { price: string; estimate: boolean } | null;
  conditions: {
    refundable: string | null;
    changeable: string | null;
    estimate: boolean;
  };
  seatsLeft: number | null;
};

export type Travellers = { adults: number; children: number; infants: number };

export type FlightSearch = {
  id: string;
  status: "searching" | "complete" | "failed";
  progress: string | null;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string | null;
  travellers: Travellers;
  /** False until staff set pricing: offers then carry no price. */
  priced: boolean;
  /** Older than 20 minutes: search again for current prices. */
  stale: boolean;
  offers: FlightOffer[];
};

export type FlightQuote = {
  quoteId: string;
  expiresAt: string;
  searchId: string;
  departureDate: string;
  returnDate: string | null;
  travellers: Travellers;
  offer: FlightOffer;
};

export type FlightBookingStatus =
  "PENDING_PAYMENT" | "PAID" | "TICKETING" | "CONFIRMED" | "FAILED" | "CANCELLED";

export type TravellerType = "adult" | "child" | "infant";

/**
 * none: never charged. paid: charged. refunding: the booking failed and the
 * refund isn't confirmed yet. refunded: the money is back in the wallet.
 */
export type FlightPayment = "none" | "paid" | "refunding" | "refunded";

export type FlightBooking = {
  reference: string;
  status: FlightBookingStatus;
  bookingReference: string | null;
  origin: string;
  destination: string;
  departAt: string;
  returnAt: string | null;
  airline: string;
  passengerCount: number;
  passengerNames: { given: string; family: string; type: TravellerType | null }[];
  contactEmail: string;
  price: {
    currency: string;
    fare: string;
    serviceFee: string;
    serviceFeePercent: string;
    total: string;
    nairaEstimate: string | null;
  };
  /** Where the customer's money is. */
  payment: FlightPayment;
  offer: { amount: string; currency: string };
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BookingResult = { booking: FlightBooking; pending: boolean };

/** What staff see: the booking plus LetsFG's side, the wallet and the flag. */
export type AdminFlightBooking = FlightBooking & {
  clerkUserId: string;
  providerBookingId: string | null;
  providerState: string | null;
  chargedAmount: string | null;
  walletChargeId: string | null;
  refundedAt: string | null;
  needsAttention: boolean;
};

export type FlightPricing = {
  id: string;
  serviceFeePercent: string;
  /** Naira per US dollar, for the "about ₦" line only. */
  usdRate: string | null;
  setByEmail: string;
  note: string | null;
  createdAt: string;
};

export type FlightPricingOverview = {
  current: FlightPricing | null;
  history: FlightPricing[];
};

/** Our LetsFG account at a glance. */
export type FlightProvider = {
  mode: "sandbox" | "live";
  wallet: "worldstreet" | "test" | "unavailable";
  reachable: boolean;
  paymentSetup: string | null;
  paymentReady: boolean;
  balanceUsd: string | null;
  searchesRemaining: number | null;
};
