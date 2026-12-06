/**
 * The main airports our travellers use (ADR 0018 §4.2): suggestions in
 * sandbox mode, where LetsFG's own lookup is a stub, and the fallback when
 * the live lookup is down. Nigeria first, then the hubs Nigerians fly
 * through, then the usual destinations.
 */

export interface Airport {
  iataCode: string;
  name: string;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
}

const LIST: [string, string, string, string][] = [
  // Nigeria
  ['LOS', 'Murtala Muhammed International Airport', 'Lagos', 'NG'],
  ['ABV', 'Nnamdi Azikiwe International Airport', 'Abuja', 'NG'],
  ['PHC', 'Port Harcourt International Airport', 'Port Harcourt', 'NG'],
  ['KAN', 'Mallam Aminu Kano International Airport', 'Kano', 'NG'],
  ['ENU', 'Akanu Ibiam International Airport', 'Enugu', 'NG'],
  ['QOW', 'Sam Mbakwe Airport', 'Owerri', 'NG'],
  ['CBQ', 'Margaret Ekpo International Airport', 'Calabar', 'NG'],
  ['BNI', 'Benin Airport', 'Benin City', 'NG'],
  ['QUO', 'Victor Attah International Airport', 'Uyo', 'NG'],
  ['ABB', 'Asaba International Airport', 'Asaba', 'NG'],
  ['IBA', 'Ibadan Airport', 'Ibadan', 'NG'],
  ['ILR', 'Ilorin International Airport', 'Ilorin', 'NG'],
  ['JOS', 'Yakubu Gowon Airport', 'Jos', 'NG'],
  ['KAD', 'Kaduna International Airport', 'Kaduna', 'NG'],
  ['YOL', 'Yola Airport', 'Yola', 'NG'],
  ['MIU', 'Maiduguri International Airport', 'Maiduguri', 'NG'],
  ['SKO', 'Sadiq Abubakar III International Airport', 'Sokoto', 'NG'],
  ['AKR', 'Akure Airport', 'Akure', 'NG'],
  ['QRW', 'Warri Airport', 'Warri', 'NG'],
  ['ANA', 'Chinua Achebe International Airport', 'Umueri', 'NG'],
  // West, Central, East and Southern Africa
  ['ACC', 'Kotoka International Airport', 'Accra', 'GH'],
  ['KMS', 'Kumasi Airport', 'Kumasi', 'GH'],
  ['LFW', 'Gnassingbé Eyadéma International Airport', 'Lomé', 'TG'],
  ['COO', 'Cadjehoun Airport', 'Cotonou', 'BJ'],
  ['ABJ', 'Félix-Houphouët-Boigny International Airport', 'Abidjan', 'CI'],
  ['DSS', 'Blaise Diagne International Airport', 'Dakar', 'SN'],
  ['ROB', 'Roberts International Airport', 'Monrovia', 'LR'],
  ['FNA', 'Lungi International Airport', 'Freetown', 'SL'],
  ['BJL', 'Banjul International Airport', 'Banjul', 'GM'],
  ['DLA', 'Douala International Airport', 'Douala', 'CM'],
  ['NSI', 'Yaoundé Nsimalen International Airport', 'Yaoundé', 'CM'],
  ['LBV', "Léon M'ba International Airport", 'Libreville', 'GA'],
  ['FIH', "N'djili International Airport", 'Kinshasa', 'CD'],
  ['NBO', 'Jomo Kenyatta International Airport', 'Nairobi', 'KE'],
  ['ADD', 'Addis Ababa Bole International Airport', 'Addis Ababa', 'ET'],
  ['KGL', 'Kigali International Airport', 'Kigali', 'RW'],
  ['EBB', 'Entebbe International Airport', 'Entebbe', 'UG'],
  ['DAR', 'Julius Nyerere International Airport', 'Dar es Salaam', 'TZ'],
  ['JNB', 'O. R. Tambo International Airport', 'Johannesburg', 'ZA'],
  ['CPT', 'Cape Town International Airport', 'Cape Town', 'ZA'],
  ['CMN', 'Mohammed V International Airport', 'Casablanca', 'MA'],
  ['CAI', 'Cairo International Airport', 'Cairo', 'EG'],
  ['ALG', 'Houari Boumediene Airport', 'Algiers', 'DZ'],
  ['TUN', 'Tunis–Carthage International Airport', 'Tunis', 'TN'],
  // Middle East
  ['DXB', 'Dubai International Airport', 'Dubai', 'AE'],
  ['AUH', 'Zayed International Airport', 'Abu Dhabi', 'AE'],
  ['DOH', 'Hamad International Airport', 'Doha', 'QA'],
  ['RUH', 'King Khalid International Airport', 'Riyadh', 'SA'],
  ['JED', 'King Abdulaziz International Airport', 'Jeddah', 'SA'],
  ['MED', 'Prince Mohammad bin Abdulaziz Airport', 'Medina', 'SA'],
  ['BAH', 'Bahrain International Airport', 'Manama', 'BH'],
  ['KWI', 'Kuwait International Airport', 'Kuwait City', 'KW'],
  ['MCT', 'Muscat International Airport', 'Muscat', 'OM'],
  ['AMM', 'Queen Alia International Airport', 'Amman', 'JO'],
  ['TLV', 'Ben Gurion Airport', 'Tel Aviv', 'IL'],
  ['IST', 'Istanbul Airport', 'Istanbul', 'TR'],
  ['SAW', 'Sabiha Gökçen International Airport', 'Istanbul', 'TR'],
  // United Kingdom and Ireland
  ['LHR', 'Heathrow Airport', 'London', 'GB'],
  ['LGW', 'Gatwick Airport', 'London', 'GB'],
  ['STN', 'Stansted Airport', 'London', 'GB'],
  ['LTN', 'Luton Airport', 'London', 'GB'],
  ['MAN', 'Manchester Airport', 'Manchester', 'GB'],
  ['BHX', 'Birmingham Airport', 'Birmingham', 'GB'],
  ['EDI', 'Edinburgh Airport', 'Edinburgh', 'GB'],
  ['GLA', 'Glasgow Airport', 'Glasgow', 'GB'],
  ['DUB', 'Dublin Airport', 'Dublin', 'IE'],
  // Europe
  ['CDG', 'Charles de Gaulle Airport', 'Paris', 'FR'],
  ['ORY', 'Orly Airport', 'Paris', 'FR'],
  ['AMS', 'Amsterdam Airport Schiphol', 'Amsterdam', 'NL'],
  ['FRA', 'Frankfurt Airport', 'Frankfurt', 'DE'],
  ['MUC', 'Munich Airport', 'Munich', 'DE'],
  ['BER', 'Berlin Brandenburg Airport', 'Berlin', 'DE'],
  ['DUS', 'Düsseldorf Airport', 'Düsseldorf', 'DE'],
  ['HAM', 'Hamburg Airport', 'Hamburg', 'DE'],
  ['BRU', 'Brussels Airport', 'Brussels', 'BE'],
  ['ZRH', 'Zurich Airport', 'Zurich', 'CH'],
  ['GVA', 'Geneva Airport', 'Geneva', 'CH'],
  ['VIE', 'Vienna International Airport', 'Vienna', 'AT'],
  ['MAD', 'Adolfo Suárez Madrid–Barajas Airport', 'Madrid', 'ES'],
  ['BCN', 'Barcelona–El Prat Airport', 'Barcelona', 'ES'],
  ['LIS', 'Humberto Delgado Airport', 'Lisbon', 'PT'],
  ['FCO', 'Leonardo da Vinci–Fiumicino Airport', 'Rome', 'IT'],
  ['MXP', 'Milan Malpensa Airport', 'Milan', 'IT'],
  ['ATH', 'Athens International Airport', 'Athens', 'GR'],
  ['CPH', 'Copenhagen Airport', 'Copenhagen', 'DK'],
  ['ARN', 'Stockholm Arlanda Airport', 'Stockholm', 'SE'],
  ['OSL', 'Oslo Gardermoen Airport', 'Oslo', 'NO'],
  ['HEL', 'Helsinki Airport', 'Helsinki', 'FI'],
  ['WAW', 'Warsaw Chopin Airport', 'Warsaw', 'PL'],
  ['PRG', 'Václav Havel Airport Prague', 'Prague', 'CZ'],
  ['BUD', 'Budapest Ferenc Liszt International Airport', 'Budapest', 'HU'],
  // North America
  ['JFK', 'John F. Kennedy International Airport', 'New York', 'US'],
  ['EWR', 'Newark Liberty International Airport', 'New York', 'US'],
  ['IAD', 'Washington Dulles International Airport', 'Washington', 'US'],
  ['ATL', 'Hartsfield–Jackson Atlanta International Airport', 'Atlanta', 'US'],
  ['IAH', 'George Bush Intercontinental Airport', 'Houston', 'US'],
  ['DFW', 'Dallas Fort Worth International Airport', 'Dallas', 'US'],
  ['ORD', "O'Hare International Airport", 'Chicago', 'US'],
  ['BOS', 'Logan International Airport', 'Boston', 'US'],
  ['MIA', 'Miami International Airport', 'Miami', 'US'],
  ['MCO', 'Orlando International Airport', 'Orlando', 'US'],
  ['LAX', 'Los Angeles International Airport', 'Los Angeles', 'US'],
  ['SFO', 'San Francisco International Airport', 'San Francisco', 'US'],
  ['SEA', 'Seattle–Tacoma International Airport', 'Seattle', 'US'],
  ['YYZ', 'Toronto Pearson International Airport', 'Toronto', 'CA'],
  ['YUL', 'Montréal–Trudeau International Airport', 'Montreal', 'CA'],
  ['YVR', 'Vancouver International Airport', 'Vancouver', 'CA'],
  ['YYC', 'Calgary International Airport', 'Calgary', 'CA'],
  ['YEG', 'Edmonton International Airport', 'Edmonton', 'CA'],
  ['YOW', 'Ottawa Macdonald–Cartier International Airport', 'Ottawa', 'CA'],
  // Asia and Oceania
  ['DEL', 'Indira Gandhi International Airport', 'New Delhi', 'IN'],
  ['BOM', 'Chhatrapati Shivaji Maharaj International Airport', 'Mumbai', 'IN'],
  ['SIN', 'Singapore Changi Airport', 'Singapore', 'SG'],
  ['KUL', 'Kuala Lumpur International Airport', 'Kuala Lumpur', 'MY'],
  ['BKK', 'Suvarnabhumi Airport', 'Bangkok', 'TH'],
  ['HKG', 'Hong Kong International Airport', 'Hong Kong', 'HK'],
  ['PEK', 'Beijing Capital International Airport', 'Beijing', 'CN'],
  ['PVG', 'Shanghai Pudong International Airport', 'Shanghai', 'CN'],
  ['CAN', 'Guangzhou Baiyun International Airport', 'Guangzhou', 'CN'],
  ['NRT', 'Narita International Airport', 'Tokyo', 'JP'],
  ['HND', 'Haneda Airport', 'Tokyo', 'JP'],
  ['ICN', 'Incheon International Airport', 'Seoul', 'KR'],
  ['SYD', 'Sydney Airport', 'Sydney', 'AU'],
  ['MEL', 'Melbourne Airport', 'Melbourne', 'AU'],
  ['AKL', 'Auckland Airport', 'Auckland', 'NZ'],
];

export const AIRPORTS: readonly Airport[] = LIST.map(
  ([iataCode, name, city, country]) => ({ iataCode, name, city, country }),
);

const BY_CODE = new Map(AIRPORTS.map((a) => [a.iataCode, a]));

export function airportByCode(code: string | undefined): Airport | undefined {
  return code ? BY_CODE.get(code.toUpperCase()) : undefined;
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Airports matching what someone typed: an exact code first, then cities
 * and names that start with it, then ones that merely contain it.
 */
export function searchAirports(query: string, limit = 10): Airport[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const scored: { airport: Airport; score: number }[] = [];
  for (const airport of AIRPORTS) {
    const code = airport.iataCode.toLowerCase();
    const city = fold(airport.city);
    const name = fold(airport.name);
    let score = 0;
    if (code === q) score = 4;
    else if (city.startsWith(q)) score = 3;
    else if (name.startsWith(q) || code.startsWith(q)) score = 2;
    else if (city.includes(q) || name.includes(q)) score = 1;
    if (score) scored.push({ airport, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.airport);
}
