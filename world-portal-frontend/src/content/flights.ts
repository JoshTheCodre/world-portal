import type { FlightBookingStatus, TravellerType } from "@/features/flights/types";

/**
 * Copy for flight booking (ADR 0018). Prices are in US dollars, paid from the
 * WorldStreet Dollar Account, with an "about ₦" estimate beside them.
 */
export const flights = {
  meta: {
    title: "Book a flight",
    description:
      "Search flights across Nigeria and the world, pay from your WorldStreet wallet, and get your booking code by email.",
  },
  hero: {
    eyebrow: "Flights",
    lead: "Book your flight,",
    accent: "paid from your wallet.",
    body: "Local and international flights at the airlines' own fares. Pay in US dollars from your WorldStreet wallet; if the airline can't issue your ticket, the money goes straight back.",
  },
  /** The flights step in the trip planner (/start), once flights are open. */
  planner: {
    title: "Book your flights",
    body: "Search local and international fares and pay in US dollars from your WorldStreet wallet. If the airline can't issue your ticket, the money goes straight back.",
    /** Used instead of `body` while a passport or visa step is still open. */
    bodyAfterVisa:
      "Search fares now and pay from your WorldStreet wallet, but book once your visa is approved, so you never pay for a ticket you can't use.",
    cta: "Search flights",
  },
  form: {
    from: "From",
    to: "To",
    fromPlaceholder: "City or airport",
    toPlaceholder: "City or airport",
    swap: "Swap from and to",
    depart: "Depart",
    return: "Return",
    oneWay: "One way",
    roundTrip: "Return",
    adults: "Adults",
    children: "Children (2–11)",
    childAge: (n: number) => `Child ${n} age`,
    infants: "Infants (under 2)",
    cabin: "Cabin",
    cabins: {
      economy: "Economy",
      premium_economy: "Premium economy",
      business: "Business",
      first: "First",
    },
    search: "Search flights",
    searching: "Starting search",
    noMatches: "No airports match that.",
  },
  progress: {
    title: "Asking the airlines",
    body: "Fares come back from many airlines at once. This usually takes under a minute.",
    checked: (progress: string) => {
      const match = /^(\d+)\/(\d+)$/.exec(progress);
      return match ? `Checked ${match[1]} of ${match[2]} sources` : progress;
    },
    failed: "The search didn't finish. Please try again.",
    gone: "That search has expired. Search again for current prices.",
  },
  results: {
    title: (n: number) => (n === 1 ? "1 flight" : `${n} flights`),
    sortCheapest: "Cheapest",
    sortFastest: "Fastest",
    anyStops: "Any stops",
    direct: "Direct only",
    oneStop: "Up to 1 stop",
    empty: "No flights for those dates. Try other dates or a nearby airport.",
    emptyTitle: "No flights found",
    direct1: "Direct",
    stops: (n: number) => (n === 1 ? "1 stop" : `${n} stops`),
    select: "Select",
    forTravellers: (seats: number) =>
      seats === 1 ? "Total for 1 seat" : `Total for ${seats} seats`,
    estimate:
      "Prices are in US dollars and include our fee. The exact total is locked when you open a flight.",
    aboutNaira: (amount: string) => `about ${amount}`,
    notPriced:
      "Prices aren't available yet, so flights can't be booked right now. Please check back soon.",
    stale: "These prices are over 20 minutes old and may have changed.",
    searchAgain: "Search again",
    bag: (price: string, estimate: boolean) =>
      `Checked bag ${price}${estimate ? " (est.)" : ""}`,
    seatsLeft: (n: number) => (n === 1 ? "1 seat left" : `${n} seats left`),
  },
  checkout: {
    back: "Back to results",
    title: "Your flight",
    missingSearch: "Open this flight from your search results.",
    priceHolds: (time: string) => `This price holds for ${time}.`,
    expired:
      "This price has expired. Go back and open the flight again for the current price.",
    fare: "Fare",
    fee: (percent: string) => `E-Embassy service fee (${percent}%)`,
    total: "Total",
    aboutNaira: (amount: string) => `About ${amount}. You pay in US dollars.`,
    perSeat: (amount: string, seats: number) =>
      seats === 1 ? `${amount} for 1 seat` : `${amount} a seat × ${seats}`,
    passengers: "Travellers",
    passengersBody:
      "Enter every name exactly as it is printed in the passport. The first traveller must be an adult.",
    passenger: (n: number, type: TravellerType) =>
      `Traveller ${n} · ${{ adult: "Adult", child: "Child", infant: "Infant (on lap)" }[type]}`,
    gender: "Gender",
    genders: { m: "Male", f: "Female" },
    givenName: "First and middle names",
    familyName: "Last name",
    bornOn: "Date of birth",
    nationality: "Nationality",
    passport: "Passport number",
    passportCountry: "Issued by",
    passportIssued: "Date issued",
    passportExpiry: "Expiry date",
    address: "Home address",
    addressBody: "The airline asks for the lead traveller's home address.",
    line1: "Street address",
    city: "City",
    postalCode: "Postal code",
    country: "Country",
    contact: "Contact for the booking",
    contactBody: "We send the booking code and updates here.",
    email: "Email",
    phone: "Phone (international, e.g. +2348012345678)",
    pay: (amount: string) => `Pay ${amount} from wallet`,
    confirmTitle: (amount: string) => `Pay ${amount} from your WorldStreet wallet?`,
    confirmBody: (amount: string) =>
      `We take ${amount} from your WorldStreet Dollar Account now. If the airline can't issue your ticket, the full amount goes straight back to your wallet.`,
    notEnough:
      "Your WorldStreet Dollar Account doesn't have enough for this flight. Add money in WorldStreet, then try again.",
    noChanges:
      "Tickets can't be changed or cancelled on the site. Contact us if your plans change.",
    confirmAction: "Pay and book",
    paying: "Booking with the airline",
    failed: "Booking didn't go through",
  },
  booking: {
    title: "Your booking",
    pnr: "Airline booking code",
    reference: "E-Embassy reference",
    confirmedTitle: "You're booked",
    confirmedBody:
      "Your ticket is issued. Show this booking code and your passport at check-in. We've emailed you the details.",
    checkingTitle: "Checking your payment",
    checkingBody:
      "We're confirming your payment with your WorldStreet wallet. This page updates on its own. If it can't be confirmed, any money taken goes straight back.",
    pendingTitle: "Issuing your ticket",
    pendingBody: (amount: string) =>
      `The airline is issuing your ticket. You've paid ${amount}; if the airline says no, it all comes back to your wallet. This page updates on its own; it usually takes a few minutes, and we'll email you when it's done.`,
    failedTitle: "This booking didn't go through",
    money: {
      none: "Nothing was taken from your wallet.",
      refunding: (amount: string) =>
        `Your ${amount} is on its way back to your wallet.`,
      refunded: (amount: string) => `Your ${amount} is back in your wallet.`,
    },
    cancelledTitle: "Cancelled",
    total: "Total",
    aboutNaira: (amount: string) => `about ${amount}`,
    booked: "Booked",
    passengers: "Travellers",
    help: "Need to change or cancel this flight?",
    contact: "Contact us",
    myFlights: "My flights",
    searchAgain: "Search flights",
  },
  mine: {
    title: "My flights",
    body: "Every flight you've booked on E-Embassy.",
    empty: "You haven't booked a flight yet.",
    emptyTitle: "No flights yet",
    book: "Book a flight",
  },
  status: {
    PENDING_PAYMENT: "Checking payment",
    PAID: "Paid · booking",
    TICKETING: "Issuing ticket",
    CONFIRMED: "Confirmed",
    FAILED: "Didn't go through",
    CANCELLED: "Cancelled",
  } satisfies Record<FlightBookingStatus, string>,
} as const;
