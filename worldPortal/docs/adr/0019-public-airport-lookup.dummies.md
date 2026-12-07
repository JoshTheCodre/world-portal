# ADR for Dummies: 0019 - Every airport on the home page's flight search

* **Status:** Approved (by the product owner in chat, 2026-12-07).
* **Date:** 2026-12-07
* **Target Audience:** Non-technical stakeholders, Product Managers, Partners

---

## 1. What problem are we solving?

The flight search at the top of the home page only knows 62 airports. If you fly from or to anywhere else, you can't pick it there. You have to go to the Flights page, which can find any airport, but only for people who are signed in.

## 2. What is changing?

* On the home page, the 62 airports still show **straight away** as you type.
* In the background, the search also **asks our system for any matching airport in the world**, and adds those under the first ones a moment later.
* If that is slow or down, **nothing breaks**: you still get the 62.
* It works for **everyone**, signed in or not.
* Searching, prices and booking still need a WorldStreet sign-in. **Only the airport names are open.**

## 3. How do we keep it safe and cheap?

* Only our own website can ask our system for airports, not other people's apps.
* Each visitor can ask **60 times a minute**, far more than anyone types.
* Our system **remembers popular answers for an hour** ("London", "Dubai"), so it doesn't ask the flight provider again for every visitor.
* No personal details and no money are involved: it is a list of airports.

## 4. What do we need to do?

* Deploy the **API first**, then the **website**. In the wrong order nothing breaks: signed-out visitors just see the 62 airports until both are out.
