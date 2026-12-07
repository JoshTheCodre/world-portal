import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSessionToken } from "@/server/auth/session";
import type { AdminRole } from "@/types";

/** The site's flight routes (ADR 0018): applicant forwarding, validation, and the desk list. */

const auth = vi.hoisted(() => vi.fn());
vi.mock("@clerk/nextjs/server", () => ({ auth }));

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "wp_admin_session" && cookie.value ? { value: cookie.value } : undefined,
  }),
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const search = await import("@/app/api/flights/searches/route");
const searchById = await import("@/app/api/flights/searches/[id]/route");
const quote = await import("@/app/api/flights/offers/[offerId]/quote/route");
const bookings = await import("@/app/api/flights/bookings/route");
const booking = await import("@/app/api/flights/bookings/[reference]/route");
const places = await import("@/app/api/flights/places/route");
const admin = await import("@/app/api/admin/flights/route");
const pricing = await import("@/app/api/admin/flights/pricing/route");
const provider = await import("@/app/api/admin/flights/provider/route");

const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ success: true, data }), { status });
const post = (path: string, body: unknown) =>
  new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const ctx = <T extends Record<string, string>>(params: T) => ({
  params: Promise.resolve(params),
});

function signedInApplicant() {
  auth.mockResolvedValue({
    userId: "user_1",
    getToken: vi.fn().mockResolvedValue("ws-jwt"),
  });
}

function signInDesk(role: AdminRole) {
  cookie.value = createSessionToken(
    { id: "pr_1", name: "Desk", email: "desk@example.com", role, token: "desk-token" },
    "world-portal-dev-session-secret",
  ).token;
}

const SEARCH_ID = "3f1c2c1e-6b11-4a2e-9a9b-7f9c5c3431a8";

const goodBooking = {
  quoteId: "7f9c5c34-31a8-4a2e-9a9b-2f1c2c1e6b11",
  contact: { email: "ada@example.test", phone: "+2348012345678" },
  address: {
    line1: "12 Marina Road",
    city: "Lagos",
    postalCode: "101001",
    country: "NG",
  },
  passengers: [
    {
      gender: "f",
      givenName: "Ada",
      familyName: "Okafor",
      bornOn: "1990-04-12",
      nationality: "NG",
      passport: {
        number: "A01234567",
        issuingCountry: "NG",
        issuedOn: "2022-01-10",
        expiresOn: "2099-01-09",
      },
    },
  ],
};

const goodSearch = {
  origin: "LOS",
  destination: "LHR",
  departureDate: "2099-02-10",
  adults: 1,
};

beforeEach(() => {
  auth.mockReset();
  fetchMock.mockReset();
  cookie.value = undefined;
});

