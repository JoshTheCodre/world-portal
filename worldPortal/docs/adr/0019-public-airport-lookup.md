# ADR 0019: A Public Airport Lookup for the Home Page's Flight Search

* **Status:** Approved (by the product owner in chat, 2026-12-07: "Approve, build it").
* **Date:** 2026-12-07
* **Author(s):** AI Agent & Development Team
* **Related:**
  * [ADR 0018](./0018-flights-with-letsfg.md): flights with LetsFG; §4.2 is the airport lookup this changes.
  * [ADR 0014](./0014-worldstreet-applicant-authentication.md): applicants sign in with WorldStreet / Clerk.

---

## 1. Context & Problem Statement

The home page's flight search (the hero) offers 62 airports built into the website (`world-portal-frontend/src/features/flights/airports.ts`). Someone flying anywhere else cannot pick their airport there. They have to go to `/flights`, whose From and To boxes ask the API (`GET /flights/places`, LetsFG's lookup in live mode, the API's own list in sandbox mode).

The product owner asked for the home page to ask the API too, showing the built-in airports first while the API answers (2026-12-07: "make the landing page fetch from api too, but it can show the presets first while loading from api in bg if slow"), including for visitors who are not signed in ("Yes, include them").

Today `GET /flights/places` sits behind `ClerkAuthGuard` with every other flights route, so a signed-out visitor gets a 401. The home page is public, and many of its visitors are not signed in.

## 2. Decision

### D1. `GET /flights/places` no longer needs a WorldStreet sign-in

It moves out of `FlightsController` into its own `FlightPlacesController` (same `flights` path), guarded by:

* `ServiceKeyGuard`: only the website's server may call it (`x-service-key`). The browser never calls the API directly; it calls the site's `/api/flights/places`, as now.
* `FlightsEnabledGuard`: it still answers 404 while flights are off.

Every other flights route keeps `ClerkAuthGuard` on the whole class, unchanged. The answer is airport names and codes only: no personal data, no prices, no money.

### D2. The website asks for everyone, as itself, naming the visitor

The site's `/api/flights/places` calls the API with `x-service-key` and the visitor's address (`x-visitor-ip`, from `visitorIpHeaders()`), signed in or not. When the visitor is signed in it also sends their WorldStreet token, so the `/flights` page keeps working if the website is deployed before the API.

### D3. A per-visitor limit

`ROUTE_LIMITS` gains `'GET /flights/places': { limit: 60, ttlMs: MINUTE }`, counted per visitor through `x-visitor-ip` (on top of the global 300 a minute). The search only asks after 2 letters and a short pause, so 60 a minute is far above real typing.

### D4. The API remembers recent answers

`FlightsService.places()` keeps up to 500 answers in memory for one hour, keyed by the lower-cased query. Popular searches ("lon", "dub") then reach LetsFG once an hour, not once per visitor. A failed LetsFG call is not remembered: that answer comes from the built-in list, and the next visitor tries LetsFG again.

### D5. The home page: built-in first, the API in the background

In the hero's airport picker:

* the built-in airports that match show at once, as now;
* after 2 letters and a 250 ms pause it asks `/api/flights/places` (React Query, cached 5 minutes in the browser);
* the API's airports are added under the built-in ones, without repeats (same code), with a small "Searching more airports…" line while it waits;
* if the API is slow, down, or flights are off, the built-in list just keeps working;
* the picked airport's details (city, name, country) are kept in the form, so an airport that is not built in still shows on the field, still counts for the "not the same country" rule, and still hands over to `/flights`.

## 3. Alternatives Considered

* **Signed-in visitors only, no API change.** Signed-out visitors, who are most first-time visitors, keep 62 airports. Rejected by the product owner.
* **Open the route to anyone, with no service key.** Anyone could use our API as a free front for LetsFG's lookup. The site already relays the visitor's address, so the key costs nothing.
* **Build every airport in the world into the home page.** About 7,000 airports is hundreds of KB on the first screen, which competes with the hero's animation. Rejected.

## 4. Security Considerations

* **Who can reach it:** only our website server, and through it anyone, limited per visitor (D3). Only `GET /flights/places` changes; searching, quoting and booking still need a WorldStreet sign-in.
* **Forged addresses:** `x-visitor-ip` is only read with a valid service key, and the site only takes it from the header its own proxy sets (`CLIENT_IP_HEADER`), as for OTP.
* **No visitor address:** a service call with no `x-visitor-ip` is not limited (the existing rule for the server's own calls). In production Traefik sets `x-real-ip`, so this only happens on a developer's machine, as with OTP today.
* **Cost:** LetsFG's lookup is only called in live mode, and D4 keeps repeated queries away from it.

## 5. Rollout

1. API: deploy first.
2. Website: deploy after. If it goes first, signed-out visitors simply see the built-in airports until the API is deployed, and signed-in ones keep working (D2).

## 6. Tests

* API: the lookup answers with the service key and no sign-in; refuses without the key (401); answers 404 while flights are off; the other flights routes still refuse without a sign-in; the cache answers a repeated query without calling LetsFG again and does not keep a failed one; `rate-limits.spec.ts` sees the new key name a real route.
* Website: the route sends the service key and the visitor's address, and the token only when signed in; the hero shows built-in airports at once, adds the API's after, drops repeats, keeps a picked API-only airport, and still works when the API fails.
