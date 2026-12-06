import { parsePhoneNumberFromString } from 'libphonenumber-js';

/**
 * The ISO 3166 country of an international phone number, which LetsFG wants
 * as `phone_country` beside the number. Falls back to the given country
 * (the address) when the number doesn't identify one.
 */
export function phoneCountry(phone: string, fallback: string): string {
  return parsePhoneNumberFromString(phone)?.country ?? fallback;
}
