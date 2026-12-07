import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { App } from 'supertest/types';

import { ClerkTokenVerifier } from '../auth/clerk/clerk-token.verifier';
import { FlightsConfig } from './flights.config';
import {
  FlightPlacesController,
  FlightsController,
  FlightsEnabledGuard,
} from './flights.controller';
import { FlightsService } from './flights.service';

/**
 * ADR 0019: the airport lookup answers the website's server for any visitor,
 * signed in or not. Everything else under /flights still needs a WorldStreet
 * sign-in, even from the website's server.
 */
const SERVICE_KEY = 'service-key-for-tests-0123456789abcdef';
const LONDON = [
  { iataCode: 'LHR', name: 'Heathrow', city: 'London', country: 'GB' },
];

describe('the airport lookup (ADR 0019)', () => {
  let app: INestApplication<App>;
  const config = { enabled: true };
  const flights = { places: jest.fn(), startSearch: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [FlightPlacesController, FlightsController],
      providers: [
        FlightsEnabledGuard,
        { provide: FlightsConfig, useValue: config },
        { provide: FlightsService, useValue: flights },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'SERVICE_AUTH_KEY' ? SERVICE_KEY : undefined,
          },
        },
        {
          provide: ClerkTokenVerifier,
          useValue: { verify: jest.fn().mockRejectedValue(new Error('no')) },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    config.enabled = true;
    flights.places.mockReset().mockResolvedValue(LONDON);
    flights.startSearch.mockReset();
  });

  it('answers the website server with no sign-in', async () => {
    const res = await request(app.getHttpServer())
      .get('/flights/places?q=lon')
      .set('x-service-key', SERVICE_KEY)
      .expect(200);

    expect(res.body).toEqual(LONDON);
    expect(flights.places).toHaveBeenCalledWith('lon');
  });

  it('refuses anyone without the key, even with a sign-in token', async () => {
    await request(app.getHttpServer()).get('/flights/places?q=lon').expect(401);
    await request(app.getHttpServer())
      .get('/flights/places?q=lon')
      .set('authorization', 'Bearer some.worldstreet.token')
      .expect(401);
    await request(app.getHttpServer())
      .get('/flights/places?q=lon')
      .set('x-service-key', 'not-the-key-but-long-enough-0123456789')
      .expect(401);

    expect(flights.places).not.toHaveBeenCalled();
  });

  it('stays hidden while flights are off', async () => {
    config.enabled = false;

    await request(app.getHttpServer())
      .get('/flights/places?q=lon')
      .set('x-service-key', SERVICE_KEY)
      .expect(404);
    expect(flights.places).not.toHaveBeenCalled();
  });

  it('still needs a sign-in to search, even from the website server', async () => {
    await request(app.getHttpServer())
      .post('/flights/searches')
      .set('x-service-key', SERVICE_KEY)
      .send({})
      .expect(401);

    expect(flights.startSearch).not.toHaveBeenCalled();
  });
});
