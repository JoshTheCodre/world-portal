import { wallClock } from './flight-views';
import { priceInUsd, toMinor } from './pricing';

describe('flight pricing (ADR 0018 §4.4)', () => {
  it('adds the fee to the dollar fare and estimates the naira', () => {
    const price = priceInUsd('412.35', 5, 1550);
    expect(price.currency).toBe('USD');
    expect(price.fare.toFixed(2)).toBe('412.35');
    expect(price.serviceFee.toFixed(2)).toBe('20.62');
    expect(price.total.toFixed(2)).toBe('432.97');
    // 432.97 × 1550 = 671,103.5, rounded half up to the naira.
    expect(price.nairaEstimate?.toFixed(0)).toBe('671104');
    expect(price.nairaRate?.toString()).toBe('1550');
  });

  it('is exact where floating point would drift', () => {
    // 5% of 33.33 is 1.6665; in floats that rounds down to 1.66.
    const price = priceInUsd('33.33', 5);
    expect(price.serviceFee.toFixed(2)).toBe('1.67');
    expect(price.total.toFixed(2)).toBe('35.00');
  });

  it('shows no naira without a rate, and refuses a nonsense one', () => {
    expect(priceInUsd('100.00', 5).nairaEstimate).toBeNull();
    expect(priceInUsd('100.00', 5, null).nairaEstimate).toBeNull();
    expect(() => priceInUsd('100.00', 5, 0)).toThrow('Invalid naira rate');
    expect(() => priceInUsd('100.00', 5, -2)).toThrow('Invalid naira rate');
    expect(() => priceInUsd('-1', 5)).toThrow('Invalid fare');
  });

  it('gives the wallet whole cents', () => {
    expect(toMinor('432.97')).toBe(43297);
    expect(toMinor('0.005')).toBe(1);
  });

  it('takes the admin-set fee as a decimal and refuses one out of bounds', () => {
    const price = priceInUsd(157, '7.25');
    expect(price.serviceFee.toFixed(2)).toBe('11.38');
    expect(price.serviceFeePercent.toString()).toBe('7.25');
    expect(() => priceInUsd(157, 51)).toThrow('Invalid service fee');
    expect(() => priceInUsd(157, -1)).toThrow('Invalid service fee');
  });
});

describe('wallClock', () => {
  it('keeps an airport-local time as the same wall-clock time', () => {
    expect(wallClock('2026-12-20T09:05:00')?.toISOString()).toBe(
      '2026-12-20T09:05:00.000Z',
    );
  });

  it('respects a time that already carries an offset', () => {
    expect(wallClock('2026-12-20T09:05:00+01:00')?.toISOString()).toBe(
      '2026-12-20T08:05:00.000Z',
    );
  });

  it('gives null for nothing or nonsense', () => {
    expect(wallClock(undefined)).toBeNull();
    expect(wallClock('not a date')).toBeNull();
  });
});
