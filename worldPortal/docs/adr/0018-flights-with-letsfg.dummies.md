# ADR for Dummies: 0018 - Booking flights on E-Embassy with LetsFG, paid from the WorldStreet wallet

* **Status:** Approved (by the product owner in chat, 2026-12-06). Revision 3, changing how customers pay. Revision 2 was approved by the product owner in chat on 2026-12-05; the Duffel version was approved 2026-11-19.
* **Date:** 2026-12-04; revision 3 on 2026-12-06
* **Target Audience:** Non-technical stakeholders, Product Managers, Partners

---

> **What's new in revision 3:** customers pay in **US dollars** from their WorldStreet **Dollar Account**, the same way they already pay for courses and the shop. The naira price is still shown next to it. The WorldStreet wallet only lets other platforms take dollars today; when it can take naira, customers will be able to choose.

## 1. What problem are we solving?

People come to E-Embassy for a visa so they can travel. Once the visa is done, they still have to go somewhere else to buy the flight. The "Flights & Hotels" part of the site has said "coming soon" since launch.

## 2. What is changing?

* Signed-in customers can **search flights, pick one, enter the travellers and pay** without leaving E-Embassy.
* They **pay from their WorldStreet wallet**, in **US dollars**, from their Dollar Account. Prices also show **about how much that is in naira**.
* After paying, the booking takes **a few minutes** (usually 4–11). The page shows "Booking in progress", and they get an email with the airline booking code when it is done.
* If a booking can't be completed, **the full amount goes straight back** to their wallet, automatically, and they are told so kindly.
* To change or cancel, customers **contact support**. Refunds follow the airline's own rules.
* **Staff in the admin:**
  * see every flight booking, what was paid and whether it was refunded;
  * set **our service fee**, and the **naira rate** used for the "about ₦…" line, with a record of every change;
  * see how much money is left in our flight account.
* **Not in this first version:** hotels, and paying in naira.

## 3. Why are we doing this?

* It finishes the journey: visa, then flight, in one place.
* **Why LetsFG, after the other options failed:**
  * Amadeus closed its free access.
  * Duffel doesn't accept Nigerian companies.
  * Tiqwa wanted $3,000 up front.
* **What LetsFG offers:**
  * free sign-up and free testing;
  * **no setup fee and no booking fee**;
  * the price it shows is the price it charges;
  * it buys the ticket for us, so we don't need an airline-ticketing licence.
* **Why dollars:**
  * The WorldStreet wallet already lets platforms take dollars (the academy, the shop and the prediction market all do), so **the wallet team only has to give us a key**, not build anything.
  * LetsFG charges us in dollars too, so we never lose money when the naira moves.
* **We have already tested it.** Test searches and a full test booking (fake data, pretend wallet) worked end to end on 2026-12-06. On 2026-12-05, after the company funded $5, real searches showed **Air Peace and United Nigeria** on Lagos → Abuja and several airlines on Lagos → London.

## 4. How does it work (in simple terms)?

1. The customer searches, e.g. Lagos → London on a date. LetsFG checks airlines and booking sites, which takes a few seconds to a couple of minutes.
2. They pick a flight. We show the **final price in dollars** (fare plus our fee), "about ₦…" under it, and how long that price holds.
3. They enter each traveller's details. This includes **passport details, nationality and a home address**, because airlines require them.
4. They press **Pay from wallet**. We **take the dollars** from their Dollar Account, and LetsFG pays for the ticket from **our prepaid dollar balance**.
   * **Ticket issued:** they get their booking code by email.
   * **Not possible** (seat gone, airline refused): we **give the money straight back** to their wallet.
   * **Price goes up during booking:** we automatically say no and give the money back, so the customer never pays more than they agreed.
   * **Not enough in the Dollar Account:** we say so before anything happens, and nothing is taken.
5. An automatic check every 30 seconds follows each booking until it finishes, and keeps trying any refund until the wallet confirms it, so nobody pays for a ticket they didn't get.

## 5. What are the key risks or things to watch out for?

* **Three things are needed before real customers can book:**
  1. **The WorldStreet wallet admin** gives E-Embassy its own wallet key (one line in the wallet's settings, like the academy and the prediction market have).
  2. **The company** tops up the LetsFG prepaid dollar balance. It has $5 today, less than one ticket.
  3. **Staff** set the real service fee (and the naira rate for the "about ₦…" line) in the admin.
* **The money leaves and comes back instead of being "held".** If a booking fails, the customer sees the payment and then the refund in their wallet history. When the wallet team shares its "hold" feature, we can switch to holding the money instead.
* **Customers with only naira** need to add dollars to their Dollar Account first. WorldStreet already lets them top it up by card, paying in naira.
* **E-Embassy's wallet key can take money from any WorldStreet user**, like the other platforms' keys. It stays on our server only, and it is only used for a customer's own confirmed booking.
* Until the key arrives we build and test everything in LetsFG's **test mode** with a **pretend wallet**, so nothing real is booked or charged.
* **Keep only a small dollar balance at LetsFG.** It is a young, small company (its bank account is in the name of a small Polish company). If the balance runs out, bookings fail safely, the customer gets their money back, and the admin shows a warning.
* **Cancellations aren't automatic.** Support handles them with the airline. Someone needs to own that.
* **Booking takes minutes, not seconds.** The page and the emails make that clear to customers.
* **We don't keep passport numbers or home addresses.** They go to the airline for the ticket only.
* The key LetsFG gave us was shared in chat, so it will be **replaced** before going live.
