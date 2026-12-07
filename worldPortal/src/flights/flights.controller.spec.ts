import { NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { ClerkAuthGuard } from '../auth/guards/clerk-auth.guard';
import { ExternalAuthGuard } from '../auth/guards/external-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ServiceKeyGuard } from '../auth/guards/service-key.guard';
import { FlightsAdminController } from './flights-admin.controller';
import type { FlightsConfig } from './flights.config';
import {
  FlightPlacesController,
  FlightsController,
  FlightsEnabledGuard,
} from './flights.controller';

describe('flights access', () => {
  it('hides every applicant route until FLIGHTS_ENABLED is on', () => {
    const off = new FlightsEnabledGuard({ enabled: false } as FlightsConfig);
    const on = new FlightsEnabledGuard({ enabled: true } as FlightsConfig);
    expect(() => off.canActivate()).toThrow(NotFoundException);
    expect(on.canActivate()).toBe(true);
  });

  it('puts applicant routes behind WorldStreet sign-in and the switch', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      FlightsController,
    ) as unknown[];
    expect(guards).toEqual([ClerkAuthGuard, FlightsEnabledGuard]);
  });

  it('opens only the airport lookup without a sign-in, to the website server (ADR 0019)', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      FlightPlacesController,
    ) as unknown[];
    expect(guards).toEqual([ServiceKeyGuard, FlightsEnabledGuard]);
    expect(
      Object.getOwnPropertyNames(FlightPlacesController.prototype),
    ).toEqual(['constructor', 'places']);
    expect(FlightsController.prototype).not.toHaveProperty('places');
  });

  it('keeps the admin list to managers and staff', () => {
    const guards = Reflect.getMetadata(
      '__guards__',
      FlightsAdminController,
    ) as unknown[];
    expect(guards).toEqual([ExternalAuthGuard, RolesGuard]);
    expect(Reflect.getMetadata(ROLES_KEY, FlightsAdminController)).toEqual([
      UserRole.MANAGER,
      UserRole.STAFF,
    ]);
  });

  it('lets only managers change the naira rate and fee', () => {
    const set = Object.getOwnPropertyDescriptor(
      FlightsAdminController.prototype,
      'setPricing',
    )?.value as object;
    const read = Object.getOwnPropertyDescriptor(
      FlightsAdminController.prototype,
      'getPricing',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, set)).toEqual([UserRole.MANAGER]);
    // Reading falls back to the class rule: managers and staff.
    expect(Reflect.getMetadata(ROLES_KEY, read)).toBeUndefined();
  });
});
