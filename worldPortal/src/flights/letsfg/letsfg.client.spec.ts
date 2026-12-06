import type { FlightsConfig } from '../flights.config';
import {
  LetsFgClient,
  LetsFgRefusedError,
  LetsFgUnavailableError,
} from './letsfg.client';
import type { LetsFgBookInput } from './letsfg.types';

const BASE = 'https://letsfg.example.test/api/v1';

function client(mode: 'sandbox' | 'live' = 'sandbox') {
  const config = {
    letsfgMode: mode,
    letsfgBaseUrl: BASE,
    letsfgApiKey: () => 'k_test_secret',
    sandboxScenario: 'seller_failed',
    sandboxSpeed: 'fast',
  } as unknown as FlightsConfig;
  return new LetsFgClient(config);
}

function answer(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

const bookInput: LetsFgBookInput = {
  search_id: 'srch_1',
  offer_id: 'off_1',
  passengers: [],
  contact_email: 'ada@example.test',
  idempotency_key: 'EF-ABC234',
  want_seat: false,
};

describe('LetsFgClient', () => {
  let fetchMock: jest.SpyInstance;
  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });
  afterEach(() => {
    fetchMock.mockRestore();
  });

  const lastCall = () => {
    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    return {
      url,
      method: init.method,
      headers: init.headers as Record<string, string>,
      body: init.body
        ? (JSON.parse(init.body as string) as unknown)
        : undefined,
    };
  };

  it('sends the key in X-API-Key and nowhere else', async () => {
    fetchMock.mockReturnValue(answer(200, { offers: [] }));
    await client('live').results('srch_1');
    const call = lastCall();
    expect(call.headers['X-API-Key']).toBe('k_test_secret');
    expect(call.url).not.toContain('k_test_secret');
    expect(call.url).toBe(`${BASE}/flights/results/srch_1`);
  });

  it('starts a live search in the background', async () => {
    fetchMock.mockReturnValue(
      answer(200, { search_id: 's1', status: 'pending' }),
    );
    const started = await client('live').startSearch({
      origin: 'LOS',
      destination: 'ABV',
      date_from: '2027-02-10',
      adults: 1,
      children: 0,
      infants: 0,
      currency: 'USD',
      limit: 50,
    });
    expect(started).toEqual({ searchId: 's1', results: null });
    expect(lastCall().url).toBe(`${BASE}/flights/search/async`);
    expect(lastCall().method).toBe('POST');
  });

  it('answers a sandbox search at once, marked complete', async () => {
    fetchMock.mockReturnValue(
      answer(200, { search_id: 'sb1', offers: [{ id: 'o1' }] }),
    );
    const started = await client().startSearch({
      origin: 'LOS',
      destination: 'LHR',
      date_from: '2027-02-10',
      adults: 1,
      children: 0,
      infants: 0,
      currency: 'USD',
      limit: 50,
    });
    expect(lastCall().url).toBe(`${BASE}/sandbox/flights/search`);
    expect(started.searchId).toBe('sb1');
    expect(started.results?.status).toBe('complete');
  });

  it('adds the sandbox scenario to a sandbox booking only', async () => {
    fetchMock.mockReturnValue(answer(202, { booking_id: 'b1' }));
    await client().book(bookInput);
    expect(lastCall().url).toBe(`${BASE}/sandbox/flights/book`);
    expect(lastCall().body).toMatchObject({
      idempotency_key: 'EF-ABC234',
      sandbox: { scenario: 'seller_failed', speed: 'fast' },
    });

    await client('live').book(bookInput);
    expect(lastCall().url).toBe(`${BASE}/flights/book`);
    expect(lastCall().body).not.toHaveProperty('sandbox');
  });

  it('declines a question with skip and stops on the right paths', async () => {
    fetchMock.mockImplementation(() => answer(200, {}));
    const c = client('live');
    await c.answer('b 1', { round: 2, skip: true });
    expect(lastCall().url).toBe(`${BASE}/flights/bookings/b%201/answer`);
    expect(lastCall().body).toEqual({ round: 2, skip: true });
    await c.stop('b1');
    expect(lastCall().url).toBe(`${BASE}/flights/bookings/b1/stop`);
    await c.booking('b1');
    expect(lastCall().url).toBe(`${BASE}/flights/bookings/b1`);
    expect(lastCall().method).toBe('GET');
  });

  it('turns a 4xx into a final refusal, flat or nested', async () => {
    fetchMock.mockReturnValueOnce(
      answer(400, {
        error: 'missing_fields',
        message: 'Missing',
        missing_fields: ['address_city'],
      }),
    );
    const flat = await client()
      .book(bookInput)
      .catch((e: unknown) => e);
    expect(flat).toBeInstanceOf(LetsFgRefusedError);
    expect(flat).toMatchObject({
      status: 400,
      code: 'missing_fields',
      missingFields: ['address_city'],
    });

    fetchMock.mockReturnValueOnce(
      answer(402, {
        detail: { error: 'balance_short', message: 'Top up' },
      }),
    );
    const nested = await client()
      .book(bookInput)
      .catch((e: unknown) => e);
    expect(nested).toMatchObject({ status: 402, code: 'balance_short' });
  });

  it('treats 5xx, 429 and network failures as "we don\'t know"', async () => {
    fetchMock.mockReturnValueOnce(answer(503, { error: 'down' }));
    await expect(client().book(bookInput)).rejects.toBeInstanceOf(
      LetsFgUnavailableError,
    );
    fetchMock.mockReturnValueOnce(answer(429, { error: 'slow_down' }));
    await expect(client().book(bookInput)).rejects.toBeInstanceOf(
      LetsFgUnavailableError,
    );
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(client().book(bookInput)).rejects.toBeInstanceOf(
      LetsFgUnavailableError,
    );
  });

  it('skips the location lookup in the sandbox', async () => {
    expect(await client().locations('Lagos')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockReturnValue(answer(200, { results: [{ iata: 'LOS' }] }));
    expect(await client('live').locations('Lagos')).toEqual([{ iata: 'LOS' }]);
    expect(lastCall().url).toBe(`${BASE}/flights/locations/Lagos`);
  });

  it('reads the account from /agents/me', async () => {
    fetchMock.mockReturnValue(answer(200, { access_granted: true }));
    await client().account();
    expect(lastCall().url).toBe(`${BASE}/agents/me`);
  });
});
