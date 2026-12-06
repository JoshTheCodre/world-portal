import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { FlightsConfig } from './flights.config';
import { walletPaymentsFor } from './flights.module';

function configWith(values: Record<string, string>) {
  const service = {
    get: (name: string) => values[name],
  } as unknown as ConfigService;
  return new FlightsConfig(service);
}

describe('FlightsConfig', () => {
  const saved = { ...process.env };
  beforeEach(() => {
    for (const key of [
      'FLIGHTS_ENABLED',
      'NODE_ENV',
      'LETSFG_API_KEY',
      'LETSFG_MODE',
      'LETSFG_API_URL',
      'LETSFG_SANDBOX_SCENARIO',
      'LETSFG_SANDBOX_SPEED',
      'WALLET_API_URL',
      'WALLET_SERVICE_TOKEN',
      'FLIGHTS_TEST_WALLET_BALANCE_USD',
    ]) {
      delete process.env[key];
    }
  });
  afterAll(() => {
    process.env = saved;
  });

  it('is off unless FLIGHTS_ENABLED is "true"', () => {
    expect(configWith({}).enabled).toBe(false);
    expect(configWith({ FLIGHTS_ENABLED: 'true' }).enabled).toBe(true);
  });

  it('reads the LetsFG key and refuses when none is set', () => {
    expect(configWith({ LETSFG_API_KEY: ' k_test ' }).letsfgApiKey()).toBe(
      'k_test',
    );
    expect(() => configWith({}).letsfgApiKey()).toThrow(
      ServiceUnavailableException,
    );
  });

  it('stays in the sandbox unless LETSFG_MODE is exactly "live"', () => {
    expect(configWith({}).letsfgMode).toBe('sandbox');
    expect(configWith({ LETSFG_MODE: 'production' }).letsfgMode).toBe(
      'sandbox',
    );
    expect(configWith({ LETSFG_MODE: 'LIVE' }).letsfgMode).toBe('live');
  });

  it('defaults the LetsFG address and trims a trailing slash', () => {
    expect(configWith({}).letsfgBaseUrl).toBe(
      'https://letsfg.co/developers/api/v1',
    );
    expect(
      configWith({ LETSFG_API_URL: 'http://localhost:9/api/' }).letsfgBaseUrl,
    ).toBe('http://localhost:9/api');
  });

  it('only accepts known sandbox scenarios and speeds', () => {
    expect(configWith({}).sandboxScenario).toBe('success');
    expect(
      configWith({ LETSFG_SANDBOX_SCENARIO: 'seller_failed' }).sandboxScenario,
    ).toBe('seller_failed');
    expect(
      configWith({ LETSFG_SANDBOX_SCENARIO: 'free_ticket' }).sandboxScenario,
    ).toBe('success');
    expect(configWith({}).sandboxSpeed).toBe('fast');
    expect(configWith({ LETSFG_SANDBOX_SPEED: 'realistic' }).sandboxSpeed).toBe(
      'realistic',
    );
  });

  it('keeps the pretend wallet balance sane', () => {
    expect(configWith({}).testWalletBalanceUsd).toBe(10_000);
    expect(
      configWith({ FLIGHTS_TEST_WALLET_BALANCE_USD: '500' })
        .testWalletBalanceUsd,
    ).toBe(500);
    expect(
      configWith({ FLIGHTS_TEST_WALLET_BALANCE_USD: '-1' })
        .testWalletBalanceUsd,
    ).toBe(10_000);
  });
});

describe('walletPaymentsFor', () => {
  it('uses the WorldStreet wallet once it is configured', () => {
    const wallet = walletPaymentsFor(
      configWith({
        WALLET_API_URL: 'https://wallet.example.test',
        WALLET_SERVICE_TOKEN: 'token',
        LETSFG_MODE: 'live',
        NODE_ENV: 'production',
      }),
    );
    expect(wallet.kind).toBe('worldstreet');
    expect(wallet.currencies).toEqual(['USD']);
  });

  it('needs both the wallet address and the token', () => {
    expect(
      walletPaymentsFor(
        configWith({
          WALLET_API_URL: 'https://wallet.example.test',
          LETSFG_MODE: 'live',
        }),
      ).kind,
    ).toBe('unavailable');
  });

  it('uses the pretend wallet only outside production, against the sandbox', () => {
    expect(
      walletPaymentsFor(configWith({ NODE_ENV: 'development' })).kind,
    ).toBe('test');
    expect(walletPaymentsFor(configWith({ NODE_ENV: 'production' })).kind).toBe(
      'unavailable',
    );
  });

  it('never pairs live LetsFG with the pretend wallet', () => {
    const wallet = walletPaymentsFor(
      configWith({ NODE_ENV: 'development', LETSFG_MODE: 'live' }),
    );
    expect(wallet.kind).toBe('unavailable');
  });
});
