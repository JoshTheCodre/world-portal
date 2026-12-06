import type { FlightBooking, FlightPricing } from '@prisma/client';

import { airportByCode } from './airports';
import type {
  LetsFgLeg,
  LetsFgOffer,
  LetsFgSegment,
} from './letsfg/letsfg.types';
import type { FlightPrice } from './pricing';

/**
 * The shapes the browser sees. Built field by field from LetsFG's answers so
 * nothing internal (booking links, sources, supplier data) leaks.
 */

export interface PlaceView {
  iataCode: string;
  name: string;
  city: string | null;
  country?: string | null;
}

export interface SegmentView {
  flightNumber: string;
  carrier: string;
  carrierCode: string | null;
  origin: PlaceView;
  destination: PlaceView;
  /** Airport-local time, no offset. */
  departAt: string;
  arriveAt: string;
  durationMinutes: number | null;
  cabin: string | null;
  aircraft: string | null;
}

export interface SliceView {
  origin: PlaceView;
  destination: PlaceView;
  departAt: string;
  arriveAt: string;
  durationMinutes: number | null;
  stops: number;
  segments: SegmentView[];
}

/** A price in the charged currency, with "about ₦…" when a rate is set. */
export interface PriceView {
  currency: 'USD';
  fare: string;
  serviceFee: string;
  serviceFeePercent: string;
  /** What is charged. */
  total: string;
  /** Whole naira, display only; null when no rate is set. */
  nairaEstimate: string | null;
}

export interface OfferView {
  id: string;
  airline: { name: string; iataCode: string | null };
  /** Per seat, for the whole trip (both ways on a return). */
  pricePerSeat: string;
  seats: number;
  /** pricePerSeat × seats: what LetsFG holds for the party. */
  totalAmount: string;
  totalCurrency: string;
  /** Present once staff have set pricing; locked only on a quote. */
  price: PriceView | null;
  slices: SliceView[];
  /** Price of one checked bag, when LetsFG knows it. */
  bag: { price: string; estimate: boolean } | null;
  conditions: {
    refundable: string | null;
    changeable: string | null;
    estimate: boolean;
  };
  seatsLeft: number | null;
}

/** An offer as stored on a search: no price, which is worked out when read. */
export type StoredOffer = Omit<OfferView, 'price'>;

/**
 * LetsFG gives times as the airport's local wall-clock time with no offset.
 * Stored as that same wall-clock time in UTC, so the site shows "09:00"
 * whatever timezone the server or the viewer is in.
 */
