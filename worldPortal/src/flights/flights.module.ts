import { Logger, Module } from '@nestjs/common';

import { FlightPricingService } from './flight-pricing.service';
import { FlightsAdminController } from './flights-admin.controller';
import { FlightsConfig } from './flights.config';
import {
  FlightPlacesController,
  FlightsController,
  FlightsEnabledGuard,
} from './flights.controller';
import { FlightsReconciler } from './flights.reconciler';
import { FlightsService } from './flights.service';
import { LetsFgClient } from './letsfg/letsfg.client';
import { TestWalletPayments } from './wallet/test-wallet-payments';
import { WALLET_PAYMENTS, type WalletPayments } from './wallet/wallet-payments';
import {
  UnavailableWalletPayments,
  WorldStreetWalletPayments,
} from './wallet/worldstreet-wallet-payments';

/**
 * Which wallet takes the money: the WorldStreet wallet service once it is
 * configured; otherwise the pretend wallet, but only outside production and
 * only against the LetsFG sandbox. Live LetsFG buys real tickets, so it is
 * never paired with the pretend wallet (ADR 0018 §4.1).
 */
export function walletPaymentsFor(config: FlightsConfig): WalletPayments {
  if (config.walletApiUrl && config.walletServiceToken) {
    return new WorldStreetWalletPayments(
      config.walletApiUrl,
      config.walletServiceToken,
    );
  }
  if (config.letsfgMode === 'live') {
    new Logger('FlightsModule').error(
      'LETSFG_MODE=live needs the WorldStreet wallet (WALLET_API_URL, WALLET_SERVICE_TOKEN); flight bookings are refused until it is set.',
    );
    return new UnavailableWalletPayments();
  }
  if (!config.isProduction) {
    return new TestWalletPayments(
      Math.round(config.testWalletBalanceUsd * 100),
      false,
    );
  }
  return new UnavailableWalletPayments();
}

/** Flights with LetsFG, paid from the WorldStreet wallet (ADR 0018). */
@Module({
  controllers: [
    FlightPlacesController,
    FlightsController,
    FlightsAdminController,
  ],
  providers: [
    FlightsConfig,
    LetsFgClient,
    FlightPricingService,
    FlightsService,
    FlightsReconciler,
    FlightsEnabledGuard,
    {
      provide: WALLET_PAYMENTS,
      useFactory: walletPaymentsFor,
      inject: [FlightsConfig],
    },
  ],
})
export class FlightsModule {}
