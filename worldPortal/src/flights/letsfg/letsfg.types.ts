/**
 * The parts of the LetsFG Developer API we use (ADR 0018 §4), as observed
 * against the API on 2026-12-04/05. Fields we never read are left out; every
 * field LetsFG may omit is optional, because the API does omit them.
 */

export interface LetsFgSegment {
  airline?: string;
  airline_name?: string;
  flight_no?: string;
  origin?: string;
  destination?: string;
  origin_city?: string;
  destination_city?: string;
  /** Airport-local time with no offset, e.g. "2027-02-10T08:10:00". */
  departure?: string;
  arrival?: string;
  duration_seconds?: number;
  cabin_class?: string;
  aircraft?: string;
}

export interface LetsFgLeg {
  segments?: LetsFgSegment[];
  total_duration_seconds?: number;
  stopovers?: number;
}

export interface LetsFgOffer {
  id: string;
  /** Per seat, for the whole itinerary (both directions of a return). */
  price: number;
  currency: string;
  outbound?: LetsFgLeg | null;
  inbound?: LetsFgLeg | null;
  airlines?: string[];
  owner_airline?: string;
  bags_price?: Record<string, number> | null;
  bags_price_source?: string;
  availability_seats?: number | null;
  conditions?: { refundable?: string; changeable?: string } | null;
  conditions_source?: string;
  source_tier?: string;
}

/** Sandbox search, or a finished poll of a live search. */
export interface LetsFgResults {
  search_id?: string;
  status?: 'pending' | 'complete' | 'error';
  offers?: LetsFgOffer[];
  total_results?: number;
  passenger_ids?: string[];
  currency?: string;
  progress?: string | { checked?: number; total?: number; found?: number };
  error?: string;
}

export interface LetsFgSearchStarted {
  search_id: string;
  status: 'pending';
  poll_interval_seconds?: number;
}

export interface LetsFgSearchInput {
  origin: string;
  destination: string;
  date_from: string;
  return_from?: string;
  adults: number;
  children: number;
  infants: number;
  cabin_class?: 'M' | 'W' | 'C' | 'F';
  max_stopovers?: number;
  currency: 'USD';
  limit: number;
}

/** The book_flight passenger shape, field for field. */
export interface LetsFgPassenger {
  given_name: string;
  family_name: string;
  born_on: string;
  gender: 'm' | 'f';
  email?: string;
  phone_number?: string;
  /** ISO 3166 alpha-2 of phone_number, e.g. NG. */
  phone_country?: string;
  nationality: string;
  address_line1: string;
  address_city: string;
  address_postal: string;
  address_country: string;
  passport_number: string;
  passport_country: string;
  passport_expiry: string;
  passport_issue: string;
  passenger_type: 'adult' | 'child' | 'infant';
}

export interface LetsFgBookInput {
  search_id: string;
  offer_id: string;
  passengers: LetsFgPassenger[];
  contact_email: string;
  idempotency_key: string;
  want_seat: false;
}

export interface LetsFgBookAccepted {
  ok?: boolean;
  booking_id: string;
  state?: string;
  held?: { amount?: number; currency?: string } | null;
  charged?: number;
  offer?: {
    price?: number;
    price_total?: number;
    currency?: string;
    seats?: number;
  } | null;
}

export type LetsFgBookingState =
  | 'awaiting_payment'
  | 'authorised'
  | 'card_issued'
  | 'booking_in_progress'
  | 'awaiting_settlement'
  | 'completed'
  | 'failed'
  | 'needs_attention';

export interface LetsFgQuestion {
  /** 'seat', 'extra' or 'price_change' today; kept open for new kinds. */
  kind?: string;
  round?: number;
}

export interface LetsFgBooking {
  booking_id?: string;
  /** A LetsFgBookingState, kept open for states LetsFG adds later. */
  state?: string;
  terminal?: boolean;
  pnr?: string;
  currency?: string;
  held_amount?: number | null;
  charged_amount?: number | null;
  failure_reason?: string;
  decline_reason?: string;
  question?: LetsFgQuestion | null;
  updated_at_ms?: number;
}

export interface LetsFgLocation {
  iata?: string;
  name?: string;
  city?: string;
  country?: string;
  type?: string;
}

/** GET /agents/me, the fields the admin provider card shows. */
export interface LetsFgAccount {
  access_granted?: boolean;
  payment?: {
    connected?: boolean;
    setup?: { mode?: string; chosen?: string; balance_cents?: number };
  };
  developer_api?: {
    api_access_enabled?: boolean;
    balance_cents?: number;
    billing_currency?: string;
    flight_search?: { searches_remaining?: number };
  };
}

/** Error bodies come flat ({ error }) or FastAPI-style ({ detail: { error } }). */
export interface LetsFgErrorBody {
  error?: string;
  message?: string;
  missing_fields?: string[];
  detail?:
    | string
    | {
        error?: string;
        message?: string;
        missing_fields?: string[];
      };
}
