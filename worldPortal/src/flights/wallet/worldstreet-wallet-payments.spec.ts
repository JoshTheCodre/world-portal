import {
  WalletOutcomeUnknownError,
  WalletRefusedError,
} from './wallet-payments';
import {
  UnavailableWalletPayments,
  WorldStreetWalletPayments,
} from './worldstreet-wallet-payments';

const BASE = 'https://wallet.example.test';
const TOKEN = 'svc-token';

type Call = { url: string; init: RequestInit };

function wallet() {
  return new WorldStreetWalletPayments(BASE, TOKEN);
}

/** Answers every fetch with `status` and `body`, and records the calls. */
function answer(status: number, body: unknown): Call[] {
  const calls: Call[] = [];
  jest
    .spyOn(global, 'fetch')
    .mockImplementation((url: string | URL | Request, init?: RequestInit) => {
      const href =
        typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
      calls.push({ url: href, init: init ?? {} });
      return Promise.resolve(
        new Response(typeof body === 'string' ? body : JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
  return calls;
}

const charge = {
  clerkUserId: 'user_123',
  currency: 'USD' as const,
  amountMinor: 21_000,
  description: 'E-Embassy flight EF-ABC234 (LOS → LHR)',
  reference: 'EF-ABC234',
  idempotencyKey: 'embassy-flight-EF-ABC234',
};

const headers = (call: Call) => call.init.headers as Record<string, string>;

describe('WorldStreetWalletPayments (ADR 0018 Appendix A)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('charges the Dollar Account with the platform token and the key', async () => {
    const calls = answer(201, { ok: true, charge: { id: 'chg_1' } });
    await expect(wallet().charge(charge)).resolves.toEqual({
      chargeId: 'chg_1',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${BASE}/v1/wallet/user_123/charges`);
    expect(calls[0].init.method).toBe('POST');
    expect(headers(calls[0])).toMatchObject({
      'X-Wallet-Service-Token': TOKEN,
      'Idempotency-Key': 'embassy-flight-EF-ABC234',
    });
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      amountMinor: 21_000,
      currency: 'USD',
      description: 'E-Embassy flight EF-ABC234 (LOS → LHR)',
      metadata: { kind: 'flight', reference: 'EF-ABC234' },
    });
  });

  it('reads INSUFFICIENT_BALANCE, or a message saying so, as not enough money', async () => {
    answer(409, {
      ok: false,
      code: 'INSUFFICIENT_BALANCE',
      error: 'Not enough',
    });
    await expect(wallet().charge(charge)).resolves.toEqual({
      insufficientFunds: true,
    });
    jest.restoreAllMocks();
    answer(400, { ok: false, code: 'X', error: 'Insufficient funds' });
    await expect(wallet().charge(charge)).resolves.toEqual({
      insufficientFunds: true,
    });
  });

  it("treats the wallet's own 4xx as a definite no", async () => {
    answer(403, { ok: false, code: 'ACCOUNT_HELD', error: 'Account held' });
    const error = (await wallet()
      .charge(charge)
      .catch((e: unknown) => e)) as WalletRefusedError;
    expect(error).toBeInstanceOf(WalletRefusedError);
    expect(error.code).toBe('ACCOUNT_HELD');
  });

  it.each([
    ['a 5xx', 502, { ok: false, code: 'UPSTREAM', error: 'x' }],
    ['a body that is not the wallet’s', 404, '<html>Not found</html>'],
    ['a yes without a charge id', 201, { ok: true }],
  ])('leaves the outcome unknown on %s', async (_label, status, body) => {
    answer(status, body);
    await expect(wallet().charge(charge)).rejects.toBeInstanceOf(
      WalletOutcomeUnknownError,
    );
  });

  it('leaves the outcome unknown when nothing answers', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('timeout'));
    await expect(wallet().charge(charge)).rejects.toBeInstanceOf(
      WalletOutcomeUnknownError,
    );
  });

  it('refunds a charge in full under its own key', async () => {
    const calls = answer(200, { ok: true, charge: { id: 'chg_1' } });
    await wallet().refund({
      clerkUserId: 'user_123',
      chargeId: 'chg_1',
      reason: 'not booked',
      idempotencyKey: 'embassy-flight-EF-ABC234-refund',
    });
    expect(calls[0].url).toBe(
      `${BASE}/v1/wallet/user_123/charges/chg_1/refund`,
    );
    expect(headers(calls[0])['Idempotency-Key']).toBe(
      'embassy-flight-EF-ABC234-refund',
    );
    expect(JSON.parse(calls[0].init.body as string)).toEqual({
      reason: 'not booked',
    });
  });

  it('reads a charge status, unknown when unclear', async () => {
    answer(200, { ok: true, charge: { id: 'chg_1', status: 'refunded' } });
    await expect(
      wallet().status({ clerkUserId: 'user_123', chargeId: 'chg_1' }),
    ).resolves.toBe('refunded');
    jest.restoreAllMocks();
    answer(500, {});
    await expect(
      wallet().status({ clerkUserId: 'user_123', chargeId: 'chg_1' }),
    ).resolves.toBe('unknown');
  });

  it('puts user ids in the path safely', async () => {
    const calls = answer(201, { ok: true, charge: { id: 'chg_1' } });
    await wallet().charge({ ...charge, clerkUserId: 'user/../x' });
    expect(calls[0].url).toBe(`${BASE}/v1/wallet/user%2F..%2Fx/charges`);
  });
});

describe('UnavailableWalletPayments', () => {
  it('refuses every payment definitely', async () => {
    const wallet = new UnavailableWalletPayments();
    expect(wallet.currencies).toEqual([]);
    await expect(wallet.charge()).rejects.toBeInstanceOf(WalletRefusedError);
    await expect(wallet.refund()).rejects.toBeInstanceOf(WalletRefusedError);
    await expect(wallet.status()).resolves.toBe('unknown');
  });
});
