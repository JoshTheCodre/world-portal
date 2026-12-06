import { Logger } from '@nestjs/common';

import {
  type WalletCurrency,
  WalletOutcomeUnknownError,
  type WalletPayments,
  WalletRefusedError,
} from './wallet-payments';

/** A wallet that hangs would hold the customer's "Pay" open forever. */
const WALLET_TIMEOUT_MS = 15_000;

type WalletBody = Record<string, unknown> & {
  ok?: boolean;
  code?: string;
  error?: string;
};

/**
 * The WorldStreet wallet service (ADR 0018 Appendix A), called
 * server-to-server with E-Embassy's platform token — the same calls the
 * academy and the prediction market make. The token can act for any user's
 * wallet, which is why it lives only here.
 */
export class WorldStreetWalletPayments implements WalletPayments {
  readonly kind = 'worldstreet' as const;
  readonly currencies: readonly WalletCurrency[] = ['USD'];
  private readonly logger = new Logger(WorldStreetWalletPayments.name);

  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  /**
   * One call. `{ ok: true }` is success; the wallet's own 4xx refusal is
   * definite; anything else leaves the outcome unknown.
   */
  private async call(
    method: 'GET' | 'POST',
    path: string,
    opts: { body?: Record<string, unknown>; idempotencyKey?: string } = {},
  ): Promise<WalletBody> {
    let status: number;
    let json: WalletBody | null;
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Wallet-Service-Token': this.token,
          ...(opts.idempotencyKey
            ? { 'Idempotency-Key': opts.idempotencyKey }
            : {}),
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(WALLET_TIMEOUT_MS),
      });
      status = res.status;
      json = (await res.json().catch(() => null)) as WalletBody | null;
    } catch {
      this.logger.warn(`Wallet ${method} ${this.label(path)}: no answer`);
      throw new WalletOutcomeUnknownError('The wallet did not answer.');
    }
    if (json?.ok === true) return json;
    if (json && status >= 400 && status < 500) {
      const code = typeof json.code === 'string' ? json.code : String(status);
      this.logger.warn(`Wallet ${method} ${this.label(path)}: refused ${code}`);
      throw new WalletRefusedError(
        code,
        typeof json.error === 'string' ? json.error : 'The wallet said no.',
      );
    }
    this.logger.warn(
      `Wallet ${method} ${this.label(path)}: answered ${status}`,
    );
    throw new WalletOutcomeUnknownError(`The wallet answered ${status}.`);
  }

  /** The path without the user id, for logs. */
  private label(path: string): string {
    return path.replace(/^\/v1\/wallet\/[^/]+/, '/v1/wallet/:user');
  }

  private userPath(clerkUserId: string): string {
    return `/v1/wallet/${encodeURIComponent(clerkUserId)}`;
  }

  async charge(input: {
    clerkUserId: string;
    currency: WalletCurrency;
    amountMinor: number;
    description: string;
    reference: string;
    idempotencyKey: string;
  }): Promise<{ chargeId: string } | { insufficientFunds: true }> {
    let body: WalletBody;
    try {
      body = await this.call(
        'POST',
        `${this.userPath(input.clerkUserId)}/charges`,
        {
          idempotencyKey: input.idempotencyKey,
          body: {
            amountMinor: input.amountMinor,
            currency: input.currency,
            description: input.description,
            metadata: { kind: 'flight', reference: input.reference },
          },
        },
      );
    } catch (error) {
      if (
        error instanceof WalletRefusedError &&
        (error.code === 'INSUFFICIENT_BALANCE' ||
          /insufficient/i.test(error.message))
      ) {
        return { insufficientFunds: true };
      }
      throw error;
    }
    const charge = body.charge as { id?: unknown } | undefined;
    if (typeof charge?.id !== 'string' || !charge.id) {
      // It said yes but gave no id: we can't tell which charge it was.
      throw new WalletOutcomeUnknownError('The wallet returned no charge id.');
    }
    return { chargeId: charge.id };
  }

  async refund(input: {
    clerkUserId: string;
    chargeId: string;
    reason: string;
    idempotencyKey: string;
  }): Promise<void> {
    await this.call(
      'POST',
      `${this.userPath(input.clerkUserId)}/charges/${encodeURIComponent(input.chargeId)}/refund`,
      { idempotencyKey: input.idempotencyKey, body: { reason: input.reason } },
    );
  }

  async status(input: {
    clerkUserId: string;
    chargeId: string;
  }): Promise<'succeeded' | 'refunded' | 'unknown'> {
    try {
      const body = await this.call(
        'GET',
        `${this.userPath(input.clerkUserId)}/charges/${encodeURIComponent(input.chargeId)}`,
      );
      const status = (body.charge as { status?: unknown } | undefined)?.status;
      return status === 'succeeded' || status === 'refunded'
        ? status
        : 'unknown';
    } catch {
      return 'unknown';
    }
  }
}

/** Used when no wallet may be used (live LetsFG without the real wallet). */
export class UnavailableWalletPayments implements WalletPayments {
  readonly kind = 'unavailable' as const;
  readonly currencies: readonly WalletCurrency[] = [];

  charge(): Promise<never> {
    return Promise.reject(
      new WalletRefusedError(
        'NOT_CONFIGURED',
        'Wallet payments are not set up.',
      ),
    );
  }

  refund(): Promise<never> {
    return Promise.reject(
      new WalletRefusedError(
        'NOT_CONFIGURED',
        'Wallet payments are not set up.',
      ),
    );
  }

  status(): Promise<'unknown'> {
    return Promise.resolve('unknown');
  }
}
