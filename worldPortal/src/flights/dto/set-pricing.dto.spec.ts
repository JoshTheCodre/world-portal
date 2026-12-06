import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { SetFlightPricingDto } from './set-pricing.dto';

async function problems(body: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(SetFlightPricingDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return errors.map((e) => e.property);
}

describe('SetFlightPricingDto (ADR 0018 §4.4)', () => {
  it('takes a fee alone: the naira rate is optional', async () => {
    expect(await problems({ serviceFeePercent: 5 })).toEqual([]);
    expect(await problems({ serviceFeePercent: '5', usdRate: '' })).toEqual([]);
    expect(
      await problems({ serviceFeePercent: 7.25, usdRate: 1550, note: 'x' }),
    ).toEqual([]);
  });

  it('needs the fee, and a blank one is missing, not 0%', async () => {
    expect(await problems({})).toEqual(['serviceFeePercent']);
    expect(await problems({ serviceFeePercent: '' })).toEqual([
      'serviceFeePercent',
    ]);
  });

  it('keeps the fee and the rate within bounds', async () => {
    expect(await problems({ serviceFeePercent: 51 })).toEqual([
      'serviceFeePercent',
    ]);
    expect(await problems({ serviceFeePercent: 5.555 })).toEqual([
      'serviceFeePercent',
    ]);
    expect(await problems({ serviceFeePercent: 5, usdRate: 100 })).toEqual([
      'usdRate',
    ]);
    expect(await problems({ serviceFeePercent: 5, usdRate: 'abc' })).toEqual([
      'usdRate',
    ]);
  });
});
