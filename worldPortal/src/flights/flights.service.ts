import { randomInt } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  FlightBooking,
  FlightBookingStatus,
  FlightPricing,
  FlightSearch,
  Prisma,
} from '@prisma/client';

import { SendGridService } from '../mail/sendgrid.service';
import { PrismaService } from '../prisma/prisma.service';
import { serializable } from '../prisma/serializable';
import { searchAirports } from './airports';
import type { CreateFlightBookingDto } from './dto/create-booking.dto';
import type { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightPricingService } from './flight-pricing.service';
import {
  BookingView,
  OfferView,
  PlaceView,
  StoredOffer,
  toAdminBookingView,
  toBookingView,
  toStoredOffer,
  paymentState,
  wallClock,
  withPrice,
} from './flight-views';
import {
  LetsFgClient,
  LetsFgRefusedError,
  LetsFgUnavailableError,
} from './letsfg/letsfg.client';
import type {
  LetsFgBookAccepted,
  LetsFgBookInput,
  LetsFgPassenger,
  LetsFgResults,
} from './letsfg/letsfg.types';
import { phoneCountry } from './phone-country';
import { type FlightPrice, priceInUsd, toMinor } from './pricing';
import {
  WALLET_PAYMENTS,
  type WalletCurrency,
  type WalletPayments,
  WalletRefusedError,
} from './wallet/wallet-payments';

const SEARCHES_PER_WINDOW = 20;
const SEARCH_WINDOW_MS = 10 * 60_000;
const MAX_OFFERS = 50;
/** LetsFG asks for a poll every 5–10 seconds. */
const POLL_EVERY_MS = 5_000;
/** Results older than this are shown as stale and can't be quoted. */
const RESULTS_FRESH_MS = 20 * 60_000;
/** A live search that never finished is given up after this. */
const SEARCH_GIVE_UP_MS = 6 * 60_000;
const QUOTE_TTL_MS = 15 * 60_000;
/** LetsFG keeps an offer bookable for 6 hours after its search. */
const SEARCH_BOOKABLE_MS = 6 * 3_600_000;
/** How long a live airport answer is reused, and how many are kept (ADR 0019 D4). */
const PLACES_KEEP_MS = 3_600_000;
const PLACES_KEEP_MAX = 500;
const BOOKING_CHECK_EVERY_MS = 20_000;
const CUSTOMER_REFRESH_EVERY_MS = 15_000;
const RETRY_BOOK_AFTER_MS = 2 * 60_000;
const ATTENTION_AFTER_MS = 30 * 60_000;
/** One cent of slack when comparing LetsFG's hold with our quote. */
const PRICE_TOLERANCE = new Prisma.Decimal('0.01');
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const CABIN_CODES = {
  economy: 'M',
  premium_economy: 'W',
  business: 'C',
  first: 'F',
} as const;

/** Plain words for every way a booking can end without a ticket. */
const MESSAGES = {
  fareGone: 'This fare is no longer available. Please search again.',
  priceUp:
    'The price went up while we were booking, so we stopped. Please search again.',
  cantBookNow: "We couldn't book this right now. Please try again later.",
  airlineSaidNo: "The airline couldn't issue this ticket.",
  noAnswer: "The airline didn't confirm in time.",
  nothingTaken: 'Nothing was taken from your wallet.',
  notEnough:
    "Your WorldStreet Dollar Account doesn't have enough for this flight. Add money in WorldStreet, then try again.",
  walletSaidNo:
    "We couldn't take the payment from your WorldStreet wallet. Nothing was taken. Please try again later.",
  paymentUnconfirmed:
    "We couldn't confirm your payment in time, so we didn't book this flight.",
} as const;

/** LetsFG codes that mean our own LetsFG account can't pay (ADR 0018 §4.9). */
const ACCOUNT_CODES = new Set([
  'balance_short',
  'payment_method_required',
  'approval_needed',
  'payment_setup_needed',
  'payment_declined',
  'search_allowance_exhausted',
]);

export interface BookingResult {
  booking: BookingView;
  /** True while the ticket is still being bought. */
  pending: boolean;
}

export interface SearchView {
  id: string;
  status: 'searching' | 'complete' | 'failed';
  progress: string | null;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string | null;
  travellers: { adults: number; children: number; infants: number };
  /** False until staff set pricing: offers then carry no price. */
  priced: boolean;
  /** Older than 20 minutes: prices may have moved, search again. */
  stale: boolean;
  offers: OfferView[];
}

export interface QuoteView {
  quoteId: string;
  expiresAt: string;
  searchId: string;
  departureDate: string;
  returnDate: string | null;
  travellers: { adults: number; children: number; infants: number };
  offer: OfferView;
}

type TravellerType = 'adult' | 'child' | 'infant';

