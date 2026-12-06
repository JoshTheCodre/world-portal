import { randomUUID } from 'node:crypto';

import {
  type WalletCurrency,
  type WalletPayments,
  WalletRefusedError,
} from './wallet-payments';

type Charge = {
  clerkUserId: string;
  amountMinor: number;
  state: 'succeeded' | 'refunded';
};

/**
 * A pretend Dollar Account for development and tests (ADR 0018 §4.11):
 * every user starts with the same balance, held in memory, so the whole
 * booking flow runs against the LetsFG sandbox with nothing real charged.
 * It refuses to exist in production.
 *
 * Kept in memory rather than the database on purpose: it is a stand-in that
 * must leave no trace in the real schema. A restart forgets it, and the
 * reconciler then sees any charge as unknown — fine for a test setup.
 */
export class TestWalletPayments implements WalletPayments {
  readonly kind = 'test' as const;
  readonly currencies: readonly WalletCurrency[] = ['USD'];

  private readonly charges = new Map<string, Charge>();
  private readonly byKey = new Map<string, string>();

  constructor(
    private readonly startingBalanceMinor: number,
    isProduction: boolean,
  ) {
    if (isProduction) {
      throw new Error('The test wallet cannot be used in production.');
    }
  }

  /** What the user could still spend: balance − charges not refunded. */
  available(clerkUserId: string): number {
    let spent = 0;
    for (const charge of this.charges.values()) {
      if (charge.clerkUserId === clerkUserId && charge.state === 'succeeded')
        spent += charge.amountMinor;
    }
    return this.startingBalanceMinor - spent;
  }

  charge(input: {
    clerkUserId: string;
    currency: WalletCurrency;
    amountMinor: number;
    idempotencyKey: string;
  }): Promise<{ chargeId: string } | { insufficientFunds: true }> {
    const seen = this.byKey.get(input.idempotencyKey);
    if (seen) return Promise.resolve({ chargeId: seen });
    if (!this.currencies.includes(input.currency)) {
      return Promise.reject(
        new WalletRefusedError('UNSUPPORTED_CURRENCY', 'Dollars only.'),
      );
    }
    if (input.amountMinor > this.available(input.clerkUserId)) {
      return Promise.resolve({ insufficientFunds: true });
    }
    const chargeId = `test_charge_${randomUUID()}`;
    this.charges.set(chargeId, {
      clerkUserId: input.clerkUserId,
      amountMinor: input.amountMinor,
      state: 'succeeded',
    });
    this.byKey.set(input.idempotencyKey, chargeId);
    return Promise.resolve({ chargeId });
  }

  refund(input: { clerkUserId: string; chargeId: string }): Promise<void> {
    const charge = this.charges.get(input.chargeId);
    if (!charge || charge.clerkUserId !== input.clerkUserId) {
      return Promise.reject(
        new WalletRefusedError('CHARGE_NOT_FOUND', 'No such charge.'),
      );
    }
    charge.state = 'refunded';
    return Promise.resolve();
  }

  status(input: {
    clerkUserId: string;
    chargeId: string;
  }): Promise<'succeeded' | 'refunded' | 'unknown'> {
    const charge = this.charges.get(input.chargeId);
    return Promise.resolve(
      charge && charge.clerkUserId === input.clerkUserId
        ? charge.state
        : 'unknown',
    );
  }
}