export function wallClock(local: string | undefined): Date | null {
  if (!local) return null;
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/.test(local);
  const date = new Date(hasOffset ? local : `${local}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function place(code: string | undefined): PlaceView {
  const known = airportByCode(code);
  return {
    iataCode: (code ?? '').toUpperCase(),
    name: known?.name ?? (code ?? '').toUpperCase(),
    city: known?.city ?? null,
    country: known?.country ?? null,
  };
}

const minutes = (seconds: number | undefined) =>
  typeof seconds === 'number' && seconds >= 0 ? Math.round(seconds / 60) : null;

function segment(s: LetsFgSegment): SegmentView {
  const code = s.airline ?? null;
  const number = s.flight_no ?? '';
  return {
    flightNumber:
      code && !number.startsWith(code) ? `${code}${number}` : number,
    carrier: s.airline_name ?? code ?? '',
    carrierCode: code,
    origin: place(s.origin),
    destination: place(s.destination),
    departAt: s.departure ?? '',
    arriveAt: s.arrival ?? '',
    durationMinutes: minutes(s.duration_seconds),
    cabin: s.cabin_class ?? null,
    aircraft: s.aircraft ?? null,
  };
}

function slice(leg: LetsFgLeg | null | undefined): SliceView | null {
  const segments = (leg?.segments ?? []).map(segment);
  if (!segments.length) return null;
  const first = segments[0];
  const last = segments[segments.length - 1];
  return {
    origin: first.origin,
    destination: last.destination,
    departAt: first.departAt,
    arriveAt: last.arriveAt,
    durationMinutes:
      minutes(leg?.total_duration_seconds) ??
      segments.reduce<number | null>(
        (sum, s) =>
          sum === null || s.durationMinutes === null
            ? null
            : sum + s.durationMinutes,
        0,
      ),
    stops: leg?.stopovers ?? Math.max(0, segments.length - 1),
    segments,
  };
}

/** One LetsFG offer → what we store and show. Null when it can't be shown. */
export function toStoredOffer(
  offer: LetsFgOffer,
  seats: number,
): StoredOffer | null {
  const outbound = slice(offer.outbound);
  if (!outbound || !(offer.price > 0)) return null;
  const inbound = slice(offer.inbound);
  const ownerCode = offer.owner_airline ?? offer.airlines?.[0] ?? null;
  const ownerName =
    outbound.segments.find((s) => s.carrierCode === ownerCode)?.carrier ??
    outbound.segments[0].carrier;
  const bagPrice = offer.bags_price?.['1_bag'];
  const price = offer.price.toFixed(2);
  return {
    id: offer.id,
    airline: { name: ownerName || ownerCode || 'Airline', iataCode: ownerCode },
    pricePerSeat: price,
    seats,
    totalAmount: (Math.round(offer.price * seats * 100) / 100).toFixed(2),
    totalCurrency: offer.currency,
    slices: inbound ? [outbound, inbound] : [outbound],
    bag:
      typeof bagPrice === 'number'
        ? {
            price: bagPrice.toFixed(2),
            estimate: offer.bags_price_source === 'estimate',
          }
        : null,
    conditions: {
      refundable: offer.conditions?.refundable ?? null,
      changeable: offer.conditions?.changeable ?? null,
      estimate: offer.conditions_source === 'estimate',
    },
    seatsLeft: offer.availability_seats ?? null,
  };
}

export function toPriceView(price: FlightPrice): PriceView {
  return {
    currency: price.currency,
    fare: price.fare.toFixed(2),
    serviceFee: price.serviceFee.toFixed(2),
    serviceFeePercent: price.serviceFeePercent.toString(),
    total: price.total.toFixed(2),
    nairaEstimate: price.nairaEstimate ? price.nairaEstimate.toFixed(0) : null,
  };
}

export function withPrice(
  offer: StoredOffer,
  price: FlightPrice | null,
): OfferView {
  return { ...offer, price: price ? toPriceView(price) : null };
}

/**
 * Where the customer's money is: never taken, taken, on its way back
 * (the wallet hasn't confirmed the refund yet), or back.
 */
export type PaymentState = 'none' | 'paid' | 'refunding' | 'refunded';

export function paymentState(b: FlightBooking): PaymentState {
  if (!b.walletChargeId) return 'none';
  if (b.refundedAt) return 'refunded';
  return b.status === 'FAILED' ? 'refunding' : 'paid';
}

export interface BookingView {
  reference: string;
  status: FlightBooking['status'];
  bookingReference: string | null;
  origin: string;
  destination: string;
  departAt: string;
  returnAt: string | null;
  airline: string;
  passengerCount: number;
  passengerNames: unknown;
  contactEmail: string;
  price: {
    currency: string;
    fare: string;
    serviceFee: string;
    serviceFeePercent: string;
    total: string;
    nairaEstimate: string | null;
  };
  payment: PaymentState;
  offer: { amount: string; currency: string };
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toBookingView(b: FlightBooking): BookingView {
  return {
    reference: b.reference,
    status: b.status,
    bookingReference: b.bookingReference,
    origin: b.origin,
    destination: b.destination,
    departAt: b.departAt.toISOString(),
    returnAt: b.returnAt ? b.returnAt.toISOString() : null,
    airline: b.airline,
    passengerCount: b.passengerCount,
    passengerNames: b.passengerNames,
    contactEmail: b.contactEmail,
    price: {
      currency: b.chargeCurrency,
      fare: b.totalAmount.sub(b.serviceFee).toFixed(2),
      serviceFee: b.serviceFee.toFixed(2),
      serviceFeePercent: b.serviceFeePercent.toString(),
      total: b.totalAmount.toFixed(2),
      nairaEstimate: b.nairaEstimate ? b.nairaEstimate.toFixed(0) : null,
    },
    payment: paymentState(b),
    offer: {
      amount: b.offerAmount.toFixed(2),
      currency: b.offerCurrency,
    },
    failureReason: b.failureReason,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

/** Staff also see LetsFG's side, the wallet references and the flag. */
export function toAdminBookingView(b: FlightBooking) {
  return {
    ...toBookingView(b),
    clerkUserId: b.clerkUserId,
    providerBookingId: b.providerBookingId,
    providerState: b.providerState,
    chargedAmount: b.chargedAmount ? b.chargedAmount.toFixed(2) : null,
    walletChargeId: b.walletChargeId,
    refundedAt: b.refundedAt ? b.refundedAt.toISOString() : null,
    needsAttention: b.needsAttention,
  };
}

export interface PricingView {
  id: string;
  serviceFeePercent: string;
  /** Naira per dollar for the "about ₦" line; null when not set. */
  usdRate: string | null;
  setByEmail: string;
  note: string | null;
  createdAt: string;
}

export function toPricingView(p: FlightPricing): PricingView {
  return {
    id: p.id,
    serviceFeePercent: p.serviceFeePercent.toString(),
    usdRate: p.usdRate ? p.usdRate.toString() : null,
    setByEmail: p.setByEmail,
    note: p.note,
    createdAt: p.createdAt.toISOString(),
  };
}
