import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FlightPricing, Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import type { SetFlightPricingDto } from './dto/set-pricing.dto';
import { type PricingView, toPricingView } from './flight-views';

/**
 * Our fee for flights and the naira display rate, set by staff (ADR 0018
 * §4.4, D6). Append-only: every change is a new row, the newest applies, and
 * a quote keeps the id of the row it used. No row means nothing is priced.
 */
@Injectable()
export class FlightPricingService {
  private readonly logger = new Logger(FlightPricingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The pricing in force, or null before staff have set any. */
  current(): Promise<FlightPricing | null> {
    return this.prisma.flightPricing.findFirst({
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Like `current`, but missing pricing stops the quote (D6). */
  async require(): Promise<FlightPricing> {
    const pricing = await this.current();
    if (!pricing) {
      throw new ServiceUnavailableException(
        "Flights aren't priced yet. Please try again later.",
      );
    }
    return pricing;
  }

  async overview(): Promise<{
    current: PricingView | null;
    history: PricingView[];
  }> {
    const rows = await this.prisma.flightPricing.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return {
      current: rows[0] ? toPricingView(rows[0]) : null,
      history: rows.map(toPricingView),
    };
  }

  async set(
    dto: SetFlightPricingDto,
    setByEmail: string,
  ): Promise<PricingView> {
    const row = await this.prisma.flightPricing.create({
      data: {
        serviceFeePercent: new Prisma.Decimal(dto.serviceFeePercent),
        usdRate:
          dto.usdRate === undefined || dto.usdRate === null
            ? null
            : new Prisma.Decimal(dto.usdRate),
        setByEmail,
        note: dto.note?.trim() || null,
      },
    });
    this.logger.log(
      `Flight pricing changed: fee ${row.serviceFeePercent.toString()}%, naira rate ${row.usdRate?.toString() ?? 'none'}`,
    );
    return toPricingView(row);
  }
}
