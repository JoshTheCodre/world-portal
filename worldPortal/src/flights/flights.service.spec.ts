import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { SendGridService } from '../mail/sendgrid.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { CreateFlightBookingDto } from './dto/create-booking.dto';
import type { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightPricingService } from './flight-pricing.service';
import { FlightsService } from './flights.service';
import {
  type LetsFgClient,
  LetsFgRefusedError,
  LetsFgUnavailableError,
} from './letsfg/letsfg.client';
import type { LetsFgBookInput, LetsFgOffer } from './letsfg/letsfg.types';
import { TestWalletPayments } from './wallet/test-wallet-payments';
import {
  WalletOutcomeUnknownError,
  type WalletPayments,
  WalletRefusedError,
} from './wallet/wallet-payments';
import { UnavailableWalletPayments } from './wallet/worldstreet-wallet-payments';

// ------------------------------------------------------------ in-memory db

type Row = Record<string, unknown>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    const value = row[key];
    if (cond === null) return value === null || value === undefined;
    if (typeof cond !== 'object' || cond instanceof Date) return value === cond;
    const c = cond as { in?: unknown[]; not?: unknown; lt?: Date };
    if (c.in && !c.in.includes(value)) return false;
    if ('not' in c) {
      const isNull = value === null || value === undefined;
      if (c.not === null ? isNull : value === c.not) return false;
    }
    if (c.lt && !(value instanceof Date && value < c.lt)) return false;
    return true;
  });
}

/** A Prisma-like table that hands out copies, as Prisma does. */
function table(defaults: () => Row) {
  const rows: Row[] = [];
  const copy = (row: Row | undefined) => (row ? { ...row } : null);
  const find = (where: Row) => rows.find((r) => matches(r, where));
  const api = {
    create: ({ data }: { data: Row }) => {
      const now = new Date();
      const row: Row = {
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        ...defaults(),
        ...data,
      };
      rows.push(row);
      return Promise.resolve(copy(row));
    },
    findUnique: ({ where }: { where: Row }) =>
      Promise.resolve(copy(find(where))),
    findUniqueOrThrow: ({ where }: { where: Row }) => {
      const row = find(where);
      return row
        ? Promise.resolve(copy(row))
        : Promise.reject(new Error('not found'));
    },
    findFirst: ({ where }: { where?: Row } = {}) =>
      Promise.resolve(copy([...rows].reverse().find((r) => matches(r, where)))),
    findMany: ({ where, take }: { where?: Row; take?: number } = {}) =>
      Promise.resolve(
        [...rows]
          .reverse()
          .filter((r) => matches(r, where))
          .slice(0, take ?? 1000)
          .map((r) => ({ ...r })),
      ),
    update: ({ where, data }: { where: Row; data: Row }) => {
      const row = find(where);
      if (!row) return Promise.reject(new Error('not found'));
      Object.assign(row, data, { updatedAt: new Date() });
      return Promise.resolve(copy(row));
    },
    updateMany: ({ where, data }: { where: Row; data: Row }) => {
      const hit = rows.filter((r) => matches(r, where));
      for (const row of hit)
        Object.assign(row, data, { updatedAt: new Date() });
      return Promise.resolve({ count: hit.length });
    },
  };
  return { rows, api };
}

function fakePrisma() {
  const searches = table(() => ({
    status: 'SEARCHING',
    returnDate: null,
    cabinClass: null,
    offers: null,
    progress: null,
    lastPolledAt: null,
    completedAt: null,
  }));
  const pricing = table(() => ({ note: null }));
  const quotes = table(() => ({}));
  const bookings = table(() => ({
    status: 'PENDING_PAYMENT',
    visaDocumentationId: null,
    providerBookingId: null,
    providerState: null,
    lastCheckedAt: null,
    bookingReference: null,
    returnAt: null,
    chargedAmount: null,
    walletChargeId: null,
    refundedAt: null,
    failureReason: null,
    needsAttention: false,
  }));
  const client = {
    flightSearch: searches.api,
    flightPricing: pricing.api,
    flightQuote: quotes.api,
    flightBooking: bookings.api,
    $transaction: (work: (tx: unknown) => Promise<unknown>) => work(client),
  };
  return {
    client: client as unknown as PrismaService,
    searches: searches.rows,
    quotes: quotes.rows,
    bookings: bookings.rows,
  };
}

// ---------------------------------------------------------------- fixtures

const ME = 'user_me';
const SOMEONE_ELSE = 'user_other';
const MINUTE = 60_000;

/** YYYY-MM-DD, `n` days from today (negative for the past). */
const day = (n: number) =>
  new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const TRAVEL = day(30);

function offer(overrides: Partial<LetsFgOffer> = {}): LetsFgOffer {
  return {
    id: 'off_1',
    price: 200,
    currency: 'USD',
    owner_airline: 'P4',
    airlines: ['P4'],
    outbound: {
      segments: [
        {
          airline: 'P4',
          airline_name: 'Air Peace',
          flight_no: '7120',
          origin: 'LOS',
          destination: 'LHR',
          departure: `${TRAVEL}T08:10:00`,
          arrival: `${TRAVEL}T14:40:00`,
          duration_seconds: 23_400,
          cabin_class: 'economy',
        },
      ],
      stopovers: 0,
    },
    inbound: null,
    bags_price: { '1_bag': 40 },
    bags_price_source: 'estimate',
    availability_seats: 4,
    conditions: { refundable: 'no', changeable: 'fee' },
    conditions_source: 'estimate',
    ...overrides,
  };
}

