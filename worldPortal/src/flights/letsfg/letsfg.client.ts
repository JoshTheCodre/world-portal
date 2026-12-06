import { Injectable, Logger } from '@nestjs/common';

import { FlightsConfig } from '../flights.config';
import type {
  LetsFgAccount,
  LetsFgBookAccepted,
  LetsFgBooking,
  LetsFgBookInput,
  LetsFgErrorBody,
  LetsFgLocation,
  LetsFgResults,
  LetsFgSearchInput,
  LetsFgSearchStarted,
} from './letsfg.types';

/**
 * LetsFG said no, and that answer is final for this request: a 4xx with a
 * reason (missing details, balance short, fare gone). Nothing was charged;
 * the booking flow releases the wallet hold on these.
 */
export class LetsFgRefusedError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly missingFields: string[] = [],
  ) {
    super(message);
    this.name = 'LetsFgRefusedError';
  }
}

/**
 * We don't know what happened: a timeout, a network failure, a 5xx, a 429.
 * A booking in this state keeps its wallet hold and goes to the reconciler,
 * which asks again with the same idempotency key.
 */
export class LetsFgUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LetsFgUnavailableError';
  }
}

const DEFAULT_TIMEOUT_MS = 25_000;
/** The sandbox search answers in one call; give it room. */
const SANDBOX_SEARCH_TIMEOUT_MS = 60_000;

/** Server-side LetsFG Developer API client. The key never leaves the server. */
@Injectable()
export class LetsFgClient {
  private readonly logger = new Logger(LetsFgClient.name);

  constructor(private readonly config: FlightsConfig) {}

  get mode() {
    return this.config.letsfgMode;
  }

  /** `/sandbox` in front of the flight paths while in sandbox mode. */
  private flights(path: string): string {
    return this.mode === 'live' ? `/flights${path}` : `/sandbox/flights${path}`;
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  ): Promise<T> {
    const key = this.config.letsfgApiKey();
    const route = path.split('?')[0].replace(/\/[^/]*\d[^/]*$/, '/:id');
    let res: Response;
    try {
      res = await fetch(`${this.config.letsfgBaseUrl}${path}`, {
        method,
        headers: {
          'X-API-Key': key,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown';
      this.logger.warn(`LetsFG ${method} ${route} failed: ${reason}`);
      throw new LetsFgUnavailableError('LetsFG could not be reached.');
    }

    const json = (await res.json().catch(() => null)) as unknown;
    if (res.ok) return json as T;

    const raw = (json ?? {}) as LetsFgErrorBody;
    const inner =
      raw.detail && typeof raw.detail === 'object' ? raw.detail : raw;
    const code = inner.error ?? `http_${res.status}`;
    const message =
      inner.message ??
      (typeof raw.detail === 'string' ? raw.detail : undefined) ??
      'LetsFG refused the request.';
    this.logger.warn(
      `LetsFG ${method} ${route} answered ${res.status} (${code})`,
    );

    if (res.status >= 400 && res.status < 500 && res.status !== 429) {
      throw new LetsFgRefusedError(
        res.status,
        code,
        message,
        inner.missing_fields ?? [],
      );
    }
    throw new LetsFgUnavailableError(message);
  }

  /**
   * Starts a search. Live: returns at once with a search id to poll. The
   * sandbox has no background search, so it answers with the offers.
   */
  async startSearch(
    input: LetsFgSearchInput,
  ): Promise<{ searchId: string; results: LetsFgResults | null }> {
    if (this.mode === 'live') {
      const started = await this.request<LetsFgSearchStarted>(
        'POST',
        '/flights/search/async',
        input,
      );
      return { searchId: started.search_id, results: null };
    }
    const results = await this.request<LetsFgResults>(
      'POST',
      '/sandbox/flights/search',
      input,
      SANDBOX_SEARCH_TIMEOUT_MS,
    );
    return {
      searchId: results.search_id ?? '',
      results: { ...results, status: 'complete' },
    };
  }

  /** A live search's progress, and its offers once complete. */
  results(searchId: string): Promise<LetsFgResults> {
    return this.request<LetsFgResults>(
      'GET',
      `/flights/results/${encodeURIComponent(searchId)}`,
    );
  }

  /** Holds our LetsFG balance and dispatches the booking agent (202). */
  book(input: LetsFgBookInput): Promise<LetsFgBookAccepted> {
    const body =
      this.mode === 'live'
        ? input
        : {
            ...input,
            sandbox: {
              scenario: this.config.sandboxScenario,
              speed: this.config.sandboxSpeed,
            },
          };
    return this.request<LetsFgBookAccepted>(
      'POST',
      this.flights('/book'),
      body,
    );
  }

  booking(bookingId: string): Promise<LetsFgBooking> {
    return this.request<LetsFgBooking>(
      'GET',
      this.flights(`/bookings/${encodeURIComponent(bookingId)}`),
    );
  }

  /** Answers an open question; we only ever decline (ADR 0018 §4.5). */
  answer(
    bookingId: string,
    body: { round: number; skip: true },
  ): Promise<unknown> {
    return this.request(
      'POST',
      this.flights(`/bookings/${encodeURIComponent(bookingId)}/answer`),
      body,
    );
  }

  stop(bookingId: string): Promise<unknown> {
    return this.request(
      'POST',
      this.flights(`/bookings/${encodeURIComponent(bookingId)}/stop`),
      {},
    );
  }

  /** Airports matching a place name. The sandbox's lookup is a stub: none. */
  async locations(query: string): Promise<LetsFgLocation[]> {
    if (this.mode !== 'live') return [];
    const answer = await this.request<{ results?: LetsFgLocation[] }>(
      'GET',
      `/flights/locations/${encodeURIComponent(query)}`,
    );
    return answer.results ?? [];
  }

  account(): Promise<LetsFgAccount> {
    return this.request<LetsFgAccount>('GET', '/agents/me');
  }
}
