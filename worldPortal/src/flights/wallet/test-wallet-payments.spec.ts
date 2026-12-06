import { TestWalletPayments } from './test-wallet-payments';
import { WalletRefusedError } from './wallet-payments';

const user = 'user_a';

const charge = (amountMinor: number, idempotencyKey = 'k1') => ({
  clerkUserId: user,
  currency: 'USD' as const,
  amountMinor,
  idempotencyKey,
});

describe('TestWalletPayments (the pretend Dollar Account)', () => {
  it('cannot exist in production', () => {
    expect(() => new TestWalletPayments(100, true)).toThrow('production');
  });

  it('charges and refunds against one balance', async () => {
    const wallet = new TestWalletPayments(10_000, false);
    const result = await wallet.charge(charge(6_000));
    if (!('chargeId' in result)) throw new Error('expected a charge');
    expect(wallet.available(user)).toBe(4_000);
    expect(
      await wallet.status({ clerkUserId: user, chargeId: result.chargeId }),
    ).toBe('succeeded');

    await wallet.refund({ clerkUserId: user, chargeId: result.chargeId });
    expect(wallet.available(user)).toBe(10_000);
    expect(
      await wallet.status({ clerkUserId: user, chargeId: result.chargeId }),
    ).toBe('refunded');

    // A second refund changes nothing.
    await wallet.refund({ clerkUserId: user, chargeId: result.chargeId });
    expect(wallet.available(user)).toBe(10_000);
  });

  it('refuses a charge larger than what is left', async () => {
    const wallet = new TestWalletPayments(1_000, false);
    await expect(wallet.charge(charge(1_001))).resolves.toEqual({
      insufficientFunds: true,
    });
  });

  it('gives the same charge back for a repeated idempotency key', async () => {
    const wallet = new TestWalletPayments(10_000, false);
    const a = await wallet.charge(charge(3_000, 'same'));
    const b = await wallet.charge(charge(3_000, 'same'));
    expect(a).toEqual(b);
    expect(wallet.available(user)).toBe(7_000);
  });

  it('charges dollars only', async () => {
    const wallet = new TestWalletPayments(10_000, false);
    await expect(
      wallet.charge({ ...charge(100), currency: 'NGN' }),
    ).rejects.toBeInstanceOf(WalletRefusedError);
  });

  it("won't refund or show another user's charge", async () => {
    const wallet = new TestWalletPayments(10_000, false);
    const result = await wallet.charge(charge(100));
    if (!('chargeId' in result)) throw new Error('expected a charge');
    await expect(
      wallet.refund({ clerkUserId: 'user_b', chargeId: result.chargeId }),
    ).rejects.toBeInstanceOf(WalletRefusedError);
    expect(
      await wallet.status({ clerkUserId: 'user_b', chargeId: result.chargeId }),
    ).toBe('unknown');
  });
});