const searchDto = (
  extra: Partial<SearchFlightsDto> = {},
): SearchFlightsDto => ({
  origin: 'LOS',
  destination: 'LHR',
  departureDate: TRAVEL,
  adults: 1,
  ...extra,
});

type Passenger = CreateFlightBookingDto['passengers'][number];

const adult = (extra: Partial<Passenger> = {}): Passenger => ({
  gender: 'f',
  givenName: 'Ada',
  familyName: 'Okafor',
  bornOn: '1990-04-12',
  nationality: 'NG',
  passport: {
    number: 'A01234567',
    issuingCountry: 'NG',
    expiresOn: day(3000),
    issuedOn: '2022-01-10',
  },
  ...extra,
});

function bookingDto(
  quoteId: string,
  passengers: Passenger[] = [adult()],
): CreateFlightBookingDto {
  return {
    quoteId,
    contact: { email: 'ada@example.test', phone: '+2348012345678' },
    address: {
      line1: '12 Marina Road',
      city: 'Lagos',
      postalCode: '101001',
      country: 'NG',
    },
    passengers,
  };
}

// 200 USD fare + 5% fee = 210 USD charged; about ₦336,000 at 1600.
const TOTAL_CENTS = 21_000;
const BALANCE_CENTS = 10_000 * 100;

function setup({
  mode = 'sandbox',
  balanceUsd = 10_000,
  db = fakePrisma(),
  wallet,
}: {
  mode?: string;
  balanceUsd?: number;
  db?: ReturnType<typeof fakePrisma>;
  wallet?: WalletPayments;
} = {}) {
  const payments = wallet ?? new TestWalletPayments(balanceUsd * 100, false);
  const letsfg = {
    mode,
    startSearch: jest.fn().mockResolvedValue({
      searchId: 'srch_1',
      results: {
        status: 'complete',
        offers: [offer({ id: 'off_2', price: 350 }), offer()],
      },
    }),
    results: jest.fn(),
    book: jest.fn().mockResolvedValue({
      booking_id: 'bk_1',
      state: 'authorised',
      held: { amount: 200, currency: 'USD' },
    }),
    booking: jest.fn(),
    answer: jest.fn().mockResolvedValue({}),
    stop: jest.fn().mockResolvedValue({}),
    locations: jest.fn().mockResolvedValue([]),
    account: jest.fn(),
  };
  const mail = {
    sendFlightBookedEmail: jest.fn().mockResolvedValue(undefined),
    sendFlightNotBookedEmail: jest.fn().mockResolvedValue(undefined),
  };
  const pricing = new FlightPricingService(db.client);
  const service = new FlightsService(
    db.client,
    letsfg as unknown as LetsFgClient,
    pricing,
    mail as unknown as SendGridService,
    payments,
  );
  service.chargeRetryDelaysMs = [0, 0];
  /** null: no naira rate, so no "about ₦" line. */
  const price = (usdRate: number | null = 1600, serviceFeePercent = 5) =>
    pricing.set(
      { serviceFeePercent, usdRate: usdRate ?? undefined },
      'manager@example.test',
    );
  return {
    service,
    letsfg,
    mail,
    /** The pretend wallet, unless a test passed its own. */
    wallet: payments as TestWalletPayments,
    db,
    pricing,
    price,
  };
}

type Setup = ReturnType<typeof setup>;

/** Priced, searched and quoted: ready to book. */
async function quoted(t: Setup, dto = searchDto()) {
  await t.price();
  const search = await t.service.startSearch(ME, dto);
  const quote = await t.service.quote(ME, 'off_1', search.id);
  return { search, quote };
}

async function booked(t: Setup) {
  const { quote } = await quoted(t);
  const result = await t.service.book(ME, bookingDto(quote.quoteId));
  return result.booking.reference;
}

const row = (t: Setup, reference: string) =>
  t.db.bookings.find((b) => b.reference === reference) as Row;

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error('expected a refusal');
    },
    (error: unknown) => error as HttpException,
  );

// ------------------------------------------------------------------ places