describe("applicant flight routes", () => {
  it("search refuses a signed-out visitor without calling the API", async () => {
    auth.mockResolvedValue({ userId: null, getToken: vi.fn() });
    const response = await search.POST(post("/api/flights/searches", goodSearch));
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("search checks the form before the API sees it", async () => {
    signedInApplicant();
    const response = await search.POST(
      post("/api/flights/searches", { ...goodSearch, destination: "LOS" }),
    );
    expect(response.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("search starts as the applicant, by WorldStreet token", async () => {
    signedInApplicant();
    fetchMock.mockResolvedValue(ok({ id: SEARCH_ID, status: "searching" }));
    const response = await search.POST(post("/api/flights/searches", goodSearch));
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ id: SEARCH_ID });
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toMatch(/\/flights\/searches$/);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer ws-jwt",
    );
  });

  it("follows a search by its id, and only a real id", async () => {
    signedInApplicant();
    const bad = await searchById.GET(new Request("http://x"), ctx({ id: "../admin" }));
    expect(bad.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(ok({ id: SEARCH_ID, status: "complete", offers: [] }));
    const good = await searchById.GET(new Request("http://x"), ctx({ id: SEARCH_ID }));
    expect(good.status).toBe(200);
    const [url] = fetchMock.mock.calls[0] as [URL];
    expect(url.toString()).toMatch(new RegExp(`/flights/searches/${SEARCH_ID}$`));
  });

  it("opens an offer only with the search it came from", async () => {
    signedInApplicant();
    const missing = await quote.POST(
      post("/api/flights/offers/off_1/quote", {}),
      ctx({ offerId: "off_1" }),
    );
    expect(missing.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(ok({ quoteId: "q1" }, 201));
    const opened = await quote.POST(
      post("/api/flights/offers/wo_092f8aeca9e1/quote", { searchId: SEARCH_ID }),
      ctx({ offerId: "wo_092f8aeca9e1" }),
    );
    expect(opened.status).toBe(201);
    const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ searchId: SEARCH_ID });
  });

  it("refuses an odd offer id or reference without calling the API", async () => {
    signedInApplicant();
    const bad = await quote.POST(
      post("/api/flights/offers/../x/quote", { searchId: SEARCH_ID }),
      ctx({ offerId: "../admin" }),
    );
    expect(bad.status).toBe(404);
    const badRef = await booking.GET(
      new Request("http://x"),
      ctx({ reference: "EF-1/../../x" }),
    );
    expect(badRef.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the API's 402 so the page can say the wallet is short", async () => {
    signedInApplicant();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message:
            "There is not enough money in your WorldStreet wallet for this flight.",
        }),
        { status: 402 },
      ),
    );
    const response = await bookings.POST(post("/api/flights/bookings", goodBooking));
    expect(response.status).toBe(402);
    await expect(response.json()).resolves.toMatchObject({
      message: expect.stringContaining("not enough money"),
    });
  });

  it("booking checks the phone format before anything is held", async () => {
    signedInApplicant();
    const response = await bookings.POST(
      post("/api/flights/bookings", {
        quoteId: "7f9c5c34-31a8-4a2e-9a9b-2f1c2c1e6b11",
        contact: { email: "ada@example.test", phone: "08012345678" },
        passengers: [],
      }),
    );
    expect(response.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the booking without the passport fields the API doesn't declare", async () => {
    signedInApplicant();
    fetchMock.mockResolvedValue(
      ok({ booking: { reference: "EF-ABC234" }, pending: true }),
    );
    const response = await bookings.POST(
      post("/api/flights/bookings", {
        ...goodBooking,
        passengers: [{ ...goodBooking.passengers[0], title: "ms" }],
      }),
    );
    expect(response.status).toBe(201);
    const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    const sent = JSON.parse(init.body as string) as typeof goodBooking;
    expect(sent.passengers[0]).not.toHaveProperty("title");
    expect(sent.address.city).toBe("Lagos");
  });

  it("place suggestions wait for two letters", async () => {
    signedInApplicant();
    const response = await places.GET(new Request("http://x/api/flights/places?q=l"));
    await expect(response.json()).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("airport suggestions for every visitor (ADR 0019)", () => {
  const KEY = "service-key-for-tests-0123456789abcdef";
  const LONDON = [{ iataCode: "LHR", name: "Heathrow", city: "London", country: "GB" }];
  const ask = (q: string) =>
    places.GET(
      new Request(`http://x/api/flights/places?q=${q}`, {
        headers: { "x-real-ip": "203.0.113.7" },
      }),
    );
  const sent = () => {
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    return { url: String(url), headers: init.headers as Record<string, string> };
  };

  beforeEach(() => {
    vi.stubEnv("SERVICE_AUTH_KEY", KEY);
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    fetchMock.mockResolvedValue(ok(LONDON));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("asks as this server for a signed-out visitor, naming them, with no token", async () => {
    auth.mockResolvedValue({ userId: null, getToken: vi.fn() });

    const response = await ask("lon");

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(LONDON);
    const { url, headers } = sent();
    expect(url).toMatch(/\/flights\/places\?q=lon$/);
    expect(headers["x-service-key"]).toBe(KEY);
    expect(headers["x-visitor-ip"]).toBe("203.0.113.7");
    expect(headers.Authorization).toBeUndefined();
  });

  it("adds the signed-in visitor's token, so an older API still answers", async () => {
    signedInApplicant();

    await ask("lon");

    const { headers } = sent();
    expect(headers["x-service-key"]).toBe(KEY);
    expect(headers.Authorization).toBe("Bearer ws-jwt");
  });

  it("passes the API's refusal on, so the search falls back to its own list", async () => {
    auth.mockResolvedValue({ userId: null, getToken: vi.fn() });
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: "Flights are not open yet." }), {
        status: 404,
      }),
    );

    expect((await ask("lon")).status).toBe(404);
  });
});

const adminRow = (overrides: Record<string, unknown> = {}) => ({
  reference: "EF-AAA222",
  status: "CONFIRMED",
  bookingReference: "ABC123",
  origin: "LOS",
  destination: "LHR",
  departAt: "2026-12-20T09:00:00.000Z",
  returnAt: null,
  airline: "Air Peace",
  passengerCount: 1,
  passengerNames: [{ given: "Ada", family: "Okafor", type: "adult" }],
  contactEmail: "ada@example.test",
  price: {
    currency: "USD",
    fare: "400.00",
    serviceFee: "20.00",
    serviceFeePercent: "5",
    total: "420.00",
    nairaEstimate: "672000",
  },
  payment: "paid",
  offer: { amount: "400.00", currency: "USD" },
  failureReason: null,
  createdAt: "2026-11-19T08:00:00.000Z",
  updatedAt: "2026-11-19T08:00:00.000Z",
  clerkUserId: "user_1",
  providerBookingId: "bk_1",
  providerState: "completed",
  chargedAmount: "400.00",
  walletChargeId: "ch_1",
  refundedAt: null,
  needsAttention: false,
  ...overrides,
});

describe("GET /api/admin/flights", () => {
  it("is closed to partners", async () => {
    signInDesk("PARTNER");
    const response = await admin.GET(new Request("http://x/api/admin/flights"));
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lists with status counts and the attention filter", async () => {
    signInDesk("STAFF");
    // A fresh response per call: a body can only be read once.
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        ok([
          adminRow(),
          adminRow({
            reference: "EF-BBB333",
            status: "PAID",
            needsAttention: true,
          }),
          adminRow({ reference: "EF-CCC444", status: "FAILED" }),
        ]),
      ),
    );

    const all = await admin.GET(new Request("http://x/api/admin/flights"));
    const body = (await all.json()) as {
      data: { reference: string }[];
      meta: { counts: Record<string, number> };
    };
    expect(body.data).toHaveLength(3);
    expect(body.meta.counts).toMatchObject({
      CONFIRMED: 1,
      PAID: 1,
      FAILED: 1,
    });

    const flagged = await admin.GET(
      new Request("http://x/api/admin/flights?attention=true"),
    );
    const flaggedBody = (await flagged.json()) as { data: { reference: string }[] };
    expect(flaggedBody.data.map((b) => b.reference)).toEqual(["EF-BBB333"]);
  });

  it("searches by passenger name and airline code", async () => {
    signInDesk("MANAGER");
    fetchMock.mockResolvedValue(
      ok([
        adminRow(),
        adminRow({
          reference: "EF-ZZZ999",
          bookingReference: "XYZ789",
          passengerNames: [{ given: "Kwame", family: "Mensah", type: "adult" }],
        }),
      ]),
    );
    const byName = await admin.GET(new Request("http://x/api/admin/flights?q=kwame"));
    expect(
      ((await byName.json()) as { data: { reference: string }[] }).data.map(
        (b) => b.reference,
      ),
    ).toEqual(["EF-ZZZ999"]);
  });

  it("exports dollars, where the money is and the wallet charge", async () => {
    signInDesk("MANAGER");
    fetchMock.mockResolvedValue(
      ok([
        adminRow({
          status: "FAILED",
          payment: "refunded",
          refundedAt: "2026-11-19T08:05:00.000Z",
        }),
      ]),
    );
    const response = await admin.GET(
      new Request("http://x/api/admin/flights?format=csv"),
    );
    expect(response.headers.get("Content-Type")).toMatch(/text\/csv/);
    const [header, row] = (await response.text()).replace(/^\uFEFF/, "").split(/\r?\n/);
    const cells = (line: string) => line.split(",");
    const value = (name: string) => cells(row)[cells(header).indexOf(name)];
    expect(cells(header)).not.toContain("Paid (NGN)");
    expect(value("Total")).toBe("420.00");
    expect(value("Service fee")).toBe("20.00");
    expect(value("Charged in")).toBe("USD");
    expect(value("About (NGN)")).toBe("672000");
    expect(value("Payment")).toBe("refunded");
    expect(value("Wallet charge")).toBe("ch_1");
    expect(value("Refunded")).toBe("2026-11-19T08:05:00.000Z");
  });
});