/** Whole years between two YYYY-MM-DD dates. */
function ageOn(bornOn: string, day: string): number {
  const [by, bm, bd] = bornOn.split('-').map(Number);
  const [y, m, d] = day.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

const travelDay = (iso: string | undefined) => (iso ?? '').slice(0, 10);

/** The API's own airport list: sandbox answers, and the live fallback. */
const builtInPlaces = (q: string): PlaceView[] =>
  searchAirports(q).map((a) => ({
    iataCode: a.iataCode,
    name: a.name,
    city: a.city,
    country: a.country,
  }));

/**
 * Flights (ADR 0018): an asynchronous search, a locked dollar quote, and a
 * booking that charges the customer's WorldStreet wallet, asks LetsFG to buy
 * the ticket, and refunds the charge in full if no ticket comes of it.
 * External calls never run inside a database transaction; each step records
 * its result before the next one starts.
 */
@Injectable()
export class FlightsService {
  private readonly logger = new Logger(FlightsService.name);
  private readonly searches = new Map<string, number[]>();
  /**
   * The exact LetsFG request for bookings whose outcome we don't know, so the
   * reconciler can repeat it under the same idempotency key. In memory only:
   * passport data is never written to the database (D5).
   */
  private readonly unanswered = new Map<string, LetsFgBookInput>();
  /**
   * Live airport answers by lower-cased query, oldest first. The lookup is
   * open to every visitor (ADR 0019), so a popular query reaches LetsFG once
   * an hour rather than once per visitor.
   */
  private readonly placesKept = new Map<
    string,
    { at: number; places: PlaceView[] }
  >();
  /** Pauses before repeating a charge whose outcome is unknown (§4.3). */
  chargeRetryDelaysMs: readonly number[] = [1_000, 3_000];

  constructor(
    private readonly prisma: PrismaService,
    private readonly letsfg: LetsFgClient,
    private readonly pricing: FlightPricingService,
    private readonly mail: SendGridService,
    @Inject(WALLET_PAYMENTS) private readonly wallet: WalletPayments,
  ) {}

  // ---------------------------------------------------------------- places

  async places(query: string): Promise<PlaceView[]> {
    const q = query.trim().slice(0, 40);
    if (q.length < 2) return [];
    if (this.letsfg.mode !== 'live') return builtInPlaces(q);

    const key = q.toLowerCase();
    const kept = this.placesKept.get(key);
    if (kept && Date.now() - kept.at < PLACES_KEEP_MS) return kept.places;

    let places: PlaceView[];
    try {
      const found = (await this.letsfg.locations(q))
        .filter((l) => /^[A-Z]{3}$/.test(l.iata ?? ''))
        .slice(0, 10)
        .map((l) => ({
          iataCode: l.iata as string,
          name: l.name ?? (l.iata as string),
          city: l.city ?? null,
          country: l.country ?? null,
        }));
      places = found.length ? found : builtInPlaces(q);
    } catch {
      // Not kept, so the next visitor tries LetsFG again.
      return builtInPlaces(q);
    }
    this.placesKept.delete(key);
    this.placesKept.set(key, { at: Date.now(), places });
    if (this.placesKept.size > PLACES_KEEP_MAX) {
      const [oldest] = this.placesKept.keys();
      this.placesKept.delete(oldest);
    }
    return places;
  }

  // ---------------------------------------------------------------- search

  async startSearch(
    clerkUserId: string,
    dto: SearchFlightsDto,
  ): Promise<SearchView> {
    const today = new Date().toISOString().slice(0, 10);
    if (dto.departureDate < today) {
      throw new BadRequestException('The departure date has passed.');
    }
    if (dto.returnDate && dto.returnDate < dto.departureDate) {
      throw new BadRequestException(
        'The return date is before the departure date.',
      );
    }
    if (dto.origin === dto.destination) {
      throw new BadRequestException('Choose a different destination.');
    }
    const children = dto.childAges?.length ?? 0;
    const infants = dto.infants ?? 0;
    if (infants > dto.adults) {
      throw new BadRequestException(
        'Each infant needs an adult on the booking.',
      );
    }
    this.enforceSearchLimit(clerkUserId);

    const started = await this.callLetsFg(() =>
      this.letsfg.startSearch({
        origin: dto.origin,
        destination: dto.destination,
        date_from: dto.departureDate,
        ...(dto.returnDate ? { return_from: dto.returnDate } : {}),
        adults: dto.adults,
        children,
        infants,
        ...(dto.cabinClass ? { cabin_class: CABIN_CODES[dto.cabinClass] } : {}),
        ...(dto.maxConnections !== undefined
          ? { max_stopovers: dto.maxConnections }
          : {}),
        currency: 'USD',
        limit: MAX_OFFERS,
      }),
    );
    if (!started.searchId) {
      throw new ServiceUnavailableException(
        "We couldn't reach the airlines just now. Please try again.",
      );
    }

    let search = await this.prisma.flightSearch.create({
      data: {
        clerkUserId,
        providerSearchId: started.searchId,
        origin: dto.origin,
        destination: dto.destination,
        departureDate: dto.departureDate,
        returnDate: dto.returnDate ?? null,
        adults: dto.adults,
        children,
        infants,
        cabinClass: dto.cabinClass ?? null,
        lastPolledAt: new Date(),
      },
    });
    if (started.results) {
      search = await this.storeResults(search, started.results);
    }
    return this.searchView(search, await this.pricing.current());
  }

  async getSearch(clerkUserId: string, searchId: string): Promise<SearchView> {
    let search = await this.findSearch(clerkUserId, searchId);
    const now = Date.now();
    if (
      search.status === 'SEARCHING' &&
      now - (search.lastPolledAt?.getTime() ?? 0) >= POLL_EVERY_MS
    ) {
      search = await this.pollSearch(search, now);
    }
    return this.searchView(search, await this.pricing.current());
  }

  private async pollSearch(
    search: FlightSearch,
    now: number,
  ): Promise<FlightSearch> {
    try {
      const results = await this.letsfg.results(search.providerSearchId);
      if (results.status === 'complete') {
        return this.storeResults(search, results);
      }
      if (results.status === 'error') {
        return this.prisma.flightSearch.update({
          where: { id: search.id },
          data: { status: 'FAILED', lastPolledAt: new Date(now) },
        });
      }
      return this.prisma.flightSearch.update({
        where: { id: search.id },
        data: {
          progress: this.progressText(results.progress),
          lastPolledAt: new Date(now),
        },
      });
    } catch (error) {
      // 404: LetsFG forgot the search. Too long without an answer: give up.
      const gone = error instanceof LetsFgRefusedError && error.status === 404;
      const tooLong = now - search.createdAt.getTime() > SEARCH_GIVE_UP_MS;
      return this.prisma.flightSearch.update({
        where: { id: search.id },
        data: {
          ...(gone || tooLong ? { status: 'FAILED' as const } : {}),
          lastPolledAt: new Date(now),
        },
      });
    }
  }

  private progressText(progress: LetsFgResults['progress']): string | null {
    if (!progress) return null;
    if (typeof progress === 'string') return progress.slice(0, 80);
    if (progress.checked !== undefined && progress.total) {
      return `${progress.checked}/${progress.total}`;
    }
    return null;
  }

  private storeResults(
    search: FlightSearch,
    results: LetsFgResults,
  ): Promise<FlightSearch> {
    const seats = search.adults + search.children;
    const offers = (results.offers ?? [])
      .map((offer) => toStoredOffer(offer, seats))
      .filter((offer): offer is StoredOffer => offer !== null)
      .sort((a, b) => Number(a.totalAmount) - Number(b.totalAmount))
      .slice(0, MAX_OFFERS);
    return this.prisma.flightSearch.update({
      where: { id: search.id },
      data: {
        status: 'COMPLETE',
        offers: offers as unknown as Prisma.InputJsonValue,
        progress: null,
        completedAt: new Date(),
        lastPolledAt: new Date(),
      },
    });
  }

  private searchView(
    search: FlightSearch,
    pricing: FlightPricing | null,
  ): SearchView {
    const offers = (search.offers ?? []) as unknown as StoredOffer[];
    return {
      id: search.id,
      status: search.status.toLowerCase() as SearchView['status'],
      progress: search.progress,
      origin: search.origin,
      destination: search.destination,
      departureDate: search.departureDate,
      returnDate: search.returnDate,
      travellers: {
        adults: search.adults,
        children: search.children,
        infants: search.infants,
      },
      priced: pricing !== null,
      stale: this.isStale(search),
      offers: offers.map((offer) =>
        withPrice(offer, this.priceFor(offer, pricing)),
      ),
    };
  }

  private isStale(search: FlightSearch, now = Date.now()): boolean {
    return (
      search.completedAt !== null &&
      now - search.completedAt.getTime() > RESULTS_FRESH_MS
    );
  }

  /** The price of an offer at the given pricing; only USD offers are priced. */
  private priceFor(
    offer: StoredOffer,
    pricing: FlightPricing | null,
  ): FlightPrice | null {
    if (!pricing || offer.totalCurrency !== 'USD') return null;
    return priceInUsd(
      offer.totalAmount,
      pricing.serviceFeePercent,
      pricing.usdRate,
    );
  }

  private async findSearch(
    clerkUserId: string,
    searchId: string,
  ): Promise<FlightSearch> {
    const search = await this.prisma.flightSearch.findUnique({
      where: { id: searchId },
    });
    // Someone else's search answers exactly like a missing one.
    if (!search || search.clerkUserId !== clerkUserId) {
      throw new NotFoundException(
        'That search has expired. Please search again.',
      );
    }
    return search;
  }

  // ----------------------------------------------------------------- quote

  /** Locks the price of one offer for 15 minutes (ADR 0018 §4.3). */
  async quote(
    clerkUserId: string,
    offerId: string,
    searchId: string,
  ): Promise<QuoteView> {
    const search = await this.findSearch(clerkUserId, searchId);
    const now = Date.now();
    if (
      search.status !== 'COMPLETE' ||
      this.isStale(search, now) ||
      now - search.createdAt.getTime() > SEARCH_BOOKABLE_MS
    ) {
      throw new ConflictException(
        'These prices are out of date. Please search again.',
      );
    }
    const offer = ((search.offers ?? []) as unknown as StoredOffer[]).find(
      (o) => o.id === offerId,
    );
    if (!offer) {
      throw new NotFoundException(MESSAGES.fareGone);
    }
    const pricing = await this.pricing.require();
    const price = this.priceFor(offer, pricing);
    if (!price) {
      throw new UnprocessableEntityException(
        "We can't price this flight. Please choose another.",
      );
    }
    const expiresAt = new Date(
      Math.min(
        now + QUOTE_TTL_MS,
        search.createdAt.getTime() + SEARCH_BOOKABLE_MS,
      ),
    );
    const view = withPrice(offer, price);
    const quote = await this.prisma.flightQuote.create({
      data: {
        clerkUserId,
        searchId: search.id,
        offerId: offer.id,
        seats: offer.seats,
        offerAmount: new Prisma.Decimal(offer.totalAmount),
        offerCurrency: offer.totalCurrency,
        pricingId: pricing.id,
        serviceFeePercent: price.serviceFeePercent,
        serviceFee: price.serviceFee,
        totalAmount: price.total,
        chargeCurrency: price.currency,
        nairaRate: price.nairaRate,
        nairaEstimate: price.nairaEstimate,
        offer: view as unknown as Prisma.InputJsonValue,
        expiresAt,
      },
    });
    return {
      quoteId: quote.id,
      expiresAt: expiresAt.toISOString(),
      searchId: search.id,
      departureDate: search.departureDate,
      returnDate: search.returnDate,
      travellers: {
        adults: search.adults,
        children: search.children,
        infants: search.infants,
      },
      offer: view,
    };
  }

  // --------------------------------------------------------------- booking

  async book(
    clerkUserId: string,
    dto: CreateFlightBookingDto,
  ): Promise<BookingResult> {
    const quote = await this.prisma.flightQuote.findUnique({
      where: { id: dto.quoteId },
    });
    if (!quote || quote.clerkUserId !== clerkUserId) {
      throw new NotFoundException(
        'That price has expired. Please open the flight again.',
      );
    }
    // A second press of "Pay" follows the first booking, not a second charge.
    const already = await this.prisma.flightBooking.findFirst({
      where: { quoteId: quote.id, status: { not: 'FAILED' } },
    });
    if (already) {
      return {
        booking: toBookingView(already),
        pending: !['CONFIRMED', 'CANCELLED'].includes(already.status),
      };
    }
    if (quote.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException(
        'That price has expired. Please open the flight again.',
      );
    }
    const search = await this.prisma.flightSearch.findUnique({
      where: { id: quote.searchId },
    });
    if (!search || search.clerkUserId !== clerkUserId) {
      throw new NotFoundException(
        'That search has expired. Please search again.',
      );
    }
    const offer = quote.offer as unknown as OfferView;
    const outbound = offer.slices[0];
    const inbound = offer.slices.length > 1 ? offer.slices[1] : null;
    const types = this.checkTravellers(dto, search, outbound, inbound);

    const reference = await this.newReference();
    const booking = await this.prisma.flightBooking.create({
      data: {
        reference,
        clerkUserId,
        quoteId: quote.id,
        searchId: search.id,
        offerId: quote.offerId,
        origin: outbound?.origin.iataCode ?? search.origin,
        destination: outbound?.destination.iataCode ?? search.destination,
        departAt:
          wallClock(outbound?.departAt) ??
          new Date(`${search.departureDate}T00:00:00Z`),
        returnAt: inbound ? wallClock(inbound.departAt) : null,
        airline: offer.airline.name,
        passengerCount: dto.passengers.length,
        passengerNames: dto.passengers.map((p, i) => ({
          given: p.givenName.trim(),
          family: p.familyName.trim(),
          type: types[i],
        })),
        contactEmail: dto.contact.email,
        offerAmount: quote.offerAmount,
        offerCurrency: quote.offerCurrency,
        serviceFeePercent: quote.serviceFeePercent,
        serviceFee: quote.serviceFee,
        totalAmount: quote.totalAmount,
        chargeCurrency: quote.chargeCurrency,
        nairaRate: quote.nairaRate,
        nairaEstimate: quote.nairaEstimate,
      },
    });
    this.logger.log(`Flight booking ${reference} started`);

    // 1. Take the money (ADR 0018 §4.3 step 3).
    const charged = await this.chargeFor(
      booking,
      1 + this.chargeRetryDelaysMs.length,
    );
    if (charged === 'insufficient' || charged === 'refused') {
      await this.move(booking.id, ['PENDING_PAYMENT'], {
        status: 'FAILED',
        failureReason:
          charged === 'insufficient'
            ? 'Not enough money in the Dollar Account.'
            : 'The wallet refused the payment.',
      });
      throw charged === 'insufficient'
        ? new HttpException(MESSAGES.notEnough, HttpStatus.PAYMENT_REQUIRED)
        : new ServiceUnavailableException(MESSAGES.walletSaidNo);
    }
    if (charged === 'unknown') {
      // Never sent to LetsFG; the reconciler settles the payment (§4.5).
      this.logger.warn(
        `Charge for ${reference} has an unknown outcome; left for the reconciler`,
      );
      return { booking: toBookingView(booking), pending: true };
    }
    await this.move(booking.id, ['PENDING_PAYMENT'], {
      status: 'PAID',
      walletChargeId: charged.chargeId,
    });

    // 2. Ask LetsFG to buy the ticket from our prepaid balance.
    const input: LetsFgBookInput = {
      search_id: search.providerSearchId,
      offer_id: quote.offerId,
      passengers: this.toLetsFgPassengers(dto, types),
      contact_email: dto.contact.email,
      idempotency_key: reference,
      want_seat: false,
    };
    const paid = await this.prisma.flightBooking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    const outcome = await this.submitBooking(paid, input);
    const latest = await this.prisma.flightBooking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    if (outcome.refused) {
      throw new HttpException(
        `${outcome.refused.message} ${this.moneyLine(latest)}`,
        outcome.refused.status,
      );
    }
    return { booking: toBookingView(latest), pending: true };
  }

  /**
   * Checks the travellers against the search (ADR 0018 §4.3): one per seat
   * searched, each the type their date of birth makes them on the travel
   * date, an adult first, and a passport valid for the whole trip.
   */
  private checkTravellers(
    dto: CreateFlightBookingDto,
    search: FlightSearch,
    outbound: OfferView['slices'][number] | undefined,
    inbound: OfferView['slices'][number] | null,
  ): TravellerType[] {
    const firstDay = travelDay(outbound?.departAt) || search.departureDate;
    const lastDay =
      travelDay(inbound?.arriveAt) ||
      travelDay(inbound?.departAt) ||
      travelDay(outbound?.arriveAt) ||
      search.returnDate ||
      search.departureDate;
    const today = new Date().toISOString().slice(0, 10);

    const types = dto.passengers.map((p): TravellerType => {
      if (p.bornOn > today) {
        throw new UnprocessableEntityException(
          `Check ${p.givenName}'s date of birth.`,
        );
      }
      const age = ageOn(p.bornOn, firstDay);
      if (age < 2 && ageOn(p.bornOn, lastDay) >= 2) {
        throw new UnprocessableEntityException(
          `${p.givenName} turns 2 before the trip ends and needs their own seat. Please search again with them as a child.`,
        );
      }
      return age < 2 ? 'infant' : age < 12 ? 'child' : 'adult';
    });

    const count = (t: TravellerType) => types.filter((x) => x === t).length;
    if (
      count('adult') !== search.adults ||
      count('child') !== search.children ||
      count('infant') !== search.infants
    ) {
      throw new UnprocessableEntityException(
        `The travellers' ages don't match your search (${search.adults} adult(s), ${search.children} child(ren), ${search.infants} infant(s)). Please check the dates of birth or search again.`,
      );
    }
    if (types[0] !== 'adult') {
      throw new UnprocessableEntityException(
        'Put an adult first: they are the lead traveller.',
      );
    }
    for (const p of dto.passengers) {
      if (p.passport.expiresOn <= lastDay) {
        throw new UnprocessableEntityException(
          `${p.givenName}'s passport expires before the trip ends.`,
        );
      }
      if (p.passport.issuedOn > today) {
        throw new UnprocessableEntityException(
          `Check the issue date of ${p.givenName}'s passport.`,
        );
      }
    }
    return types;
  }

  private toLetsFgPassengers(
    dto: CreateFlightBookingDto,
    types: TravellerType[],
  ): LetsFgPassenger[] {
    return dto.passengers.map((p, i) => ({
      given_name: p.givenName.trim(),
      family_name: p.familyName.trim(),
      born_on: p.bornOn,
      gender: p.gender,
      ...(i === 0
        ? {
            email: dto.contact.email,
            phone_number: dto.contact.phone,
            phone_country: phoneCountry(dto.contact.phone, dto.address.country),
          }
        : {}),
      nationality: p.nationality,
      address_line1: dto.address.line1.trim(),
      address_city: dto.address.city.trim(),
      address_postal: dto.address.postalCode.trim(),
      address_country: dto.address.country,
      passport_number: p.passport.number.trim(),
      passport_country: p.passport.issuingCountry,
      passport_expiry: p.passport.expiresOn,
      passport_issue: p.passport.issuedOn,
      passenger_type: types[i],
    }));
  }

  /**
   * Sends the booking to LetsFG and records what came back (ADR 0018 §4.3
   * step 5). A refusal refunds the charge; no answer keeps the money for the
   * reconciler, which repeats the same request under the same key.
   */
  private async submitBooking(
    booking: FlightBooking,
    input: LetsFgBookInput,
  ): Promise<{ refused?: { message: string; status: number } }> {
    let accepted: LetsFgBookAccepted;
    try {
      accepted = await this.letsfg.book(input);
    } catch (error) {
      if (error instanceof LetsFgRefusedError) {
        this.unanswered.delete(booking.reference);
        return { refused: await this.refuse(booking, error) };
      }
      this.unanswered.set(booking.reference, input);
      this.logger.warn(
        `LetsFG booking for ${booking.reference} has an unknown outcome; left for the reconciler`,
      );
      return {};
    }
    this.unanswered.delete(booking.reference);

    // D2: LetsFG must not hold more than the price we quoted.
    const heldAmount = accepted.held?.amount;
    const heldCurrency = accepted.held?.currency ?? booking.offerCurrency;
    if (
      typeof heldAmount === 'number' &&
      heldCurrency === booking.offerCurrency &&
      new Prisma.Decimal(heldAmount).gt(
        booking.offerAmount.add(PRICE_TOLERANCE),
      )
    ) {
      await this.letsfg.stop(accepted.booking_id).catch(() => {
        this.logger.error(
          `Stopping LetsFG booking for ${booking.reference} failed; flagged`,
        );
      });
      await this.prisma.flightBooking.update({
        where: { id: booking.id },
        data: { providerBookingId: accepted.booking_id },
      });
      await this.fail(booking, ['PAID'], MESSAGES.priceUp);
      return {
        refused: { message: MESSAGES.priceUp, status: HttpStatus.CONFLICT },
      };
    }

    await this.move(booking.id, ['PAID'], {
      status: 'TICKETING',
      providerBookingId: accepted.booking_id,
      providerState: accepted.state ?? 'authorised',
      lastCheckedAt: new Date(),
      failureReason: null,
    });
    this.logger.log(`Flight booking ${booking.reference} is ticketing`);
    return {};
  }

  /** A definite "no" from LetsFG: refund, record and explain. */
  private async refuse(
    booking: FlightBooking,
    error: LetsFgRefusedError,
  ): Promise<{ message: string; status: number }> {
    let message: string;
    let status: number;
    let attention = false;
    if (ACCOUNT_CODES.has(error.code) || error.status === 402) {
      message = MESSAGES.cantBookNow;
      status = HttpStatus.SERVICE_UNAVAILABLE;
      attention = true;
      this.logger.error(
        `LetsFG can't pay for ${booking.reference} (${error.code}); check the LetsFG balance and set-up`,
      );
    } else if (error.status === 400) {
      message = error.missingFields.length
        ? `The airline needs more details: ${error.missingFields.join(', ').replace(/_/g, ' ')}.`
        : MESSAGES.airlineSaidNo;
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      this.logger.error(
        `LetsFG refused ${booking.reference} as incomplete (${error.code}); the booking form should prevent this`,
      );
    } else if (error.status === 404 || error.status === 409) {
      message = MESSAGES.fareGone;
      status = HttpStatus.CONFLICT;
    } else {
      message = MESSAGES.airlineSaidNo;
      status = HttpStatus.CONFLICT;
    }
    await this.fail(booking, ['PAID'], message, attention);
    return { message, status };
  }

  /**
   * Marks the booking failed, then gives the charge back. A refund the wallet
   * doesn't confirm leaves the booking flagged; the reconciler retries it.
   */
  private async fail(
    booking: FlightBooking,
    from: FlightBookingStatus[],
    reason: string,
    attention = false,
  ): Promise<void> {
    await this.move(booking.id, from, {
      status: 'FAILED',
      failureReason: reason,
      ...(attention ? { needsAttention: true } : {}),
    });
    await this.refundFor(booking);
  }

  /** Refunds a booking's charge in full; true once the wallet confirms. */
  private async refundFor(booking: FlightBooking): Promise<boolean> {
    if (!booking.walletChargeId || booking.refundedAt) return true;
    try {
      await this.wallet.refund({
        clerkUserId: booking.clerkUserId,
        chargeId: booking.walletChargeId,
        reason: `E-Embassy flight ${booking.reference} was not booked`,
        idempotencyKey: `embassy-flight-${booking.reference}-refund`,
      });
    } catch (error) {
      this.logger.error(
        `Refund for ${booking.reference} not confirmed (${error instanceof WalletRefusedError ? error.code : 'no answer'}); flagged`,
      );
      await this.prisma.flightBooking.update({
        where: { id: booking.id },
        data: { needsAttention: true },
      });
      return false;
    }
    await this.prisma.flightBooking.update({
      where: { id: booking.id },
      data: { refundedAt: new Date() },
    });
    this.logger.log(`Refunded the charge for ${booking.reference}`);
    return true;
  }

  /**
   * Charges a booking's total to the customer's wallet under the booking's
   * own key, repeating up to `attempts` times while the outcome is unknown.
   * The wallet dedupes on the key, so a repeat never charges twice.
   */
  private async chargeFor(
    booking: FlightBooking,
    attempts: number,
  ): Promise<{ chargeId: string } | 'insufficient' | 'refused' | 'unknown'> {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) await sleep(this.chargeRetryDelaysMs[attempt - 1] ?? 0);
      try {
        const result = await this.wallet.charge({
          clerkUserId: booking.clerkUserId,
          currency: booking.chargeCurrency as WalletCurrency,
          amountMinor: toMinor(booking.totalAmount),
          description: `E-Embassy flight ${booking.reference} (${booking.origin} → ${booking.destination})`,
          reference: booking.reference,
          idempotencyKey: `embassy-flight-${booking.reference}`,
        });
        return 'insufficientFunds' in result ? 'insufficient' : result;
      } catch (error) {
        if (error instanceof WalletRefusedError) {
          this.logger.warn(
            `Wallet refused the charge for ${booking.reference} (${error.code})`,
          );
          return 'refused';
        }
      }
    }
    return 'unknown';
  }

  /**
   * A booking whose charge got no clear answer (ADR 0018 §4.5): repeat the
   * charge under the same key to learn what happened. Money that was taken
   * goes straight back, and the booking is never sent to LetsFG.
   */
  private async settleCharge(
    booking: FlightBooking,
    now: number,
  ): Promise<'settled' | 'flagged' | 'waiting'> {
    const charged = await this.chargeFor(booking, 1);
    if (charged === 'unknown') {
      if (
        now - booking.createdAt.getTime() > ATTENTION_AFTER_MS &&
        !booking.needsAttention
      ) {
        await this.prisma.flightBooking.update({
          where: { id: booking.id },
          data: { needsAttention: true },
        });
        this.logger.warn(
          `The wallet still can't say whether ${booking.reference} was charged; flagged for staff`,
        );
        return 'flagged';
      }
      return 'waiting';
    }
    await this.move(booking.id, ['PENDING_PAYMENT'], {
      status: 'FAILED',
      failureReason: MESSAGES.paymentUnconfirmed,
      ...(typeof charged === 'object'
        ? { walletChargeId: charged.chargeId }
        : {}),
    });
    const failed = await this.reload(booking);
    await this.refundFor(failed);
    this.logger.log(
      `Flight booking ${booking.reference} not booked: payment unconfirmed`,
    );
    await this.sendNotBooked(
      await this.reload(booking),
      MESSAGES.paymentUnconfirmed,
    );
    return 'settled';
  }

  /**
   * Asks LetsFG where a ticketing booking has got to and acts on it
   * (ADR 0018 §4.5). Safe to call from the timer and the customer's page.
   */
  private async advance(booking: FlightBooking, now: number): Promise<void> {
    if (booking.status !== 'TICKETING' || !booking.providerBookingId) return;
    const state = await this.letsfg.booking(booking.providerBookingId);
    await this.prisma.flightBooking.update({
      where: { id: booking.id },
      data: {
        providerState: state.state ?? booking.providerState,
        lastCheckedAt: new Date(now),
      },
    });

    // Decline every question: a higher price, a paid extra, a seat (D2).
    const question = state.question;
    if (question && typeof question.round === 'number') {
      try {
        await this.letsfg.answer(booking.providerBookingId, {
          round: question.round,
          skip: true,
        });
        if (question.kind === 'price_change') {
          await this.prisma.flightBooking.update({
            where: { id: booking.id },
            data: { failureReason: MESSAGES.priceUp },
          });
          booking = { ...booking, failureReason: MESSAGES.priceUp };
        }
        this.logger.log(
          `Declined a ${question.kind ?? 'booking'} question for ${booking.reference}`,
        );
      } catch {
        this.logger.warn(
          `Answering LetsFG's question for ${booking.reference} failed; will retry`,
        );
      }
    }

    if (state.state === 'completed' && state.pnr) {
      await this.move(booking.id, ['TICKETING'], {
        status: 'CONFIRMED',
        bookingReference: state.pnr,
        chargedAmount:
          typeof state.charged_amount === 'number'
            ? new Prisma.Decimal(state.charged_amount)
            : null,
        failureReason: null,
      });
      const confirmed = await this.reload(booking);
      this.logger.log(`Flight booking ${booking.reference} confirmed`);
      await this.sendBooked(confirmed);
      return;
    }
    if (state.state === 'failed') {
      if (state.failure_reason) {
        this.logger.warn(
          `LetsFG failed ${booking.reference}: ${state.failure_reason.slice(0, 200)}`,
        );
      }
      const reason =
        booking.failureReason === MESSAGES.priceUp
          ? MESSAGES.priceUp
          : MESSAGES.airlineSaidNo;
      await this.fail(booking, ['TICKETING'], reason);
      this.logger.log(`Flight booking ${booking.reference} failed`);
      await this.sendNotBooked(await this.reload(booking), reason);
      return;
    }
    const needsPerson =
      state.state === 'needs_attention' ||
      (state.state === 'completed' && !state.pnr) ||
      now - booking.createdAt.getTime() > ATTENTION_AFTER_MS;
    if (needsPerson && !booking.needsAttention) {
      await this.prisma.flightBooking.update({
        where: { id: booking.id },
        data: { needsAttention: true },
      });
      this.logger.warn(
        `Flight booking ${booking.reference} needs a person (LetsFG state ${state.state ?? 'unknown'})`,
      );
    }
  }

  // ----------------------------------------------------------------- emails

  private leadName(booking: FlightBooking): string {
    const names = booking.passengerNames as { given?: string }[] | null;
    return names?.[0]?.given || 'traveller';
  }

  /** The charged amount, e.g. "$35.70". */
  private amount(booking: FlightBooking): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: booking.chargeCurrency,
    }).format(Number(booking.totalAmount));
  }

  /** Where the customer's money is, in one sentence. */
  private moneyLine(booking: FlightBooking): string {
    switch (paymentState(booking)) {
      case 'refunded':
        return `Your ${this.amount(booking)} is back in your wallet.`;
      case 'refunding':
        return `Your ${this.amount(booking)} is on its way back to your wallet.`;
      default:
        return MESSAGES.nothingTaken;
    }
  }

  private route(booking: FlightBooking): string {
    return `${booking.origin} → ${booking.destination}${booking.returnAt ? ` → ${booking.origin}` : ''}`;
  }

  private async sendBooked(booking: FlightBooking): Promise<void> {
    const names = (booking.passengerNames ?? []) as {
      given?: string;
      family?: string;
    }[];
    try {
      await this.mail.sendFlightBookedEmail({
        to: booking.contactEmail,
        recipientName: this.leadName(booking),
        reference: booking.reference,
        pnr: booking.bookingReference ?? '',
        route: this.route(booking),
        departAt: booking.departAt.toLocaleString('en-GB', {
          timeZone: 'UTC',
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        airline: booking.airline,
        passengers: names
          .map((n) => `${n.given ?? ''} ${n.family ?? ''}`.trim())
          .join(', '),
        totalPaid: this.amount(booking),
        aboutNaira: booking.nairaEstimate
          ? `about ₦${new Intl.NumberFormat('en-US').format(Number(booking.nairaEstimate))}`
          : null,
      });
    } catch {
      this.logger.warn(`Booked email for ${booking.reference} failed`);
    }
  }

  private async sendNotBooked(
    booking: FlightBooking,
    reason: string,
  ): Promise<void> {
    try {
      await this.mail.sendFlightNotBookedEmail({
        to: booking.contactEmail,
        recipientName: this.leadName(booking),
        reference: booking.reference,
        route: this.route(booking),
        reason,
        moneyLine: this.moneyLine(booking),
      });
    } catch {
      this.logger.warn(`Not-booked email for ${booking.reference} failed`);
    }
  }

  // ------------------------------------------------------------- my flights

  async listMine(clerkUserId: string): Promise<BookingView[]> {
    const rows = await this.prisma.flightBooking.findMany({
      where: { clerkUserId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(toBookingView);
  }

  /** One booking; a ticketing one is checked with LetsFG first. */
  async getMine(clerkUserId: string, reference: string): Promise<BookingView> {
    let booking = await this.findMine(clerkUserId, reference);
    const now = Date.now();
    if (
      booking.status === 'TICKETING' &&
      now - (booking.lastCheckedAt?.getTime() ?? 0) >= CUSTOMER_REFRESH_EVERY_MS
    ) {
      try {
        await this.advance(booking, now);
      } catch {
        // The timer tries again; show what we know.
      }
      booking = await this.findMine(clerkUserId, reference);
    }
    return toBookingView(booking);
  }

  private async findMine(
    clerkUserId: string,
    reference: string,
  ): Promise<FlightBooking> {
    const booking = await this.prisma.flightBooking.findUnique({
      where: { reference },
    });
    // Someone else's booking answers exactly like a missing one.
    if (!booking || booking.clerkUserId !== clerkUserId) {
      throw new NotFoundException('No flight booking with that reference.');
    }
    return booking;
  }

  // ------------------------------------------------------------------ admin

  async adminList(filter: {
    status?: string;
    attention?: boolean;
    q?: string;
  }) {
    const status = Object.values(FlightBookingStatus).find(
      (s) => s === filter.status,
    );
    const q = filter.q?.trim();
    const rows = await this.prisma.flightBooking.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(filter.attention ? { needsAttention: true } : {}),
        ...(q
          ? {
              OR: [
                { reference: { contains: q, mode: 'insensitive' } },
                { bookingReference: { contains: q, mode: 'insensitive' } },
                { contactEmail: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return rows.map(toAdminBookingView);
  }

  async adminGet(reference: string) {
    const booking = await this.prisma.flightBooking.findUnique({
      where: { reference },
    });
    if (!booking)
      throw new NotFoundException('No flight booking with that reference.');
    return toAdminBookingView(booking);
  }

  /** Our LetsFG account at a glance, for the admin provider card. */
  async provider(): Promise<{
    mode: 'sandbox' | 'live';
    wallet: WalletPayments['kind'];
    reachable: boolean;
    paymentSetup: string | null;
    paymentReady: boolean;
    balanceUsd: string | null;
    searchesRemaining: number | null;
  }> {
    const base = { mode: this.letsfg.mode, wallet: this.wallet.kind };
    try {
      const account = await this.letsfg.account();
      const setup = account.payment?.setup;
      const cents =
        account.developer_api?.balance_cents ?? setup?.balance_cents ?? null;
      return {
        ...base,
        reachable: true,
        paymentSetup: setup?.chosen || setup?.mode || null,
        paymentReady:
          account.developer_api?.api_access_enabled === true &&
          (account.payment?.connected === true ||
            (setup?.chosen === 'balance' && (cents ?? 0) > 0)),
        balanceUsd: cents === null ? null : (cents / 100).toFixed(2),
        searchesRemaining:
          account.developer_api?.flight_search?.searches_remaining ?? null,
      };
    } catch {
      return {
        ...base,
        reachable: false,
        paymentSetup: null,
        paymentReady: false,
        balanceUsd: null,
        searchesRemaining: null,
      };
    }
  }

  // ------------------------------------------------------------- reconciler

  /**
   * Moves every unfinished booking along (ADR 0018 §4.5): settles charges
   * that got no clear answer, asks LetsFG about ticketing bookings, repeats
   * requests that got no answer, and retries refunds the wallet hasn't
   * confirmed.
   */
  async reconcile(
    now = Date.now(),
  ): Promise<{ settled: number; flagged: number }> {
    let settled = 0;
    let flagged = 0;

    const unsettled = await this.prisma.flightBooking.findMany({
      where: {
        status: 'PENDING_PAYMENT',
        updatedAt: { lt: new Date(now - RETRY_BOOK_AFTER_MS) },
      },
      take: 50,
    });
    for (const booking of unsettled) {
      try {
        const outcome = await this.settleCharge(booking, now);
        if (outcome === 'settled') settled++;
        else if (outcome === 'flagged') flagged++;
      } catch {
        // Next run.
      }
    }

    const ticketing = await this.prisma.flightBooking.findMany({
      where: { status: 'TICKETING' },
      orderBy: { lastCheckedAt: 'asc' },
      take: 50,
    });
    for (const booking of ticketing) {
      if (
        booking.lastCheckedAt &&
        now - booking.lastCheckedAt.getTime() < BOOKING_CHECK_EVERY_MS
      ) {
        continue;
      }
      try {
        await this.advance(booking, now);
        const after = await this.prisma.flightBooking.findUnique({
          where: { id: booking.id },
        });
        if (after && after.status !== 'TICKETING') settled++;
        else if (after?.needsAttention && !booking.needsAttention) flagged++;
      } catch {
        if (
          now - booking.createdAt.getTime() > ATTENTION_AFTER_MS &&
          !booking.needsAttention
        ) {
          await this.prisma.flightBooking.update({
            where: { id: booking.id },
            data: { needsAttention: true },
          });
          flagged++;
        }
      }
    }

    const unanswered = await this.prisma.flightBooking.findMany({
      where: {
        status: 'PAID',
        updatedAt: { lt: new Date(now - RETRY_BOOK_AFTER_MS) },
      },
      take: 50,
    });
    for (const booking of unanswered) {
      const input = this.unanswered.get(booking.reference);
      if (input && now - booking.createdAt.getTime() < SEARCH_BOOKABLE_MS) {
        try {
          await this.submitBooking(booking, input);
          const after = await this.prisma.flightBooking.findUnique({
            where: { id: booking.id },
          });
          if (after?.status === 'FAILED') {
            await this.sendNotBooked(
              after,
              after.failureReason ?? MESSAGES.noAnswer,
            );
          }
          if (after && after.status !== 'PAID') settled++;
        } catch {
          // Next run.
        }
        continue;
      }
      // We can't ask again (restart) and can't know: a person decides, and
      // the money stays taken until they finish the booking or refund it (D1).
      if (
        now - booking.createdAt.getTime() > ATTENTION_AFTER_MS &&
        !booking.needsAttention
      ) {
        await this.prisma.flightBooking.update({
          where: { id: booking.id },
          data: { needsAttention: true },
        });
        this.logger.warn(
          `Flight booking ${booking.reference} got no answer from LetsFG; flagged for staff`,
        );
        flagged++;
      }
    }

    const unrefunded = await this.prisma.flightBooking.findMany({
      where: {
        status: 'FAILED',
        walletChargeId: { not: null },
        refundedAt: null,
      },
      take: 50,
    });
    for (const booking of unrefunded) {
      if (await this.refundFor(booking)) settled++;
    }

    if (settled || flagged) {
      this.logger.log(`Reconciler settled ${settled}, flagged ${flagged}`);
    }
    return { settled, flagged };
  }

  // ---------------------------------------------------------------- helpers

  /**
   * Moves a booking only from the states given (ADR 0018 §4.3's table), in a
   * SERIALIZABLE transaction; anything else is a 409.
   */
  private async move(
    id: string,
    from: FlightBookingStatus[],
    data: Prisma.FlightBookingUpdateManyMutationInput,
  ): Promise<void> {
    const { count } = await serializable(this.prisma, (tx) =>
      tx.flightBooking.updateMany({
        where: { id, status: { in: from } },
        data,
      }),
    );
    if (count !== 1) {
      throw new ConflictException(
        'This booking has already moved on. Reload to see where it is.',
      );
    }
  }

  private reload(booking: FlightBooking): Promise<FlightBooking> {
    return this.prisma.flightBooking.findUniqueOrThrow({
      where: { id: booking.id },
    });
  }

  private async newReference(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = Array.from(
        { length: 6 },
        () => REF_ALPHABET[randomInt(REF_ALPHABET.length)],
      ).join('');
      const reference = `EF-${code}`;
      const taken = await this.prisma.flightBooking.findUnique({
        where: { reference },
      });
      if (!taken) return reference;
    }
    throw new ServiceUnavailableException('Please try again.');
  }

  private enforceSearchLimit(clerkUserId: string) {
    const now = Date.now();
    const recent = (this.searches.get(clerkUserId) ?? []).filter(
      (t) => now - t < SEARCH_WINDOW_MS,
    );
    if (recent.length >= SEARCHES_PER_WINDOW) {
      throw new HttpException(
        'Too many searches in a short time. Please wait a few minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.searches.set(clerkUserId, recent);
  }

  /**
   * LetsFG errors outside booking: a problem with what was asked is the
   * caller's; our account or an outage is ours, and says so plainly.
   */
  private async callLetsFg<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof LetsFgRefusedError) {
        if (error.status === 404)
          throw new NotFoundException(MESSAGES.fareGone);
        if (
          ACCOUNT_CODES.has(error.code) ||
          [401, 402, 403].includes(error.status)
        ) {
          this.logger.error(
            `LetsFG refused our account (${error.code}); check the key, balance and set-up`,
          );
          throw new ServiceUnavailableException(
            "Flight search isn't available right now. Please try again later.",
          );
        }
        throw new UnprocessableEntityException(error.message);
      }
      if (error instanceof LetsFgUnavailableError) {
        throw new ServiceUnavailableException(
          "We couldn't reach the airlines just now. Please try again.",
        );
      }
      throw error;
    }
  }
}
