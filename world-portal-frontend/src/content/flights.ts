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
  /** One line over the photo; the promises under the search say the rest. */
  hero: {
    lead: "Book your flight,",
    accent: "paid from your wallet.",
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
    searchShort: "Search",
    searching: "Starting search",
    noMatches: "No airports match that.",
    tripType: "Trip type",
    addReturn: "Add a return",
    /** The one picker for who is flying and in which cabin. */
    travellers: "Travellers and cabin",
    travellersDone: "Done",
    adultsHint: "12 and over",
    childrenHint: "2 to 11",
    infantsHint: "Under 2, on a lap",
    childrenAges: "Children's ages on the day they fly",
    add: (who: string) => `Add ${who}`,
    remove: (who: string) => `Remove ${who}`,
    who: { adults: "an adult", children: "a child", infants: "an infant" },
  },
  /** What sits under the search before anything is searched. */
  landing: {
    trustLabel: "Why book flights here",
    trust: {
      wallet: {
        title: "Pay from your wallet",
        body: "Prices in US dollars, paid straight from your WorldStreet Dollar Account.",
      },
      refund: {
        title: "Your money back if it isn't ticketed",
        body: "If the airline can't issue your ticket, the full amount goes back to your wallet.",
      },
      rules: {
        title: "Know what you're buying",
        body: "See the stops, bags and fare rules we have for each flight before you pay.",
      },
    },
    routesLead: "Popular",
    routesAccent: "routes",
    routesBody: "Pick a route, then choose your dates.",
    /** Popular routes are grouped by whether they leave the country. */
    routeGroups: { local: "Within Nigeria", international: "International" },
    route: (from: string, to: string) => `Search flights from ${from} to ${to}`,
    routes: [
      { from: "LOS", fromCity: "Lagos", to: "ABV", toCity: "Abuja" },
      { from: "LOS", fromCity: "Lagos", to: "PHC", toCity: "Port Harcourt" },
      { from: "LOS", fromCity: "Lagos", to: "KAN", toCity: "Kano" },
      { from: "ABV", fromCity: "Abuja", to: "ENU", toCity: "Enugu" },
      { from: "LOS", fromCity: "Lagos", to: "ACC", toCity: "Accra" },
      { from: "LOS", fromCity: "Lagos", to: "LHR", toCity: "London" },
      { from: "LOS", fromCity: "Lagos", to: "DXB", toCity: "Dubai" },
      { from: "LOS", fromCity: "Lagos", to: "JFK", toCity: "New York" },
    ],
    faqLead: "Flights,",
    faqAccent: "answered.",
    faq: [
      {
        q: "How do I pay for a flight?",
        a: "From your WorldStreet Dollar Account, in US dollars. The price you see already includes our fee, with an estimate in naira beside it.",
      },
      {
        q: "What if the airline can't issue my ticket?",
        a: "The full amount goes straight back to your WorldStreet wallet. Your booking page shows each step, and we email you when it's done.",
      },
      {
        q: "How long is a price held?",
        a: "When you open a flight we hold its price for 15 minutes while you fill in the travellers. If it runs out, get a new price; what you typed stays.",
      },
      {
        q: "Can I see bags and fare rules before I pay?",
        a: "Yes. Open Details on any flight to see each leg, the checked bag and the refund and change rules the airline shares. Where a rule isn't listed, we say so.",
      },
      {
        q: "Can I change or cancel a ticket?",
        a: "Not on the site yet. Contact us if your plans change and we'll help with the airline.",
      },
      {
        q: "What do I need to book?",
        a: "Your WorldStreet account, each traveller's passport details, and a passport that is still valid after the trip ends.",
      },
    ],
  },
  progress: {
    title: "Asking the airlines",
    /** Read out while the placeholder flights shimmer. */
    loading: "Loading flights…",
    body: "Fares come back from many airlines at once. This usually takes under a minute.",
    /**
     * LetsFG's progress line is written for developers ("49 offers so far,
     * still enriching Google Flights, 3 connectors running"). Only the count
     * is ours to show; anything else falls back to the plain body.
     */
    checked: (progress: string) => {
      const found = /(\d+)\s+offers?\b/i.exec(progress);
      if (found && Number(found[1]) > 0) {
        const n = Number(found[1]);
        return n === 1 ? "Found 1 flight so far…" : `Found ${n} flights so far…`;
      }
      const match = /^(\d+)\/(\d+)$/.exec(progress.trim());
      return match
        ? `Checked ${match[1]} of ${match[2]} airlines…`
        : "Fares come back from many airlines at once. This usually takes under a minute.";
    },
    failed: "The search didn't finish. Please try again.",
    gone: "That search has expired. Search again for current prices.",
  },
  results: {
    title: (n: number) => (n === 1 ? "1 flight" : `${n} flights`),
    /** Filters the results: flights inside one country, or across a border. */
    scope: {
      label: "Local or international",
      all: "All",
      local: "Local",
      international: "International",
    },
    /** The filter hid every flight in the search. */
    scopeEmpty: (kind: string) => `No ${kind.toLowerCase()} flights in this search`,
    scopeEmptyBody: (other: string) =>
      `Every flight here is ${other.toLowerCase()}. Show all to see them.`,
    showAll: "Show all flights",
    /** Results come 10 to a page. */
    pages: {
      label: "Result pages",
      showing: (first: number, last: number, total: number) =>
        `Showing ${first}–${last} of ${total} flights`,
      previous: "Previous",
      next: "Next",
      page: (n: number) => `Page ${n}`,
    },
    /** The folded search, above the results. */
    summary: {
      oneWay: "One way",
      travellers: (adults: number, children: number, infants: number) =>
        [
          adults === 1 ? "1 adult" : `${adults} adults`,
          children ? (children === 1 ? "1 child" : `${children} children`) : null,
          infants ? (infants === 1 ? "1 infant" : `${infants} infants`) : null,
        ]
          .filter(Boolean)
          .join(", "),
      change: "Change search",
      close: "Close",
      /** Whether the trip leaves the country, beside the route. */
      kind: { local: "Local flight", international: "International" },
      within: (country: string) => `within ${country}`,
      between: (from: string, to: string) => `${from} to ${to}`,
      /** International trips only. The passport is a guess, so it is asked. */
      visaFree: (from: string, to: string) =>
        `Passport from ${from}? No visa needed for ${to}.`,
      visaNeeded: (from: string, to: string) =>
        `Passport from ${from}? ${to} needs a visa or travel approval.`,
      visaCheck: "Check and apply",
    },
    sortBy: "Sort flights",
    /** Tags on the single cheapest and fastest flight in the list. */
    tagCheapest: "Cheapest",
    tagFastest: "Fastest",
    sortCheapest: "Cheapest",
    sortFastest: "Fastest",
    sortEarliest: "Earliest",
    details: {
      show: "Details",
      hide: "Hide details",
      flight: (carrier: string, number: string) => `${carrier} ${number}`.trim(),
      layover: (place: string, time: string) =>
        time ? `Change planes in ${place} · ${time}` : `Change planes in ${place}`,
      baggage: "Baggage",
      checkedBag: (price: string, estimate: boolean) =>
        `Checked bag: ${price}${estimate ? " (estimate)" : ""}`,
      noCheckedBag: "Checked bag: not listed for this fare",
      rules: "Fare rules",
      refunds: "Refunds",
      changes: "Changes",
      unknownRule: "Not listed for this fare",
      estimate: "These are estimates; the airline's own rules apply.",
    },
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
      "This price has expired. Get a new price to carry on; what you typed stays.",
    newPrice: "Get a new price",
    gettingPrice: "Getting a new price",
    priceSame: "Same price, held for you again.",
    priceChanged: (from: string, to: string) =>
      `The price changed from ${from} to ${to}. Check it before you pay.`,
    /** When the held price runs out: carry on with a new one, or search again. */
    priceEnded: {
      title: "Your held price has run out",
      body: "We hold a price for 15 minutes. Get a new one to carry on; everything you typed stays.",
      tooOld:
        "These fares are too old to price again. Start a new search to see today's prices.",
      newSearch: "Start a new search",
      notNow: "Not now",
    },
    heldFor: (time: string) => `Price held for ${time}`,
    heldEnded: "Price hold ended",
    payNow: "Pay now",
    /** Numbered steps, in order (Wakanow-style progress, our own words). */
    steps: {
      flight: "Your flight",
      travellers: "Travellers",
      contact: "Contact",
      pay: "Pay",
      label: "Checkout steps",
      number: (n: number) => `Step ${n}: `,
      done: "done",
      todo: "to do",
    },
    payLocked: "Fill in the travellers and contact details to pay.",
    phoneCode: "Country code",
    phoneNumber: "Phone number",
    phoneHint: "We text you if the airline changes your flight.",
    /** Shown instead of an error when the wallet is short (HTTP 402). */
    lowBalance: {
      title: "Top up to book this flight",
      need: (amount: string) => `You need ${amount}`,
      body: "Your WorldStreet Dollar Account is a little short for this flight. Nothing was taken. Add money in WorldStreet, then come back here: your details are saved.",
      topUp: "Add money in WorldStreet",
      retry: "I've added money, pay now",
      newTab: "(opens in a new tab)",
    },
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
    pay: (amount: string) => `Pay ${amount} from wallet`,
    confirmTitle: (amount: string) => `Pay ${amount} from your WorldStreet wallet?`,
    confirmBody: (amount: string) =>
      `We take ${amount} from your WorldStreet Dollar Account now. If the airline can't issue your ticket, the full amount goes straight back to your wallet.`,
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
    /** The progress tracker on a live booking. */
    tracker: {
      label: "Booking progress",
      paid: "Paid",
      ticketing: "Issuing ticket",
      confirmed: "Confirmed",
      done: "done",
      now: "in progress",
      next: "next",
    },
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