describe('FlightsService — places', () => {
  it('uses the built-in airports in the sandbox', async () => {
    const t = setup();
    expect((await t.service.places('lag'))[0].iataCode).toBe('LOS');
    expect(t.letsfg.locations).not.toHaveBeenCalled();
  });

  it('asks LetsFG when live, and falls back when it fails', async () => {
    const t = setup({ mode: 'live' });
    t.letsfg.locations.mockResolvedValueOnce([
      { iata: 'ABV', name: 'Nnamdi Azikiwe', city: 'Abuja' },
      { iata: 'xx' },
    ]);
    expect(await t.service.places('abuja')).toEqual([
      { iataCode: 'ABV', name: 'Nnamdi Azikiwe', city: 'Abuja', country: null },
    ]);
    t.letsfg.locations.mockRejectedValueOnce(new Error('down'));
    expect((await t.service.places('abuj'))[0].iataCode).toBe('ABV');
  });

  // ADR 0019 D4: the lookup is open to every visitor, so answers are reused.
  it('reuses a live answer for an hour, whatever the case or spacing', async () => {
    const t = setup({ mode: 'live' });
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    t.letsfg.locations.mockResolvedValue([
      { iata: 'LHR', name: 'Heathrow', city: 'London' },
    ]);
    try {
      await t.service.places('London');
      expect(await t.service.places(' london ')).toEqual([
        { iataCode: 'LHR', name: 'Heathrow', city: 'London', country: null },
      ]);
      expect(t.letsfg.locations).toHaveBeenCalledTimes(1);

      clock.mockReturnValue(1_000_000 + 60 * 60_000);
      await t.service.places('london');
      expect(t.letsfg.locations).toHaveBeenCalledTimes(2);
    } finally {
      clock.mockRestore();
    }
  });

  it('does not keep a failed lookup, so the next visitor asks LetsFG again', async () => {
    const t = setup({ mode: 'live' });
    t.letsfg.locations.mockRejectedValueOnce(new Error('down'));
    expect((await t.service.places('lagos'))[0].iataCode).toBe('LOS');

    t.letsfg.locations.mockResolvedValueOnce([
      { iata: 'LOS', name: 'Murtala Muhammed', city: 'Lagos', country: 'NG' },
    ]);
    expect(await t.service.places('lagos')).toEqual([
      {
        iataCode: 'LOS',
        name: 'Murtala Muhammed',
        city: 'Lagos',
        country: 'NG',
      },
    ]);
    expect(t.letsfg.locations).toHaveBeenCalledTimes(2);
  });

  it('keeps at most 500 answers, dropping the oldest', async () => {
    const t = setup({ mode: 'live' });
    t.letsfg.locations.mockResolvedValue([{ iata: 'LHR' }]);
    for (let i = 0; i <= 500; i++) await t.service.places(`q${i}`);
    expect(t.letsfg.locations).toHaveBeenCalledTimes(501);

    await t.service.places('q500');
    expect(t.letsfg.locations).toHaveBeenCalledTimes(501);
    await t.service.places('q0');
    expect(t.letsfg.locations).toHaveBeenCalledTimes(502);
  });

  it('never asks LetsFG in the sandbox', async () => {
    const t = setup();
    await t.service.places('lagos');
    await t.service.places('lagos');
    expect(t.letsfg.locations).not.toHaveBeenCalled();
  });
});

// ------------------------------------------------------------------ search

