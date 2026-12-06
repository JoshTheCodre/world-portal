import {
  Body,
  CanActivate,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  type ApplicantPrincipal,
  CurrentApplicant,
} from '../auth/decorators/current-applicant.decorator';
import { ClerkAuthGuard } from '../auth/guards/clerk-auth.guard';
import { CreateFlightBookingDto } from './dto/create-booking.dto';
import { QuoteOfferDto } from './dto/quote-offer.dto';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightsConfig } from './flights.config';
import { FlightsService } from './flights.service';

/** Applicants only see flights once FLIGHTS_ENABLED is on. */
@Injectable()
export class FlightsEnabledGuard implements CanActivate {
  constructor(private readonly config: FlightsConfig) {}
  canActivate(): boolean {
    if (!this.config.enabled)
      throw new NotFoundException('Flights are not open yet.');
    return true;
  }
}

/**
 * Flights for signed-in WorldStreet applicants (ADR 0018). Every route is
 * scoped to the caller: another person's search or booking answers 404.
 */
@ApiTags('Flights')
@ApiBearerAuth()
@UseGuards(ClerkAuthGuard, FlightsEnabledGuard)
@Controller('flights')
export class FlightsController {
  constructor(private readonly flights: FlightsService) {}

  @Get('places')
  @ApiOperation({ summary: 'Airport suggestions' })
  places(@Query('q') q = '') {
    return this.flights.places(String(q));
  }

  @Post('searches')
  @ApiOperation({
    summary: 'Start a flight search (poll GET /flights/searches/:id)',
  })
  startSearch(
    @CurrentApplicant() principal: ApplicantPrincipal,
    @Body() dto: SearchFlightsDto,
  ) {
    return this.flights.startSearch(principal.clerkUserId, dto);
  }

  @Get('searches/:id')
  @ApiOperation({ summary: "A search's progress, and its offers when done" })
  getSearch(
    @CurrentApplicant() principal: ApplicantPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.flights.getSearch(principal.clerkUserId, id);
  }

  @Post('offers/:offerId/quote')
  @ApiOperation({ summary: 'Lock the naira price of an offer for 15 minutes' })
  quote(
    @CurrentApplicant() principal: ApplicantPrincipal,
    @Param('offerId') offerId: string,
    @Body() dto: QuoteOfferDto,
  ) {
    return this.flights.quote(principal.clerkUserId, offerId, dto.searchId);
  }

  @Post('bookings')
  @ApiOperation({ summary: 'Pay from the WorldStreet wallet and book' })
  book(
    @CurrentApplicant() principal: ApplicantPrincipal,
    @Body() dto: CreateFlightBookingDto,
  ) {
    return this.flights.book(principal.clerkUserId, dto);
  }

  @Get('bookings')
  @ApiOperation({ summary: 'My flights' })
  listMine(@CurrentApplicant() principal: ApplicantPrincipal) {
    return this.flights.listMine(principal.clerkUserId);
  }

  @Get('bookings/:reference')
  @ApiOperation({ summary: 'One of my flights (checks a ticketing one)' })
  getMine(
    @CurrentApplicant() principal: ApplicantPrincipal,
    @Param('reference') reference: string,
  ) {
    return this.flights.getMine(principal.clerkUserId, reference);
  }
}
