import { AIRPORTS, airportByCode, searchAirports } from './airports';

describe('airports', () => {
  it('has each code once, in the right shape', () => {
    const codes = AIRPORTS.map((a) => a.iataCode);
    expect(new Set(codes).size).toBe(codes.length);
    for (const a of AIRPORTS) {
      expect(a.iataCode).toMatch(/^[A-Z]{3}$/);
      expect(a.country).toMatch(/^[A-Z]{2}$/);
      expect(a.name.length).toBeGreaterThan(2);
    }
  });

  it('lists Nigeria first', () => {
    expect(AIRPORTS[0].country).toBe('NG');
    expect(airportByCode('los')?.city).toBe('Lagos');
    expect(airportByCode(undefined)).toBeUndefined();
  });

  it('puts an exact code first, then cities that start with the text', () => {
    expect(searchAirports('ABV')[0].iataCode).toBe('ABV');
    expect(searchAirports('lag')[0].iataCode).toBe('LOS');
    expect(searchAirports('port harc').map((a) => a.iataCode)).toContain('PHC');
  });

  it('needs two letters and respects the limit', () => {
    expect(searchAirports('l')).toEqual([]);
    expect(searchAirports('an', 3)).toHaveLength(3);
  });
});