describe('FlightsService — search', () => {
  it('stores a sandbox search at once, cheapest first, priced in dollars', async () => {
    const t = setup();
    await t.price();
    const view = await t.service.startSearch(ME, searchDto());
    expect(view.status).toBe('complete');
    expect(view.priced).toBe(true);
    expect(view.offers.map((o) => o.id)).toEqual(['off_1', 'off_2']);
    expect(view.offers[0]).toMatchObject({
      airline: { name: 'Air Peace', iataCode: 'P4' },
      totalAmount: '200.00',
      price: {
        currency: 'USD',
        fare: '200.00',
        serviceFee: '10.00',
        serviceFeePercent: '5',
        total: '210.00',
        nairaEstimate: '336000',
      },
      bag: { price: '40.00', estimate: true },
    });
    expect(t.letsfg.startSearch).toHaveBeenCalledWith(
      expect.objectContaining({ currency: 'USD', children: 0, infants: 0 }),
    );
  });

  it('shows offers unpriced before staff set pricing', async () => {
    const t = setup();
    const view = await t.service.startSearch(ME, searchDto());
    expect(view.priced).toBe(false);
    expect(view.offers[0].price).toBeNull();
  });

  it('leaves out the naira estimate when no rate is set', async () => {
    const t = setup();
    await t.price(null, 5);
    const view = await t.service.startSearch(ME, searchDto());
    expect(view.offers[0].price).toMatchObject({
      total: '210.00',
      nairaEstimate: null,
    });
  });

  it('polls a live search until it completes', async () => {
    const t = setup({ mode: 'live' });
    t.letsfg.startSearch.mockResolvedValueOnce({
      searchId: 'live_1',
      results: null,
    });
    const started = await t.service.startSearch(ME, searchDto());
    expect(started.status).toBe('searching');

    // Asked again within 5 seconds: no call to LetsFG.
    await t.service.getSearch(ME, started.id);
    expect(t.letsfg.results).not.toHaveBeenCalled();

    const age = () => {
      t.db.searches[0].lastPolledAt = new Date(Date.now() - 6_000);
    };
    age();
    t.letsfg.results.mockResolvedValueOnce({
      status: 'pending',
      progress: { checked: 3, total: 10 },
    });
    const halfway = await t.service.getSearch(ME, started.id);
    expect(t.letsfg.results).toHaveBeenCalledWith('live_1');
    expect(halfway).toMatchObject({ status: 'searching', progress: '3/10' });

    age();
    t.letsfg.results.mockResolvedValueOnce({
      status: 'complete',
      offers: [offer()],
    });
    const done = await t.service.getSearch(ME, started.id);
    expect(done.status).toBe('complete');
    expect(done.offers).toHaveLength(1);
  });

  it('marks a live search failed when LetsFG forgets it', async () => {
    const t = setup({ mode: 'live' });
    t.letsfg.startSearch.mockResolvedValueOnce({
      searchId: 'live_1',
      results: null,
    });
    const started = await t.service.startSearch(ME, searchDto());
    t.db.searches[0].lastPolledAt = new Date(Date.now() - 6_000);
    t.letsfg.results.mockRejectedValueOnce(
      new LetsFgRefusedError(404, 'not_found', 'gone'),
    );
    expect((await t.service.getSearch(ME, started.id)).status).toBe('failed');
  });

  it("answers someone else's search like a missing one", async () => {
    const t = setup();
    const view = await t.service.startSearch(ME, searchDto());
    await expect(
      t.service.getSearch(SOMEONE_ELSE, view.id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([
    ['a past date', { departureDate: day(-1) }],
    ['a return before departure', { returnDate: day(10) }],
    ['the same airport twice', { destination: 'LOS' }],
    ['more infants than adults', { infants: 2 }],
  ])('refuses %s', async (_label, extra) => {
    const t = setup();
    await expect(
      t.service.startSearch(ME, searchDto(extra)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(t.letsfg.startSearch).not.toHaveBeenCalled();
  });

  it('limits searches to 20 in 10 minutes per person', async () => {
    const t = setup();
    for (let i = 0; i < 20; i++) await t.service.startSearch(ME, searchDto());
    const error = await caught(t.service.startSearch(ME, searchDto()));
    expect(error.getStatus()).toBe(429);
    await expect(
      t.service.startSearch(SOMEONE_ELSE, searchDto()),
    ).resolves.toBeDefined();
  });

  it('says plainly when our LetsFG account is the problem', async () => {
    const t = setup();
    t.letsfg.startSearch.mockRejectedValueOnce(
      new LetsFgRefusedError(402, 'search_allowance_exhausted', 'Top up'),
    );
    await expect(t.service.startSearch(ME, searchDto())).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    t.letsfg.startSearch.mockRejectedValueOnce(
      new LetsFgUnavailableError('down'),
    );
    await expect(t.service.startSearch(ME, searchDto())).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

// ------------------------------------------------------------------- quote

describe('FlightsService — quote', () => {
  it('locks the price for 15 minutes at the newest pricing', async () => {
    const t = setup();
    await t.price(1500, 7);
    const { quote } = await quoted(t); // sets 1600 / 5% on top
    expect(quote.offer.price).toMatchObject({
      total: '210.00',
      nairaEstimate: '336000',
    });
    const minutes = (Date.parse(quote.expiresAt) - Date.now()) / MINUTE;
    expect(minutes).toBeGreaterThan(14);
    expect(minutes).toBeLessThanOrEqual(15);
    const stored = t.db.quotes[0];
    expect((stored.totalAmount as Prisma.Decimal).toFixed(2)).toBe('210.00');
    expect((stored.serviceFee as Prisma.Decimal).toFixed(2)).toBe('10.00');
    expect(stored.chargeCurrency).toBe('USD');
    expect(stored.seats).toBe(1);
  });

  it('prices every seat: a child pays, a lap infant does not', async () => {
    const t = setup();
    await t.price();
    const search = await t.service.startSearch(
      ME,
      searchDto({ adults: 1, childAges: [6], infants: 1 }),
    );
    const quote = await t.service.quote(ME, 'off_1', search.id);
    expect(quote.offer).toMatchObject({ seats: 2, totalAmount: '400.00' });
    expect(quote.offer.price?.total).toBe('420.00');
  });

  it('refuses until staff have set pricing', async () => {
    const t = setup();
    const search = await t.service.startSearch(ME, searchDto());
    await expect(
      t.service.quote(ME, 'off_1', search.id),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('refuses stale prices and unknown offers', async () => {
    const t = setup();
    await t.price();
    const search = await t.service.startSearch(ME, searchDto());
    await expect(
      t.service.quote(ME, 'off_9', search.id),
    ).rejects.toBeInstanceOf(NotFoundException);
    t.db.searches[0].completedAt = new Date(Date.now() - 21 * MINUTE);
    await expect(
      t.service.quote(ME, 'off_1', search.id),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("won't quote from someone else's search", async () => {
    const t = setup();
    await t.price();
    const search = await t.service.startSearch(ME, searchDto());
    await expect(
      t.service.quote(SOMEONE_ELSE, 'off_1', search.id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

// ----------------------------------------------------------------- booking

describe('FlightsService — book', () => {
  it('charges the wallet, sends the booking to LetsFG and waits for the ticket', async () => {
    const t = setup();
    const { quote } = await quoted(t);
    const result = await t.service.book(ME, bookingDto(quote.quoteId));

    expect(result.pending).toBe(true);
    expect(result.booking.status).toBe('TICKETING');
    expect(result.booking.reference).toMatch(/^EF-[A-Z2-9]{6}$/);
    expect(result.booking).toMatchObject({
      payment: 'paid',
      price: { currency: 'USD', total: '210.00', serviceFeePercent: '5' },
    });
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);

    const [[sent]] = t.letsfg.book.mock.calls as [LetsFgBookInput][];
    expect(sent).toMatchObject({
      search_id: 'srch_1',
      offer_id: 'off_1',
      idempotency_key: result.booking.reference,
      want_seat: false,
    });
    expect(sent.passengers[0]).toMatchObject({
      email: 'ada@example.test',
      phone_number: '+2348012345678',
      phone_country: 'NG',
      address_city: 'Lagos',
      passport_issue: '2022-01-10',
      passenger_type: 'adult',
    });

    const stored = row(t, result.booking.reference);
    expect(stored).toMatchObject({
      providerBookingId: 'bk_1',
      airline: 'Air Peace',
      walletChargeId: expect.any(String) as string,
    });
    // D5: no passport or address is kept.
    const text = JSON.stringify(stored);
    expect(text).not.toContain('A01234567');
    expect(text).not.toContain('Marina');
  });

  it('follows the first booking when "Pay" is pressed twice', async () => {
    const t = setup();
    const { quote } = await quoted(t);
    const first = await t.service.book(ME, bookingDto(quote.quoteId));
    const second = await t.service.book(ME, bookingDto(quote.quoteId));
    expect(second.booking.reference).toBe(first.booking.reference);
    expect(t.letsfg.book).toHaveBeenCalledTimes(1);
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);
  });

  it('stops and gives the money back when LetsFG holds more than we quoted', async () => {
    const t = setup();
    t.letsfg.book.mockResolvedValueOnce({
      booking_id: 'bk_1',
      held: { amount: 215, currency: 'USD' },
    });
    const { quote } = await quoted(t);
    const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
    expect(error.getStatus()).toBe(409);
    expect(error.message).toContain('price went up');
    expect(error.message).toContain('Your $210.00 is back in your wallet.');
    expect(t.letsfg.stop).toHaveBeenCalledWith('bk_1');
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS);
    expect(t.db.bookings[0]).toMatchObject({
      status: 'FAILED',
      providerBookingId: 'bk_1',
      refundedAt: expect.any(Date) as Date,
    });
  });

  it.each([
    [
      'missing details',
      new LetsFgRefusedError(400, 'missing_fields', 'x', ['address_postal']),
      422,
      false,
    ],
    [
      'our balance is short',
      new LetsFgRefusedError(402, 'balance_short', 'x'),
      503,
      true,
    ],
    [
      'a stale offer',
      new LetsFgRefusedError(409, 'offer_stale', 'x'),
      409,
      false,
    ],
    [
      'an unknown offer',
      new LetsFgRefusedError(404, 'not_found', 'x'),
      409,
      false,
    ],
  ])(
    'refunds the charge when LetsFG refuses: %s',
    async (_label, refusal, status, attention) => {
      const t = setup();
      t.letsfg.book.mockRejectedValueOnce(refusal);
      const { quote } = await quoted(t);
      const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
      expect(error.getStatus()).toBe(status);
      expect(error.message).toContain('is back in your wallet');
      expect(t.wallet.available(ME)).toBe(BALANCE_CENTS);
      expect(t.db.bookings[0]).toMatchObject({
        status: 'FAILED',
        needsAttention: attention,
        refundedAt: expect.any(Date) as Date,
      });
    },
  );

  it('names the missing details', async () => {
    const t = setup();
    t.letsfg.book.mockRejectedValueOnce(
      new LetsFgRefusedError(400, 'missing_fields', 'x', ['address_postal']),
    );
    const { quote } = await quoted(t);
    const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
    expect(error.message).toContain('address postal');
  });

  it('refuses before LetsFG when the Dollar Account is short', async () => {
    const t = setup({ balanceUsd: 100 });
    const { quote } = await quoted(t);
    const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
    expect(error.getStatus()).toBe(402);
    expect(error.message).toContain('Dollar Account');
    expect(t.letsfg.book).not.toHaveBeenCalled();
    expect(t.db.bookings[0]).toMatchObject({
      status: 'FAILED',
      walletChargeId: null,
    });
  });

  it('refuses without booking when the wallet says no', async () => {
    const t = setup();
    jest
      .spyOn(t.wallet, 'charge')
      .mockRejectedValueOnce(new WalletRefusedError('ACCOUNT_HELD', 'held'));
    const { quote } = await quoted(t);
    const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.message).toContain('Nothing was taken');
    expect(t.letsfg.book).not.toHaveBeenCalled();
    expect(t.db.bookings[0].status).toBe('FAILED');
  });

  it('refuses every booking when no real wallet may be used', async () => {
    const t = setup({ wallet: new UnavailableWalletPayments() });
    const { quote } = await quoted(t);
    const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(t.letsfg.book).not.toHaveBeenCalled();
  });

  it('repeats a charge with no answer under the same key, then carries on', async () => {
    const t = setup();
    const charge = jest
      .spyOn(t.wallet, 'charge')
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('timeout'));
    const { quote } = await quoted(t);
    const result = await t.service.book(ME, bookingDto(quote.quoteId));
    expect(result.booking.status).toBe('TICKETING');
    expect(charge).toHaveBeenCalledTimes(2);
    const [[first], [second]] = charge.mock.calls;
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
    expect(first).toMatchObject({
      clerkUserId: ME,
      currency: 'USD',
      amountMinor: TOTAL_CENTS,
      idempotencyKey: `embassy-flight-${result.booking.reference}`,
    });
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);
  });

  it('never books when the charge outcome stays unknown', async () => {
    const t = setup();
    const charge = jest
      .spyOn(t.wallet, 'charge')
      .mockRejectedValue(new WalletOutcomeUnknownError('timeout'));
    const { quote } = await quoted(t);
    const result = await t.service.book(ME, bookingDto(quote.quoteId));
    expect(result).toMatchObject({
      pending: true,
      booking: { status: 'PENDING_PAYMENT', payment: 'none' },
    });
    expect(charge).toHaveBeenCalledTimes(3);
    expect(t.letsfg.book).not.toHaveBeenCalled();
  });

  it('flags a failed booking whose refund the wallet did not confirm', async () => {
    const t = setup();
    t.letsfg.book.mockRejectedValueOnce(
      new LetsFgRefusedError(409, 'offer_stale', 'x'),
    );
    jest
      .spyOn(t.wallet, 'refund')
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('down'));
    const { quote } = await quoted(t);
    const error = await caught(t.service.book(ME, bookingDto(quote.quoteId)));
    expect(error.message).toContain(
      'Your $210.00 is on its way back to your wallet.',
    );
    expect(t.db.bookings[0]).toMatchObject({
      status: 'FAILED',
      refundedAt: null,
      needsAttention: true,
    });
  });

  it('keeps the money on no answer from LetsFG and repeats the same request later', async () => {
    const t = setup();
    t.letsfg.book.mockRejectedValueOnce(new LetsFgUnavailableError('timeout'));
    const { quote } = await quoted(t);
    const result = await t.service.book(ME, bookingDto(quote.quoteId));
    expect(result.pending).toBe(true);
    expect(result.booking.status).toBe('PAID');
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);

    await t.service.reconcile(Date.now() + 3 * MINUTE);
    expect(t.letsfg.book).toHaveBeenCalledTimes(2);
    const [[first], [again]] = t.letsfg.book.mock.calls as [LetsFgBookInput][];
    expect(again).toEqual(first);
    expect(row(t, result.booking.reference).status).toBe('TICKETING');
  });

  it('refuses an expired quote', async () => {
    const t = setup();
    const { quote } = await quoted(t);
    t.db.quotes[0].expiresAt = new Date(Date.now() - 1_000);
    await expect(
      t.service.book(ME, bookingDto(quote.quoteId)),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS);
  });

  it("won't book someone else's quote", async () => {
    const t = setup();
    const { quote } = await quoted(t);
    await expect(
      t.service.book(SOMEONE_ELSE, bookingDto(quote.quoteId)),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('checks the travellers against the search', () => {
    const child = (extra: Partial<Passenger> = {}) =>
      adult({
        givenName: 'Tobi',
        bornOn: `${day(-6 * 365).slice(0, 4)}-01-01`,
        ...extra,
      });

    it("refuses ages that don't match the search", async () => {
      const t = setup();
      const { quote } = await quoted(t);
      await expect(
        t.service.book(ME, bookingDto(quote.quoteId, [child()])),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('wants an adult first', async () => {
      const t = setup();
      const { quote } = await quoted(t, searchDto({ childAges: [6] }));
      const error = await caught(
        t.service.book(ME, bookingDto(quote.quoteId, [child(), adult()])),
      );
      expect(error).toBeInstanceOf(UnprocessableEntityException);
      expect(error.message).toContain('adult first');
      await expect(
        t.service.book(ME, bookingDto(quote.quoteId, [adult(), child()])),
      ).resolves.toMatchObject({ pending: true });
    });

    it('refuses a passport that runs out before the trip ends', async () => {
      const t = setup();
      const { quote } = await quoted(t);
      const error = await caught(
        t.service.book(
          ME,
          bookingDto(quote.quoteId, [
            adult({
              passport: { ...adult().passport, expiresOn: day(10) },
            }),
          ]),
        ),
      );
      expect(error.message).toContain('passport expires');
    });

    it('refuses an infant who turns 2 during the trip', async () => {
      const t = setup();
      const { quote } = await quoted(t, searchDto({ infants: 1 }));
      // Two years old on the day after departure.
      const bornOn = `${Number(day(31).slice(0, 4)) - 2}${day(31).slice(4)}`;
      t.db.quotes[0].offer = {
        ...(t.db.quotes[0].offer as Row),
        slices: [
          {
            ...(t.db.quotes[0].offer as { slices: Row[] }).slices[0],
            arriveAt: `${day(32)}T10:00:00`,
          },
        ],
      };
      const error = await caught(
        t.service.book(
          ME,
          bookingDto(quote.quoteId, [
            adult(),
            adult({ givenName: 'Baby', bornOn }),
          ]),
        ),
      );
      expect(error.message).toContain('turns 2');
    });
  });
});

// -------------------------------------------------------------- reconciler

describe('FlightsService — reconcile', () => {
  const later = (minutes = 0.5) => Date.now() + minutes * MINUTE;

  it('confirms a ticket and emails the traveller, keeping the charge', async () => {
    const t = setup();
    const reference = await booked(t);
    t.letsfg.booking.mockResolvedValueOnce({
      state: 'completed',
      pnr: 'PNR123',
      charged_amount: 199.5,
    });
    const result = await t.service.reconcile(later());
    expect(result.settled).toBe(1);
    expect(row(t, reference)).toMatchObject({
      status: 'CONFIRMED',
      bookingReference: 'PNR123',
      needsAttention: false,
    });
    expect((row(t, reference).chargedAmount as Prisma.Decimal).toFixed(2)).toBe(
      '199.50',
    );
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);
    expect(
      await t.wallet.status({
        clerkUserId: ME,
        chargeId: row(t, reference).walletChargeId as string,
      }),
    ).toBe('succeeded');
    expect(t.mail.sendFlightBookedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'ada@example.test',
        pnr: 'PNR123',
        reference,
        totalPaid: '$210.00',
        aboutNaira: 'about ₦336,000',
      }),
    );
  });

  it('gives the money back when the airline fails, and says so', async () => {
    const t = setup();
    const reference = await booked(t);
    t.letsfg.booking.mockResolvedValueOnce({ state: 'failed' });
    await t.service.reconcile(later());
    expect(row(t, reference)).toMatchObject({
      status: 'FAILED',
      refundedAt: expect.any(Date) as Date,
    });
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS);
    expect(t.mail.sendFlightNotBookedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        reference,
        reason: "The airline couldn't issue this ticket.",
        moneyLine: 'Your $210.00 is back in your wallet.',
      }),
    );
  });

  it('declines a price change and reports it when the booking ends', async () => {
    const t = setup();
    const reference = await booked(t);
    t.letsfg.booking.mockResolvedValueOnce({
      state: 'booking_in_progress',
      question: { kind: 'price_change', round: 1 },
    });
    await t.service.reconcile(later());
    expect(t.letsfg.answer).toHaveBeenCalledWith('bk_1', {
      round: 1,
      skip: true,
    });
    expect(row(t, reference).status).toBe('TICKETING');

    t.letsfg.booking.mockResolvedValueOnce({ state: 'failed' });
    await t.service.reconcile(later(1));
    expect(row(t, reference)).toMatchObject({
      status: 'FAILED',
      failureReason: expect.stringContaining('price went up') as string,
    });
  });

  it('flags a booking LetsFG hands to a person, keeping the money', async () => {
    const t = setup();
    const reference = await booked(t);
    t.letsfg.booking.mockResolvedValueOnce({ state: 'needs_attention' });
    const result = await t.service.reconcile(later());
    expect(result.flagged).toBe(1);
    expect(row(t, reference)).toMatchObject({
      status: 'TICKETING',
      needsAttention: true,
    });
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);
  });

  it('flags a booking still not ticketed after 30 minutes', async () => {
    const t = setup();
    const reference = await booked(t);
    t.letsfg.booking.mockResolvedValue({ state: 'booking_in_progress' });
    await t.service.reconcile(later());
    expect(row(t, reference).needsAttention).toBe(false);
    await t.service.reconcile(later(31));
    expect(row(t, reference).needsAttention).toBe(true);
  });

  it('keeps retrying a refund the wallet has not confirmed', async () => {
    const t = setup();
    const reference = await booked(t);
    jest
      .spyOn(t.wallet, 'refund')
      // Once when the booking fails, once from the sweep in the same run.
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('down'))
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('down'));
    t.letsfg.booking.mockResolvedValueOnce({ state: 'failed' });
    await t.service.reconcile(later());
    expect(row(t, reference)).toMatchObject({
      status: 'FAILED',
      refundedAt: null,
      needsAttention: true,
    });
    expect((await t.service.getMine(ME, reference)).payment).toBe('refunding');
    expect(t.mail.sendFlightNotBookedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        moneyLine: 'Your $210.00 is on its way back to your wallet.',
      }),
    );

    await t.service.reconcile(later(1));
    expect(row(t, reference).refundedAt).toEqual(expect.any(Date));
    expect((await t.service.getMine(ME, reference)).payment).toBe('refunded');
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS);
  });

  it('settles a charge that got no answer: money back, never booked', async () => {
    const t = setup();
    const charge = jest
      .spyOn(t.wallet, 'charge')
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('x'))
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('x'))
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('x'));
    const { quote } = await quoted(t);
    const { booking } = await t.service.book(ME, bookingDto(quote.quoteId));
    expect(booking.status).toBe('PENDING_PAYMENT');
    expect(await t.service.listMine(ME)).toHaveLength(1);

    // Too soon: the booking request might still be charging.
    await t.service.reconcile(later(1));
    expect(row(t, booking.reference).status).toBe('PENDING_PAYMENT');

    // The replay reaches the wallet, which charges: given straight back.
    const result = await t.service.reconcile(later(3));
    expect(result.settled).toBe(1);
    expect(charge).toHaveBeenCalledTimes(4);
    expect(row(t, booking.reference)).toMatchObject({
      status: 'FAILED',
      walletChargeId: expect.any(String) as string,
      refundedAt: expect.any(Date) as Date,
    });
    expect(t.wallet.available(ME)).toBe(BALANCE_CENTS);
    expect(t.letsfg.book).not.toHaveBeenCalled();
    expect(t.mail.sendFlightNotBookedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        moneyLine: 'Your $210.00 is back in your wallet.',
      }),
    );
  });

  it('fails a payment the wallet refuses on replay, with nothing taken', async () => {
    const t = setup();
    jest
      .spyOn(t.wallet, 'charge')
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('x'))
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('x'))
      .mockRejectedValueOnce(new WalletOutcomeUnknownError('x'))
      .mockResolvedValueOnce({ insufficientFunds: true });
    const { quote } = await quoted(t);
    const { booking } = await t.service.book(ME, bookingDto(quote.quoteId));
    await t.service.reconcile(later(3));
    expect(row(t, booking.reference)).toMatchObject({
      status: 'FAILED',
      walletChargeId: null,
    });
    expect(t.mail.sendFlightNotBookedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        moneyLine: 'Nothing was taken from your wallet.',
      }),
    );
  });

  it('flags a charge the wallet still cannot answer after 30 minutes', async () => {
    const t = setup();
    jest
      .spyOn(t.wallet, 'charge')
      .mockRejectedValue(new WalletOutcomeUnknownError('x'));
    const { quote } = await quoted(t);
    const { booking } = await t.service.book(ME, bookingDto(quote.quoteId));
    await t.service.reconcile(later(3));
    expect(row(t, booking.reference).needsAttention).toBe(false);
    const result = await t.service.reconcile(later(31));
    expect(result.flagged).toBe(1);
    expect(row(t, booking.reference)).toMatchObject({
      status: 'PENDING_PAYMENT',
      needsAttention: true,
    });
  });

  it('flags, never rebooks, an unanswered booking after a restart', async () => {
    const db = fakePrisma();
    const wallet = new TestWalletPayments(BALANCE_CENTS, false);
    const before = setup({ db, wallet });
    before.letsfg.book.mockRejectedValueOnce(new LetsFgUnavailableError('x'));
    const { quote } = await quoted(before);
    const { booking } = await before.service.book(
      ME,
      bookingDto(quote.quoteId),
    );

    // A new process: the in-memory request (and its passports) is gone.
    const after = setup({ db, wallet });
    await after.service.reconcile(later(3));
    expect(after.letsfg.book).not.toHaveBeenCalled();
    expect(row(after, booking.reference).needsAttention).toBe(false);

    const result = await after.service.reconcile(later(31));
    expect(result.flagged).toBe(1);
    expect(row(after, booking.reference)).toMatchObject({
      status: 'PAID',
      needsAttention: true,
    });
    expect(wallet.available(ME)).toBe(BALANCE_CENTS - TOTAL_CENTS);
  });
});