describe("flight pricing and the LetsFG account (desk)", () => {
  it("lets staff read the pricing but only managers change it", async () => {
    signInDesk("STAFF");
    fetchMock.mockResolvedValue(ok({ current: null, history: [] }));
    const read = await pricing.GET();
    expect(read.status).toBe(200);
    await expect(read.json()).resolves.toEqual({ current: null, history: [] });

    fetchMock.mockReset();
    const write = await pricing.POST(
      post("/api/admin/flights/pricing", { usdRate: 1600, serviceFeePercent: 5 }),
    );
    expect(write.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks a manager's new rate, then forwards it with their token", async () => {
    signInDesk("MANAGER");
    const invalid = await pricing.POST(
      post("/api/admin/flights/pricing", { usdRate: 50, serviceFeePercent: 5 }),
    );
    expect(invalid.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(ok({ id: "fp_1", usdRate: "1620.25" }, 201));
    const saved = await pricing.POST(
      post("/api/admin/flights/pricing", {
        usdRate: "1620.25",
        serviceFeePercent: "7.5",
        note: "",
      }),
    );
    expect(saved.status).toBe(201);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toMatch(/\/flights\/admin\/pricing$/);
    expect(JSON.parse(init.body as string)).toEqual({
      usdRate: 1620.25,
      serviceFeePercent: 7.5,
    });
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer desk-token",
    );
  });

  it("saves a fee with no naira rate, and refuses pricing with no fee", async () => {
    signInDesk("MANAGER");
    const noFee = await pricing.POST(
      post("/api/admin/flights/pricing", { usdRate: 1600 }),
    );
    expect(noFee.status).toBe(422);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(ok({ id: "fp_2", usdRate: null }, 201));
    const saved = await pricing.POST(
      post("/api/admin/flights/pricing", { serviceFeePercent: 5, usdRate: "" }),
    );
    expect(saved.status).toBe(201);
    const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ serviceFeePercent: 5 });
  });

  it("shows the LetsFG account to the desk only", async () => {
    signInDesk("PARTNER");
    expect((await provider.GET()).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();

    signInDesk("STAFF");
    fetchMock.mockResolvedValue(ok({ mode: "sandbox", reachable: true }));
    const response = await provider.GET();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ mode: "sandbox" });
  });
});
