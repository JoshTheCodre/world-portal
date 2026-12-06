import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

import { FlightsConfig } from './flights.config';
import { FlightsService } from './flights.service';

const EVERY_MS = 30_000;

/**
 * Runs the booking reconciler every 30 seconds (ADR 0018 §4.5) while flights
 * are enabled: ticketing takes minutes, and customers wait on the answer.
 * Not under test: specs call `reconcile()` directly.
 */
@Injectable()
export class FlightsReconciler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FlightsReconciler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly flights: FlightsService,
    private readonly config: FlightsConfig,
  ) {}

  onModuleInit() {
    if (!this.config.enabled || process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.flights.reconcile();
    } catch {
      this.logger.error('Flight reconciler run failed; will try again');
    } finally {
      this.running = false;
    }
  }
}
