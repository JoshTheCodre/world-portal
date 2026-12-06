import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type LetsFgMode = 'sandbox' | 'live';

export const SANDBOX_SCENARIOS = [
  'success',
  'price_change',
  'extra',
  'seller_failed',
  'needs_attention',
  'payment_declined',
  'payment_method_required',
  'temporarily_unavailable',
] as const;
export type SandboxScenario = (typeof SANDBOX_SCENARIOS)[number];

/**
 * Everything the flights module reads from the environment (ADR 0018 §4.1),
 * in one place so the rules about it live in one place too.
 */
@Injectable()
export class FlightsConfig {
  private readonly logger = new Logger(FlightsConfig.name);

  constructor(private readonly config: ConfigService) {}

  private read(name: string): string {
    return (this.config.get<string>(name) ?? process.env[name] ?? '').trim();
  }

  /** Flights are hidden from applicants until this is "true". */
  get enabled(): boolean {
    return this.read('FLIGHTS_ENABLED').toLowerCase() === 'true';
  }

  get isProduction(): boolean {
    return this.read('NODE_ENV').toLowerCase() === 'production';
  }

  /** The LetsFG Developer API key. Server only; never logged. */
  letsfgApiKey(): string {
    const key = this.read('LETSFG_API_KEY');
    if (!key) {
      this.logger.error('LETSFG_API_KEY is not set; flights cannot search.');
      throw new ServiceUnavailableException('Flights are not set up yet.');
    }
    return key;
  }

  /**
   * Sandbox (fake data, simulated bookings) unless LETSFG_MODE is exactly
   * "live". Live buys real tickets, so it is never the default.
   */
  get letsfgMode(): LetsFgMode {
    return this.read('LETSFG_MODE').toLowerCase() === 'live'
      ? 'live'
      : 'sandbox';
  }

  get letsfgBaseUrl(): string {
    return (
      this.read('LETSFG_API_URL') || 'https://letsfg.co/developers/api/v1'
    ).replace(/\/+$/, '');
  }

  /** Which ending a sandbox booking plays out (dev only). */
  get sandboxScenario(): SandboxScenario {
    const value = this.read('LETSFG_SANDBOX_SCENARIO') as SandboxScenario;
    return SANDBOX_SCENARIOS.includes(value) ? value : 'success';
  }

  /** "fast" finishes a sandbox booking in about a minute instead of 4–11. */
  get sandboxSpeed(): 'fast' | 'realistic' {
    return this.read('LETSFG_SANDBOX_SPEED').toLowerCase() === 'realistic'
      ? 'realistic'
      : 'fast';
  }

  get walletApiUrl(): string {
    return this.read('WALLET_API_URL').replace(/\/+$/, '');
  }

  /** E-Embassy's platform token on the WorldStreet wallet. Never logged. */
  get walletServiceToken(): string {
    return this.read('WALLET_SERVICE_TOKEN');
  }

  /** Starting balance of every user's pretend wallet, in USD (dev only). */
  get testWalletBalanceUsd(): number {
    const value = Number(
      this.read('FLIGHTS_TEST_WALLET_BALANCE_USD') || 10_000,
    );
    return Number.isFinite(value) && value >= 0 ? value : 10_000;
  }
}
