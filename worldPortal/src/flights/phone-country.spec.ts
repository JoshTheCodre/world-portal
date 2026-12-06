import { phoneCountry } from './phone-country';

describe('phoneCountry', () => {
  it('reads the country from the number', () => {
    expect(phoneCountry('+2348012345678', 'GB')).toBe('NG');
    expect(phoneCountry('+233201234567', 'NG')).toBe('GH');
  });

  it('tells +1 countries apart', () => {
    expect(phoneCountry('+12025550123', 'NG')).toBe('US');
    expect(phoneCountry('+16135550123', 'NG')).toBe('CA');
  });

  it('falls back to the address country when the number says nothing', () => {
    expect(phoneCountry('+447700900123', 'GB')).toBe('GB');
    expect(phoneCountry('not a number', 'NG')).toBe('NG');
  });
});