// -------------------------------------------------------------- my flights

describe('FlightsService — my flights', () => {
  it('checks a ticketing booking when its owner opens it', async () => {
    const t = setup();
    const reference = await booked(t);
    t.letsfg.booking.mockResolvedValue({ state: 'booking_in_progress' });

    await t.service.getMine(ME, reference);
    expect(t.letsfg.booking).not.toHaveBeenCalled(); // checked moments ago

    row(t, reference).lastCheckedAt = new Date(Date.now() - 16_000);
    const view = await t.service.getMine(ME, reference);
    expect(t.letsfg.booking).toHaveBeenCalledWith('bk_1');
    expect(view.status).toBe('TICKETING');
  });

  it("answers someone else's booking like a missing one", async () => {
    const t = setup();
    const reference = await booked(t);
    await expect(
      t.service.getMine(SOMEONE_ELSE, reference),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await t.service.listMine(SOMEONE_ELSE)).toEqual([]);
    expect(await t.service.listMine(ME)).toHaveLength(1);
  });
});

// ------------------------------------------------------------------- admin

describe('FlightsService — admin', () => {
  it('filters bookings that need a person', async () => {
    const t = setup();
    const reference = await booked(t);
    expect(await t.service.adminList({ attention: true })).toEqual([]);
    row(t, reference).needsAttention = true;
    const [flagged] = await t.service.adminList({ attention: true });
    expect(flagged).toMatchObject({
      reference,
      providerBookingId: 'bk_1',
      needsAttention: true,
    });
  });

  it('shows our LetsFG account at a glance', async () => {
    const t = setup();
    t.letsfg.account.mockResolvedValueOnce({
      payment: { connected: false, setup: { chosen: 'balance' } },
      developer_api: {
        api_access_enabled: true,
        balance_cents: 500,
        flight_search: { searches_remaining: 199 },
      },
    });
    expect(await t.service.provider()).toEqual({
      mode: 'sandbox',
      wallet: 'test',
      reachable: true,
      paymentSetup: 'balance',
      paymentReady: true,
      balanceUsd: '5.00',
      searchesRemaining: 199,
    });
    t.letsfg.account.mockRejectedValueOnce(new LetsFgUnavailableError('x'));
    expect(await t.service.provider()).toMatchObject({
      reachable: false,
      paymentReady: false,
    });
  });
});

describe('FlightPricingService', () => {
  it('keeps every change, newest first', async () => {
    const t = setup();
    expect(await t.pricing.overview()).toEqual({ current: null, history: [] });
    await t.price(1500, 5);
    await t.price(1620.25, 7.5);
    await t.price(null, 6);
    const overview = await t.pricing.overview();
    expect(overview.current).toMatchObject({
      usdRate: null,
      serviceFeePercent: '6',
      setByEmail: 'manager@example.test',
    });
    expect(overview.history.map((p) => p.usdRate)).toEqual([
      null,
      '1620.25',
      '1500',
    ]);
  });
});
