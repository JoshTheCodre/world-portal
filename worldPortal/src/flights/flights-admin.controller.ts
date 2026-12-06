import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { ExternalAuthGuard } from '../auth/guards/external-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SetFlightPricingDto } from './dto/set-pricing.dto';
import { FlightPricingService } from './flight-pricing.service';
import { FlightsService } from './flights.service';

/**
 * Flights for the desk (ADR 0018 §4.8): bookings (read-only), the naira rate
 * and fee (managers change them), and our LetsFG account at a glance.
 */
@ApiTags('Flights (admin)')
@ApiBearerAuth()
@UseGuards(ExternalAuthGuard, RolesGuard)
@Roles(UserRole.MANAGER, UserRole.STAFF)
@Controller('flights/admin')
export class FlightsAdminController {
  constructor(
    private readonly flights: FlightsService,
    private readonly pricing: FlightPricingService,
  ) {}

  @Get('bookings')
  @ApiOperation({ summary: 'All flight bookings, newest first' })
  list(
    @Query('status') status?: string,
    @Query('attention') attention?: string,
    @Query('q') q?: string,
  ) {
    return this.flights.adminList({
      status,
      attention: attention === 'true',
      q,
    });
  }

  @Get('bookings/:reference')
  @ApiOperation({ summary: 'One flight booking' })
  get(@Param('reference') reference: string) {
    return this.flights.adminGet(reference);
  }

  @Get('pricing')
  @ApiOperation({ summary: 'The naira rate and fee in force, and the last 20' })
  getPricing() {
    return this.pricing.overview();
  }

  @Post('pricing')
  @Roles(UserRole.MANAGER)
  @ApiOperation({ summary: 'Set a new naira rate and fee (managers only)' })
  setPricing(
    @Body() dto: SetFlightPricingDto,
    @CurrentUser('email') email?: string,
  ) {
    return this.pricing.set(dto, email ?? 'unknown');
  }

  @Get('provider')
  @ApiOperation({ summary: 'LetsFG mode, balance and free searches left' })
  provider() {
    return this.flights.provider();
  }
}
