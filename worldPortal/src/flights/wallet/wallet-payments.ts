/**
 * How E-Embassy takes money from a customer's WorldStreet wallet (ADR 0018
 * §4.11): an instant charge, and a full refund when the booking can't be
 * ticketed. Amounts are integer minor units (cents for USD). Every write
 * carries an idempotency key, so a retry never charges or refunds twice.
 */
export type WalletCurrency = 'USD' | 'NGN';

export interface WalletPayments {
  /** Which implementation answered — shown to staff, never to customers. */
  readonly kind: 'worldstreet' | 'test' | 'unavailable';
  /** What this wallet can charge. ['USD'] today (D7). */
  readonly currencies: readonly WalletCurrency[];

  charge(input: {
    clerkUserId: string;
    currency: WalletCurrency;
    amountMinor: number;
    description: string;
    reference: string;
    idempotencyKey: string;
  }): Promise<{ chargeId: string } | { insufficientFunds: true }>;

  /** Gives a charge back in full. A replay is a no-op. */
  refund(input: {
    clerkUserId: string;
    chargeId: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<void>;

  status(input: {
    clerkUserId: string;
    chargeId: string;
  }): Promise<'succeeded' | 'refunded' | 'unknown'>;
}

/** The wallet answered and said no: nothing happened on its side. */
export class WalletRefusedError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WalletRefusedError';
  }
}

/**
 * No usable answer (timeout, network, 5xx, a body that isn't the wallet's):
 * the money may or may not have moved, so nobody may act as if it didn't.
 */
export class WalletOutcomeUnknownError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WalletOutcomeUnknownError';
  }
}

export const WALLET_PAYMENTS = Symbol('WALLET_PAYMENTS');
