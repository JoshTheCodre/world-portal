# ADR 0018: Flights with LetsFG, Paid from the WorldStreet Wallet

* **Status:** Approved (by the product owner in chat, 2026-12-06). Revision 3, changing how customers pay (the WorldStreet wallet's real API, in US dollars). Revision 2 was approved by the product owner in chat on 2026-12-05; revision 1, *Flights with Duffel*, was approved 2026-11-19 but never shipped (see §3).
* **Date:** 2026-12-04; revision 3 on 2026-12-06
* **Author(s):** AI Agent & Development Team
* **Related:**
  * [ADR 0014](./0014-worldstreet-applicant-authentication.md): applicants sign in with WorldStreet / Clerk.
  * [ADR 0004](./0004-payment-transaction-management.md): payments.
  * [ADR 0016](./0016-admin-finance-and-team-actions.md): serializable money writes.
  * [ADR 0017](./0017-admin-case-workflow.md): status transition tables.

> **What revision 3 changes** (product owner, 2026-12-06: "if its possible both or they choose", then "Yes, go ahead"):
>
> * **The wallet API exists, but not the one we asked for.** The hold API in revision 2's Appendix A was never built. Every WorldStreet platform (academy, prediction market, shop, Vivid) uses the wallet's charge and refund calls with a service token. We use the same (§4.11, Appendix A).
> * **Customers pay in US dollars** from their WorldStreet Dollar Account. The wallet lets platforms charge dollars only; naira sits in each user's own bank account, which no platform can charge.
> * **Naira is still shown** ("about ₦57,120") when staff set a rate, and every quote and booking records its currency, so a naira option can be added when the wallet supports it (D7).
> * **Charge, then refund on failure**, instead of hold then capture. `PAYMENT_HELD` becomes `PAID`. When the wallet team shares its dollar hold calls, we can switch back.
> * **Pricing:** our fee is a percentage of the USD fare. The naira rate becomes optional (display only).
> * **Data:** the money columns move from naira to USD (§4.7). The flight tables are empty, so no data is lost.

---

## 1. Context & Problem Statement

The site's "Flights & Hotels" section has been "coming soon" since launch. E-Embassy's applicants are mostly getting a visa to travel abroad, so the flight is the next step after the visa.

Customers pay **from their WorldStreet wallet** (product owner, 2026-11-18). Revision 2 assumed naira and a hold API that the wallet team would build. Revision 3 uses what the wallet already offers (verified from the code of four WorldStreet projects on 2026-12-06, Appendix A):

* platforms charge a user's **Dollar Account** and refund the charge, server-to-server, with a per-platform service token;
* the wallet also has dollar holds (the shop checkout uses them), but no code we have shows their calls;
* naira lives in each user's Wema bank account. There is no platform charge in naira.

**Why the provider changed:**

* **Amadeus** closed its self-service APIs (July 2026).
* **Duffel**, approved in revision 1, does not accept a company incorporated in Nigeria: Nigeria is missing from its sign-up form.
* **Tiqwa** asked for a $3,000 one-time fee, which the manager declined.
* **LetsFG** was chosen to try (product owner, 2026-12-04). Its Developer API is for businesses that book for their own customers:
  * self-serve sign-up by email;
  * a free sandbox with fake data and simulated bookings;
  * no setup fee, no booking fee, no transaction fee;
  * the ticket price it quotes is the price charged.
  * Its booking agents buy the ticket from the airline or a booking site, so E-Embassy needs no IATA licence.

**Facts verified against the API on 2026-12-04** with the company's key:

* The account works and has 200 free searches.
* A sandbox search returns offers. A sandbox booking walked `authorised → booking_in_progress → completed` and returned a PNR in about 30 seconds (fast mode).
* A live search answers `402 payment_method_required` until the account has a payment set-up (§4.9).

**Live check on 2026-12-05** with the company's own account: `balance` set-up, $5.00 funded, search enabled. Real searches for 20 January 2027 completed in about a minute:

* **Lagos → Abuja:** Air Peace from $86 and United Nigeria from $94, nonstop. Nigerian domestic airlines are covered.
* **Lagos → London:** RwandAir from $400; Royal Air Maroc, Air France and KLM from about $720, one stop.

**Sandbox booking on 2026-12-06** through the real backend and database, with the test wallet: search (50 offers), quote, payment, `TICKETING`, then `CONFIRMED` with a PNR after about a minute, and the confirmation email. This found that LetsFG needs the phone's country (§4.3).

**Scope of v1:**

* **In:** international and domestic flights wherever LetsFG has inventory; one-way and return; cabins economy to first; adults, children and infants.
* **Out:**
  * Hotels. LetsFG sells them, but its rule of one service per traveller per 24 hours needs its own design.
  * Self-service cancellation (LetsFG has no cancellation API, §4.6).
  * Paying in naira (D7).

## 2. Decision Drivers

* **D1: Charged once, refunded in full on failure.** A user is charged exactly once per booking. A booking that does not end in an issued ticket is refunded in full, automatically. Money taken is never kept on a guess.
* **D2: Price honesty.** The amount shown before "Pay" is the amount taken. If the price goes up during booking, the booking is declined and refunded, never charged more.
* **D3: Secrets stay on the server.** The LetsFG key and the wallet token never reach the browser (the BFF rule, CLAUDE.md). The wallet token can charge any WorldStreet user, so it is the most sensitive secret we hold.
* **D4: Build now, plug in later.** The LetsFG sandbox and a stand-in wallet let the whole flow be built and tested before E-Embassy's wallet token exists and before the company funds LetsFG.
* **D5: Minimal personal data.** Passport numbers and home addresses go to LetsFG for ticketing. E-Embassy does not store them.
* **D6: Admin-owned pricing.** As in WorldStreet's prediction market, staff set our fee (and optionally the naira display rate) in the admin, with history. With no pricing set, nothing is priced.
* **D7: Ready for a currency choice.** Customers pay in dollars today. Every quote and booking records the currency it is charged in, and the wallet port says which currencies it can charge, so naira can be offered beside dollars without reworking the flow.

## 3. Considered Options

**Provider:**

1. **Amadeus Enterprise.** Rejected: contract, IATA or consolidator, months of lead time.
2. **Duffel** (revision 1). Rejected: Nigerian companies cannot sign up.
3. **Tiqwa.** Rejected: $3,000 one-time fee.
4. **Tripgic.** Kept as backup: a paid plan, and LCC only on the cheapest plan.
5. **Wakanow API.** Long-term local option; to be asked by management.
6. **LetsFG Developer API + WorldStreet wallet (chosen).**

**Payment (revision 3):**

1. **Wait for the hold API of revision 2's Appendix A.** Rejected: nobody is building it, and the wallet already has a working platform API.
2. **Charge naira.** Not possible today: no platform can charge a user's naira.
3. **Charge naira-priced bookings in dollars at our rate.** Rejected: the customer would see "₦57,120" and lose dollars, which reads as a bait and switch.
4. **Dollar holds (hold, then capture).** Best for D1, and the wallet has them, but we don't have the calls. Later, when the wallet team shares them.
5. **Charge dollars, refund on failure (chosen).** The calls every WorldStreet platform already uses, and LetsFG bills us in dollars too, so E-Embassy carries no exchange-rate risk.

## 4. Proposed Architecture & Design

### 4.1 Pieces

```
Browser ──► Next.js BFF (/api/flights/*, applicantBackend(): forwards the Clerk token)
              │
              ▼
        NestJS `flights` module ──► LetsFgClient ──► letsfg.co/developers/api/v1 (X-API-Key)
              │                │                     └─ /sandbox/* paths when LETSFG_MODE=sandbox
              │                └──► WalletPayments port ──► worldstreet-wallet (X-Wallet-Service-Token, §4.11)
              ▼                                        └──► TestWalletPayments (never with live LetsFG)
        Prisma: FlightSearch, FlightQuote, FlightBooking, FlightPricing
```

**Code** (`src/flights/`):

* `FlightsController`: applicant, `ClerkAuthGuard` + `FlightsEnabledGuard`.
* `FlightsAdminController`: `ExternalAuthGuard` + `RolesGuard`.
* `FlightsService`.
* `letsfg/letsfg.client.ts` and `letsfg/letsfg.types.ts`.
* `airports.ts`: the built-in airport list (§4.2).
* `phone-country.ts`: the phone's country for LetsFG (§4.3).
* `pricing.ts`.
* `wallet/*`: the charge-based port and its three implementations (§4.11).
* `FlightsReconciler`.

**Removed:** `duffel/*`, `DuffelWebhookController`, and `rawBody` in `main.ts`. LetsFG has no webhooks; we poll.

**Config:**

* `LETSFG_API_KEY`: server only, never logged.
* `LETSFG_MODE`: `sandbox` (default) or `live`.
* `LETSFG_SANDBOX_SCENARIO` and `LETSFG_SANDBOX_SPEED`: dev only.
* `FLIGHTS_ENABLED`: default off.
* `WALLET_API_URL` (e.g. `https://wallet-api.worldstreetgold.com`) and `WALLET_SERVICE_TOKEN`. The token name matches the academy and the prediction market; it replaces revision 2's `WALLET_EMBASSY_TOKEN`.
* `FLIGHTS_TEST_WALLET_BALANCE_USD`: dev only; replaces `FLIGHTS_TEST_WALLET_BALANCE_NGN`.
* **Dropped:** `DUFFEL_*`, `FLIGHTS_FX_RATES` and `FLIGHTS_SERVICE_FEE_PERCENT`. The fee and rate are admin-set (§4.4).

**Safety rule:** `LETSFG_MODE=live` is never paired with `TestWalletPayments`. Without the WorldStreet wallet, live mode gets an unavailable wallet: every booking is refused before anything is charged, and an error is logged at start-up. Real tickets are never bought against a pretend wallet (D1).

### 4.2 Search (asynchronous)

1. **`POST /flights/searches`** takes `{ origin, destination, departureDate, returnDate?, adults, childAges?, infants?, cabinClass?, maxConnections? }`.
   * The existing validation applies, plus the per-user limit.
   * We call LetsFG `POST /flights/search/async` with:
     * `currency: "USD"`;
     * `children` equal to the number of child ages;
     * `cabin_class` mapped economy→M, premium_economy→W, business→C, first→F;
     * `max_stopovers`.
   * We create a `FlightSearch` row owned by the caller and return `{ searchId, status }`.
   * Sandbox has no async search. There the call is the blocking sandbox search, and the row is complete at once.
2. **`GET /flights/searches/:id`** (owner only):
   * While the search runs, it asks LetsFG `GET /flights/results/{search_id}`, at most once every 5 seconds per search.
   * On `complete`, the trimmed offers are stored on the row. Result polling at LetsFG expires 10 minutes after completion, so the stored copy is what the results page and the quote read.
   * The response is `{ status: searching | complete | failed, progress?, offers[] }`.
   * Results older than 20 minutes are shown as stale: "Prices may have changed: search again".
3. **Offer view:** our stable shape, with no LetsFG internals.
   * Fields:
     * id;
     * airline names and codes;
     * outbound and inbound segments (flight number, airports, **airport-local** times, duration);
     * stops;
     * the 1-bag price where LetsFG gives one;
     * conditions (refundable / changeable), marked "estimate" when LetsFG says so;
     * seats left;
     * per-seat price and party total in USD;
     * the price with our fee, in USD, from the current pricing (§4.4), and the naira estimate when a rate is set.
   * Durations come from `duration_seconds`, never from subtracting two local times.
4. **Airports:**
   * Live mode uses LetsFG `GET /flights/locations/{query}`.
   * The sandbox lookup is a stub, so there (and when the live lookup fails) we use a built-in list of the main airports.

**Search cost:** look-to-book. 200 free searches after every completed booking, then $5 per 500. The per-user limit stays, and search needs a WorldStreet sign-in.

### 4.3 Choose, quote and book

1. **Quote.** `POST /flights/offers/:offerId/quote { searchId }` (owner only):
   * Reads the offer from the stored search.
   * Seats = adults + children; a lap infant takes no seat.
   * Offer total (USD) = `price × seats`.
   * Our fee and the total are locked from the **latest** `FlightPricing` row (§4.4), with `chargeCurrency: "USD"`.
   * Saved as a `FlightQuote`, valid **15 minutes**, and never past 6 hours after the search (LetsFG's bookable window).
   * No pricing row means `503`: "Flights aren't priced yet".
2. **Passengers.** Every traveller gives:
   * given name and family name;
   * gender;
   * date of birth;
   * nationality;
   * passport number, issuing country, expiry and **issue** date.

   The lead traveller also gives:
   * contact email and phone. LetsFG also wants the phone's country (`phone_country`); we work it out from the number, falling back to the address country, so the customer isn't asked;
   * home address (line 1, city, postal code, country). The address is sent with each traveller, because airline checkouts ask for it.

   Passenger type is decided by date of birth on the travel date (under 2 = lap infant, under 12 = child). There is no separate title field: LetsFG derives it from gender.
3. **Pay & book.** `POST /flights/bookings { quoteId, contact, address, passengers }`:
   1. The quote must exist, belong to the caller (`clerkUserId`) and not be expired. Otherwise 404 or 409.
   2. Create `FlightBooking` in `PENDING_PAYMENT` with our reference `EF-XXXXXX`.
   3. `wallet.charge(...)` for the quote's total, in cents, with the idempotency key `embassy-flight-EF-XXXXXX` (§4.11):
      * charged → store `walletChargeId` → `PAID`;
      * not enough money → `402` "Your Dollar Account doesn't have enough for this flight", and the booking is `FAILED` with nothing taken;
      * a definite refusal → `FAILED`, nothing taken;
      * **outcome unknown** (timeout, 5xx) → retry the same charge twice within about 5 seconds; the wallet dedupes on the key, so a retry can't charge twice. Still unknown → the booking stays `PENDING_PAYMENT`, is **never sent to LetsFG**, and the reconciler settles it (§4.5).
   4. Call LetsFG `POST /flights/book` with `{ search_id, offer_id, passengers, contact_email, idempotency_key: reference, want_seat: false }`. In sandbox, the call also carries `{ sandbox: { scenario, speed } }`.
   5. Then, depending on the answer:

      | LetsFG answer | Our action | Booking ends | Customer sees |
      |---|---|---|---|
      | **202** | Store `providerBookingId`. Check `held.amount` against the quote's USD fare. Above it (tolerance 1 cent): call `POST /flights/bookings/{id}/stop`, refund. | `TICKETING`, or `FAILED` if the price went up | Price went up → "The price went up while we were booking. Your $X is back in your wallet." |
      | **400** `missing_fields` / `invalid_fields` | Refund; log at `error` level (our form should prevent this) | `FAILED` | A plain message naming the fields, and the refund |
      | **402** `balance_short` / `payment_method_required` / `approval_needed` / `payment_setup_needed` / `payment_declined` | Refund; `needsAttention = true` | `FAILED` | "We couldn't book this right now. Your $X is back in your wallet." Our LetsFG account needs money or set-up (§4.9). |
      | **404**, **409** `offer_stale` / `fare_unavailable` / `package_blocked` | Refund | `FAILED` | "This fare is no longer available. Your $X is back in your wallet. Search again." |
      | **Timeout / 5xx / no answer** | Keep the money; the reconciler finishes it (§4.5) | stays `PAID` | "Booking with the airline" |

      **Refund** means `wallet.refund(...)` with the key `embassy-flight-EF-XXXXXX-refund`. Confirmed → `refundedAt` is set. Refused or unknown → the booking still ends `FAILED`, with `needsAttention`, and the reconciler retries until it is confirmed. Until then the customer sees "Your $X is on its way back to your wallet".
4. **Ticketing** usually takes 4–11 minutes. The booking page says so: "You can leave this page; we'll email you." The reconciler (§4.5) finishes it.

**Status machine** (`FlightBookingStatus`):

* `PENDING_PAYMENT → PAID → TICKETING → CONFIRMED`.
* `FAILED` is reachable from the first three. A `FAILED` booking that was charged carries `refundedAt` once the refund is confirmed.
* `CANCELLED` is reserved for a later staff action and not used in v1.
* Moves outside the table are refused (409), as in ADR 0017.

### 4.4 Price in US dollars, naira shown (admin-set, D6)

**`FlightPricing` is an append-only history.** Each row holds:

* `serviceFeePercent`: 0–50, required;
* `usdRate`: naira per US dollar, **optional**, used only to show "about ₦…";
* `setByEmail`;
* `note?`;
* `createdAt`.

The newest row applies. Rows are never edited, so every quote can point at the row it used.

**The formula** (USD, rounded half-up to the cent):

* `fare = offerTotalUsd`
* `serviceFee = round(fare × serviceFeePercent / 100)`
* `total = fare + serviceFee`: what is charged
* `nairaEstimate = round(total × usdRate)` to the naira, only when a rate is set. It is shown as "about ₦57,120" and never charged.

The quote shows the breakdown (fare, fee, total) and how long it holds.

**Endpoints:**

* `GET /flights/admin/pricing` (MANAGER, STAFF): the current row and the last 20.
* `POST /flights/admin/pricing` (MANAGER only): `{ serviceFeePercent, usdRate?, note? }`.

A sanity range is enforced when a rate is given: 100 < usdRate < 100,000.

### 4.5 Reconciliation (every 30 seconds while flights are enabled)

* **`PENDING_PAYMENT` rows older than 1 minute** (the charge outcome was unknown):
  * Repeat the charge with the **same idempotency key**. The wallet returns the original charge if there was one.
  * A charge comes back → refund it at once → `FAILED` ("We couldn't confirm your payment in time. Your $X is back in your wallet."). The booking is never sent to LetsFG, because its passenger details may already be gone (D5).
  * A definite refusal or not enough money → `FAILED`, nothing taken.
  * Still unknown after 30 minutes → `needsAttention`; keep trying.
* **`TICKETING` rows:** call `GET /flights/bookings/{providerBookingId}`, each row at most every 20 seconds.
  * `completed` with a `pnr` → `CONFIRMED`. Store the PNR and LetsFG's `charged_amount`, then send the confirmation email. There is no capture step: the money was taken at `PAID`.
  * `failed` → refund → `FAILED` with a plain reason; send the "not booked, money back" email.
  * `needs_attention`: a person at LetsFG is on it. Set `needsAttention` and keep polling.
  * An open `question`:
    * `price_change` → answer `skip` (D2);
    * `extra` → `skip`;
    * `seat` → `skip`.
    * Always echo `round`.
* **`PAID` rows older than 2 minutes with no `providerBookingId`:**
  * Repeat `POST /flights/book` with the **same idempotency key**. LetsFG then returns the existing booking or creates it once.
  * The repeat needs the original request, passports included. Passports are never stored (D5), so the request is kept **in memory only**, for this purpose.
  * After a restart that request is gone. The booking is not retried; it keeps the money and is flagged `needsAttention` after 30 minutes, so staff check LetsFG and either finish it or refund it (D1).
  * A definite refusal → refund → `FAILED`.
  * Unresolved after 30 minutes → `needsAttention`.
* **`TICKETING` for more than 30 minutes** → `needsAttention`; keep polling.
* **`FAILED` rows that were charged and have no `refundedAt`** → retry the refund (a replay is a no-op on the wallet's side), and keep `needsAttention` until it is confirmed.
* **The customer's own booking page** refreshes its booking through the same code, at most every 15 seconds, so they see the result without waiting for the timer.

Writes run inside `serializable()` (ADR 0016 §4.3a). Calls to LetsFG and the wallet run outside the transaction, and each step records its result before the next.

### 4.6 Changes and cancellations

LetsFG has **no flight cancellation or refund API**. Its only control is `stop`, which works until the seller has been paid.

* **v1:**
  * The customer's booking page says "Need to change or cancel? Contact support", with the reference.
  * Refund conditions are shown as the airline states them, in plain words, before payment.
  * Support handles the request with LetsFG and the airline, following the airline's rules (product owner, 2026-11-19).
* **Removed** from revision 1: `cancellation-quote` and `cancel`.
* The wallet's refund is full only. A partial refund decided by support later would use a wallet credit (`POST /v1/wallet/{userId}/credits`); that is out of v1.

### 4.7 Data

**Revision 3 changes** to the tables revision 2 created. On the live database `FlightSearch`, `FlightQuote` and `FlightBooking` are empty (the sandbox test rows were deleted on 2026-12-06). `FlightPricing` holds one test row (1600 NGN/USD, 5%), which stays valid.

* `FlightBookingStatus`: `PAYMENT_HELD` becomes `PAID`.
* `FlightPricing.usdRate` becomes optional.
* `FlightQuote`:
  * removed: `fxRate`, `nairaTotal`;
  * `serviceFee` is now in USD;
  * added: `totalAmount Decimal(12,2)` (USD charged), `chargeCurrency String @default("USD")`, `nairaRate Decimal(14,6)?`, `nairaEstimate Decimal(14,2)?`.
* `FlightBooking`:
  * removed: `fxRate`, `nairaTotal`, `walletHoldId`, `walletPaymentId`, `refundNaira`;
  * `serviceFee` is now in USD;
  * added: `serviceFeePercent`, `totalAmount`, `chargeCurrency`, `nairaRate?`, `nairaEstimate?` (as on the quote), `walletChargeId String? @unique`, `refundedAt DateTime?`.

The resulting models:

```prisma
enum FlightBookingStatus { PENDING_PAYMENT PAID TICKETING CONFIRMED FAILED CANCELLED }
enum FlightSearchStatus  { SEARCHING COMPLETE FAILED }

model FlightSearch {
  id               String             @id @default(uuid())
  clerkUserId      String
  providerSearchId String             @unique
  origin           String
  destination      String
  departureDate    String             // YYYY-MM-DD
  returnDate       String?
  adults           Int
  children         Int                @default(0)
  infants          Int                @default(0)
  cabinClass       String?
  status           FlightSearchStatus @default(SEARCHING)
  offers           Json?              // trimmed offer views + per-seat USD price
  progress         String?
  lastPolledAt     DateTime?
  completedAt      DateTime?
  createdAt        DateTime           @default(now())
  @@index([clerkUserId, createdAt])
}

model FlightPricing {
  id                String   @id @default(uuid())
  serviceFeePercent Decimal  @db.Decimal(5, 2)
  usdRate           Decimal? @db.Decimal(14, 6)  // naira per USD, display only
  setByEmail        String
  note              String?
  createdAt         DateTime @default(now())
  @@index([createdAt])
}

model FlightQuote {
  id                String   @id @default(uuid())
  clerkUserId       String
  searchId          String   // FlightSearch.id
  offerId           String
  seats             Int
  offerAmount       Decimal  @db.Decimal(12, 2)   // party fare, USD
  offerCurrency     String
  pricingId         String   // FlightPricing.id used
  serviceFeePercent Decimal  @db.Decimal(5, 2)
  serviceFee        Decimal  @db.Decimal(12, 2)   // USD
  totalAmount       Decimal  @db.Decimal(12, 2)   // USD, what is charged
  chargeCurrency    String   @default("USD")
  nairaRate         Decimal? @db.Decimal(14, 6)
  nairaEstimate     Decimal? @db.Decimal(14, 2)
  offer             Json     // the offer view, for the checkout page
  expiresAt         DateTime
  createdAt         DateTime @default(now())
  @@index([clerkUserId])
}
```

**`FlightBooking`** keeps revision 2's other fields (reference, owner, status, search and offer ids, LetsFG ids and state, PNR, route, times, airline, passenger names, contact email, `offerAmount`, `offerCurrency`, `chargedAmount`, `failureReason`, `needsAttention`, timestamps), with the money fields above.

Passport numbers and addresses are not stored (D5).

**Rollout:** the SQL is reviewed first and applied to the live database only with the product owner's approval, as on 2026-11-17 and 2026-12-06. Columns are dropped only on the empty tables; the pricing row keeps its values.

### 4.8 Site & admin

**Site:**

* The flights CTA opens `/flights`, which requires WorldStreet sign-in.
* Search shows a progress state: "Checking airlines…", with how many sources are done.
* Results can be sorted and filtered. Each flight shows its price in dollars, and "about ₦…" under it when a rate is set.
* The checkout has the passport, nationality and address fields, and the breakdown in dollars: fare, our fee (x%), total.
* The pay step:
  * button "Pay $35.70 from wallet";
  * confirm dialog: "We take $35.70 from your WorldStreet Dollar Account now. If the airline can't issue your ticket, the full amount goes straight back to your wallet."
* The booking page:
  * `PENDING_PAYMENT`: "Checking your payment";
  * `PAID` / `TICKETING`: auto-refreshes ("usually 4–11 minutes"), "You've paid $35.70; if the airline says no, it all comes back";
  * `CONFIRMED`: the PNR;
  * `FAILED`: a friendly reason and where the money is: "Nothing was taken", "Your $35.70 is on its way back to your wallet" or "Your $35.70 is back in your wallet".
* "My flights" lives in the applicant area.
* There is no cancel button (§4.6).
* The emails show dollar amounts; the "not booked" email says the money is back.

**Admin:**

* "Flight bookings" list and detail (MANAGER, STAFF), read-only, with the `needsAttention` flag, LetsFG's state, the amount paid in USD, the wallet charge id and whether it was refunded. The CSV has the same columns.
* **Flight pricing card:** the current fee and naira display rate, a "Change" form (manager only; fee required, rate optional) and the history.
* **Provider card:** mode (sandbox / live), which wallet is connected, whether LetsFG payment is set up, the LetsFG balance and free searches left (from `GET /agents/me`).

### 4.9 Paying LetsFG (operations)

The company picks a payment set-up on the LetsFG portal once. This is an owner action, not done from code.

* **`balance` (chosen 2026-12-05):**
  * prepaid USD, topped up by **SWIFT bank transfer** from a dollar (domiciliary) account, with the account's `LFG-…` reference;
  * no card needed;
  * a booking that fails goes back to the balance.
* **Alternative:** `auto_card` or `approve_card` with a company card that pays in dollars. Every card payment goes through 3-D Secure.

LetsFG's bank account belongs to a small Polish company, MENTAL BALANCE SP Z O O. Keep the balance near what upcoming bookings need, and watch it on the admin provider card. A `balance_short` answer fails the booking safely, refunds the customer and flags it.

Customers pay us in dollars and LetsFG bills us in dollars, so our fee is the margin and there is no exchange-rate exposure. Moving the dollars collected in WorldStreet to the LetsFG balance is a finance task outside this ADR.

### 4.10 Logging & security

* NestJS `Logger` only. Logs carry the booking reference, status, LetsFG state, the wallet charge id and the wallet's answer code. Never names, passport data, addresses, the LetsFG key or the wallet token.
* The LetsFG key is server-only and rotated after go-live testing, since it was shared in chat on 2026-12-04.
* The wallet token can charge any WorldStreet user (Appendix A). Only `POST /flights/bookings` and the reconciler charge or refund, always for the caller's own quote or booking. The token lives in the backend's environment only.
* Search is rate-limited per user. Every applicant endpoint checks ownership by `clerkUserId`.

### 4.11 The WorldStreet wallet (charge mode)

**The port** (`wallet/wallet-payments.ts`), replacing revision 2's hold, capture and release:

```ts
interface WalletPayments {
  readonly kind: 'worldstreet' | 'test' | 'unavailable';
  /** What this wallet can charge. ['USD'] today (D7). */
  readonly currencies: readonly ('USD' | 'NGN')[];
  charge(input: {
    clerkUserId: string;
    currency: 'USD' | 'NGN';
    amountMinor: number;          // cents (or kobo)
    description: string;          // "E-Embassy flight EF-XXXXXX (LOS → LHR)"
    reference: string;            // EF-XXXXXX
    idempotencyKey: string;
  }): Promise<{ chargeId: string } | { insufficientFunds: true }>;
  refund(input: { clerkUserId: string; chargeId: string; reason: string; idempotencyKey: string }): Promise<void>;
  status(input: { clerkUserId: string; chargeId: string }): Promise<'succeeded' | 'refunded' | 'unknown'>;
}
```

`charge` and `refund` throw `WalletRefusedError` when the wallet definitely said no, and `WalletOutcomeUnknownError` when it is not known whether money moved.

**Implementations:**

* `WorldStreetWalletPayments`: the real wallet (Appendix A), used when `WALLET_API_URL` and `WALLET_SERVICE_TOKEN` are both set.
* `TestWalletPayments`: an in-memory Dollar Account per user, starting at `FLIGHTS_TEST_WALLET_BALANCE_USD`. Development and sandbox only.
* `UnavailableWalletPayments`: refuses everything. Used when live LetsFG has no real wallet.

**How the real wallet's answers are read** (the prediction market's rule):

* `{ ok: true, … }` → done.
* `{ ok: false, code, error }` with a 4xx status → **definite**: nothing happened. `INSUFFICIENT_BALANCE` (409), or a message saying "insufficient", means not enough money.
* Anything else (no answer in 15 seconds, a network error, a 5xx, a body that isn't the wallet's) → **unknown**. The money may or may not have moved, so we never act as if it did not (§4.3, §4.5).

**Customer consent.** The wallet has no PIN or confirm screen for platform charges; the academy, the prediction market and the shop work the same way. Consent is the signed-in customer pressing "Pay and book" for a quote they own, and the charge appears in their WorldStreet history as "E-Embassy flight EF-XXXXXX", stamped with our platform name.

**Later, without changing the flow:**

* **Dollar holds.** When the wallet team shares its hold calls, the port gains hold, capture and release, `PAID` reads "held", and the copy goes back to "nothing is taken until your ticket is issued".
* **Naira.** When the wallet can charge naira, its `currencies` include `NGN`. The quote then offers both totals (NGN = round(USD total × rate) to the kobo, so the rate becomes required for naira), the customer picks at checkout, and `chargeCurrency` records it. A naira sale carries exchange-rate risk, because LetsFG still bills us dollars, so the rate should include a margin.

## 5. Consequences

* **Positive:**
  * real flights with no licence, setup fee or booking fee;
  * test fully today in the sandbox;
  * the wallet side needs **no new code**: only a service token for E-Embassy;
  * dollars in, dollars out: no exchange-rate risk for E-Embassy.
* **Negative:**
  * the money leaves the customer's wallet at "Pay" and comes back if the booking fails, instead of being held. Customers see two lines in their history for a failed booking;
  * customers who hold only naira must add dollars first. WorldStreet lets a card top-up of the Dollar Account be paid in naira.
* **Dependencies.** Customers cannot book until:
  * (a) the wallet admin registers `embassy:<token>` in the wallet service's `WALLET_SERVICE_TOKENS`, and we set `WALLET_API_URL` and `WALLET_SERVICE_TOKEN`;
  * (b) the company tops up the LetsFG balance (it holds $5 today);
  * (c) staff set the real fee (and, if wanted, the naira rate).
* **Ticketing takes minutes, not seconds.** The design absorbs this with a "booking in progress" state and emails.
* **Operational:**
  * someone watches the LetsFG balance;
  * someone handles `needsAttention` bookings (including refunds the wallet did not confirm) and customer change or cancel requests through support.
* **Risk:** LetsFG is a young, small company. Keep a small balance, and keep Tripgic and Wakanow as alternatives. The provider sits behind one client, so a switch changes `letsfg/` and not the screens.

## 6. Verification & Test Plan

* **Backend (jest):**
  * `LetsFgClient`:
    * live paths versus sandbox paths, and the header;
    * error mapping for 400, 402, 404, 409 and 5xx.
  * `WorldStreetWalletPayments` (fetch mocked to the shapes in Appendix A):
    * paths, the `X-Wallet-Service-Token` and `Idempotency-Key` headers, and the body in cents;
    * `INSUFFICIENT_BALANCE` → not enough money;
    * other 4xx → definite refusal; timeout, network error, 5xx and a non-wallet body → unknown;
    * refund and status.
  * Search:
    * start and poll;
    * ownership;
    * stale results;
    * the sandbox runs synchronously.
  * Quote:
    * seats and USD total;
    * fee and total from the latest pricing row; naira estimate only with a rate;
    * no pricing → 503;
    * expiry.
  * Booking saga, every row of §4.3 step 5:
    * charge, book, TICKETING;
    * not enough money → 402, nothing sent to LetsFG;
    * charge outcome unknown → retried with the same key, then left `PENDING_PAYMENT` and never sent to LetsFG;
    * held price above the quote → stop and refund;
    * refusals → refund;
    * refund not confirmed → `FAILED` + `needsAttention`, retried;
    * timeout → reconciler retry with the same idempotency key.
  * Reconciler:
    * unknown charge → replayed, then refunded or failed;
    * completed → `CONFIRMED` plus email, no capture;
    * failed → refund plus email;
    * needs_attention;
    * a question → skip;
    * unconfirmed refunds retried;
    * stuck → flag.
  * Pricing: admin endpoint roles, bounds, optional rate and history.
  * Live LetsFG without the WorldStreet wallet: bookings refused, never the test wallet.
  * `npm run lint && npm run build && npm run test`.
* **Frontend (vitest):**
  * BFF routes;
  * search polling;
  * passenger form rules (passport including issue date, nationality, address);
  * the booking page states, including where the money is on a failure;
  * admin pricing form validation (fee required, rate optional).
* **Sandbox end-to-end**, with `TestWalletPayments` and `LETSFG_SANDBOX_SPEED=fast`, once per scenario: `success`, `price_change`, `seller_failed`, `needs_attention`, `payment_declined`, `temporarily_unavailable`. Each failure must end with the test wallet back to its starting balance.
* **Before live:** one real booking on a cheap fare with the real wallet, approved by the product owner.

---

## Appendix A — The WorldStreet wallet API we use

Verified on 2026-12-06 from the code of the prediction market (`services/api/src/wallet.ts`), the academy (`lib/wallet.ts`) and the hub (`lib/admin/investigate/catalog.ts`). The wallet service is `worldstreet-wallet`, deployed at `https://wallet-api.worldstreetgold.com`.

* **Auth:** `X-Wallet-Service-Token: <token>`. The wallet holds one token per platform in its `WALLET_SERVICE_TOKENS` env, as `platform:token` pairs (`xstream`, `academy`, `shop`, `prediction`; we would be `embassy`). The platform name is stamped on every charge and hold. A service token can act for any user.
* **Users** are addressed by their Clerk user id, which E-Embassy shares with WorldStreet (ADR 0014).
* **Amounts** are integer minor units: USD in cents.
* **Writes** take an `Idempotency-Key` header. The wallet dedupes on it.

| Call | Purpose |
|---|---|
| `GET /v1/wallet/{userId}/balances` → `{ ok, balances: { USD: { availableMinor, lockedMinor }, NGN: {…} } }` | Balances (not needed in v1) |
| `POST /v1/wallet/{userId}/charges` with `{ amountMinor, currency: "USD", description, metadata }` → `{ ok, charge: { id, amountMinor, currency, description, createdAt } }` | Take the money at once, from the Dollar Account |
| `POST /v1/wallet/{userId}/charges/{chargeId}/refund` with `{ reason }` | Give a charge back in full. A replay is a no-op. |
| `GET /v1/wallet/{userId}/charges/{chargeId}` → `{ ok, charge }`, status `succeeded` or `refunded` | Check a charge (reconciliation) |
| `POST /v1/wallet/{userId}/credits` with `{ amountMinor, currency, reference, description, metadata }` | Pay a user (not used in v1) |

**Errors:** `{ ok: false, code, error }`. `INSUFFICIENT_BALANCE` is a 409.

**What the wallet does not offer platforms today:** naira charges (each user's naira is in their own Wema bank account), and a confirm step by the user.

## Appendix B — Open questions

1. **Company:** how much float to keep on the LetsFG balance, and who moves dollars to it.
2. **WorldStreet wallet team** (Appendix C).
3. **Support:** who answers customers about schedule changes and cancellations, and how staff reach LetsFG support for a booking.
4. **Coverage:** answered 2026-12-05. Domestic (Air Peace, United Nigeria) and Lagos outbound routes return real offers. Keep checking other Nigerian airports.

## Appendix C — Asks for the WorldStreet wallet team

1. Register `embassy:<token>` in `WALLET_SERVICE_TOKENS` and send us the token privately. **Needed to go live.**
2. The dollar hold calls the shop checkout uses (hold, capture, release, status), and how long a hold lasts. It must be at least 30 minutes.
3. Whether platforms can charge naira, now or later.
4. How long the wallet remembers an `Idempotency-Key`. Our reconciler replays a charge for up to 30 minutes.
