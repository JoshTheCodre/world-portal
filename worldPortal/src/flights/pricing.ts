import { Prisma } from '@prisma/client';

const { Decimal } = Prisma;
type Decimal = Prisma.Decimal;

export interface FlightPrice {
  /** What is charged, and the currency of fare, fee and total. */
  currency: 'USD';
  /** The party fare, to the cent. */
  fare: Decimal;
  /** Our fee as a percentage of the fare. */
  serviceFeePercent: Decimal;
  /** Our fee, to the cent. */
  serviceFee: Decimal;
  /** fare + serviceFee: what the customer's wallet is charged. */
  total: Decimal;
  /** Naira per dollar used for the estimate, when staff set one. */
  nairaRate: Decimal | null;
  /** About how much the total is in naira, to the naira. Never charged. */
  nairaEstimate: Decimal | null;
}

/**
 * ADR 0018 §4.4, in exact decimals (half-up):
 *   serviceFee    = round(fare × feePercent / 100)   to the cent
 *   total         = fare + serviceFee
 *   nairaEstimate = round(total × nairaRate)         to the naira, if a rate is set
 */
export function priceInUsd(
  fareUsd: number | string | Decimal,
  feePercent: number | string | Decimal,
  nairaRate?: number | string | Decimal | null,
): FlightPrice {
  const fare = new Decimal(fareUsd);
  if (!fare.isFinite() || fare.lt(0)) throw new Error('Invalid fare');
  const percent = new Decimal(feePercent);
  if (!percent.isFinite() || percent.lt(0) || percent.gt(50))
    throw new Error('Invalid service fee');
  const rate =
    nairaRate === null || nairaRate === undefined
      ? null
      : new Decimal(nairaRate);
  if (rate && (!rate.isFinite() || rate.lte(0)))
    throw new Error('Invalid naira rate');

  const fareCents = fare.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const serviceFee = fareCents
    .mul(percent)
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const total = fareCents.add(serviceFee);
  return {
    currency: 'USD',
    fare: fareCents,
    serviceFeePercent: percent,
    serviceFee,
    total,
    nairaRate: rate,
    nairaEstimate: rate
      ? total.mul(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      : null,
  };
}

/** Dollars → cents, as the integer the wallet takes. */
export function toMinor(amount: string | Decimal): number {
  return new Decimal(amount)
    .mul(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
}
