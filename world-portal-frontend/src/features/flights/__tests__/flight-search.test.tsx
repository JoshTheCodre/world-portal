import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as ApiClient from "@/lib/api-client";

import { makeOffer, makeSearch, makeSegment, makeSlice } from "./fixtures";

const get = vi.hoisted(() => vi.fn());
const params = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof ApiClient>()),
  internalApi: { get, post: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => params.current,
}));

const { FlightSearch } = await import("@/features/flights/components/flight-search");
const { BookingTracker } =
  await import("@/features/flights/components/flight-booking-detail");

const ACCRA = { iataCode: "ACC", name: "Kotoka International", city: "Accra" };

const direct = (id: string, total: string, departAt: string, minutes: number) =>
  makeOffer({
    id,
    total,
    slices: [makeSlice([makeSegment({ departAt, durationMinutes: minutes })])],
  });

const search = makeSearch({
  offers: [
    direct("cheap", "80.00", "2099-12-20T14:00:00", 150),
    direct("fast", "120.00", "2099-12-20T09:00:00", 60),
    direct("early", "100.00", "2099-12-20T05:45:00", 90),
  ],
});

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FlightSearch />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  params.current = new URLSearchParams(
    `from=LOS&to=ABV&depart=2099-12-20&adults=1&search=${search.id}`,
  );
  get.mockReset();
  get.mockImplementation((url: string) =>
    url.startsWith("/flights/searches/")
      ? Promise.resolve(search)
      : Promise.resolve([]),
  );
});

describe("the results page", () => {
  it("folds the search into a summary you can open again", async () => {
    renderSearch();

    // Codes at once; city names once the offers (which carry them) arrive.
    const summary = screen.getByRole("region", { name: "Change search" });
    expect(summary).toHaveTextContent("LOS → to ABV");
    await waitFor(() => expect(summary).toHaveTextContent("Lagos (LOS)"));
    expect(summary).toHaveTextContent("Abuja (ABV)");
    expect(summary).toHaveTextContent("Sun 20 Dec · One way · 1 adult · Economy");
    expect(within(summary).getByText("Local flight")).toHaveAttribute(
      "data-trip-kind",
      "local",
    );
    expect(summary).not.toHaveTextContent(/visa/i);
    expect(screen.getByRole("form", { name: "Search flights" })).toHaveClass("hidden");

    fireEvent.click(within(summary).getByRole("button", { name: "Change search" }));

    expect(screen.getByRole("form", { name: "Search flights" })).not.toHaveClass(
      "hidden",
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("form", { name: "Search flights" })).toHaveClass("hidden");
  });

  it("marks a trip abroad as international and says what the visa takes", () => {
    params.current = new URLSearchParams(
      `from=LOS&to=LHR&depart=2099-12-20&adults=1&search=${search.id}`,
    );
    renderSearch();

    const summary = screen.getByRole("region", { name: "Change search" });
    expect(within(summary).getByText("International")).toHaveAttribute(
      "data-trip-kind",
      "international",
    );
    expect(summary).toHaveTextContent("Nigeria to United Kingdom");
    expect(summary).toHaveTextContent(
      "Passport from Nigeria? United Kingdom needs a visa or travel approval.",
    );
    expect(
      within(summary).getByRole("link", { name: "Check and apply" }),
    ).toHaveAttribute("href", "/apply");
  });

  it("says when no visa is needed for a trip abroad", () => {
    params.current = new URLSearchParams(
      `from=LOS&to=ACC&depart=2099-12-20&adults=1&search=${search.id}`,
    );
    renderSearch();

    const summary = screen.getByRole("region", { name: "Change search" });
    expect(summary).toHaveTextContent(
      "Passport from Nigeria? No visa needed for Ghana.",
    );
    expect(within(summary).queryByRole("link", { name: "Check and apply" })).toBeNull();
  });

  it("shows flight-shaped loading cards that shimmer while results load", () => {
    get.mockImplementation(() => new Promise(() => {}));
    const { container } = renderSearch();

    const loading = container.querySelector("[data-flight-skeleton]");
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(loading).toHaveTextContent("Loading flights…");
    const cards = loading?.querySelectorAll(".shimmer") ?? [];
    expect(cards).toHaveLength(3);
    for (const card of cards) expect(card).toHaveAttribute("aria-hidden");
  });

  it("shows ten flights a page, and a new sort starts again at page 1", async () => {
    const many = makeSearch({
      offers: Array.from({ length: 23 }, (_, i) =>
        direct(`o${i}`, `${100 + i}.00`, "2099-12-20T09:00:00", 60 + i),
      ),
    });
    get.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith("/flights/searches/") ? many : []),
    );
    renderSearch();

    const pages = await screen.findByRole("navigation", { name: "Result pages" });
    expect(screen.getAllByRole("article")).toHaveLength(10);
    expect(pages).toHaveTextContent("Showing 1–10 of 23 flights");
    expect(within(pages).getByRole("button", { name: "Previous" })).toBeDisabled();

    fireEvent.click(within(pages).getByRole("button", { name: "Next" }));
    expect(pages).toHaveTextContent("Showing 11–20 of 23 flights");
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("$110.00");

    fireEvent.click(within(pages).getByRole("button", { name: "Page 3" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(within(pages).getByRole("button", { name: "Page 3" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(pages).getByRole("button", { name: "Next" })).toBeDisabled();

    const sorts = screen.getByRole("group", { name: "Sort flights" });
    fireEvent.click(within(sorts).getByRole("button", { name: /Fastest/ }));
    expect(pages).toHaveTextContent("Showing 1–10 of 23 flights");
    expect(screen.getAllByRole("article")).toHaveLength(10);
  });

  it("filters the results to local or international flights", async () => {
    const viaAccra = makeOffer({
      id: "via-acc",
      total: "90.00",
      slices: [
        makeSlice([
          makeSegment({ destination: ACCRA }),
          makeSegment({ origin: ACCRA, departAt: "2099-12-20T11:00:00" }),
        ]),
      ],
    });
    const mixed = makeSearch({ offers: [...search.offers, viaAccra] });
    get.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith("/flights/searches/") ? mixed : []),
    );
    renderSearch();

    const filter = await screen.findByRole("radiogroup", {
      name: "Local or international",
    });
    expect(within(filter).getByRole("radio", { name: "All" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getAllByRole("article")).toHaveLength(4);

    // A connection in Accra makes that flight international.
    fireEvent.click(within(filter).getByRole("radio", { name: "International" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article")).toHaveTextContent("$90.00");

    fireEvent.click(within(filter).getByRole("radio", { name: "Local" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("says when the filter hides every flight, and shows them all again", async () => {
    renderSearch();

    const filter = await screen.findByRole("radiogroup", {
      name: "Local or international",
    });
    fireEvent.click(within(filter).getByRole("radio", { name: "International" }));

    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByText("No international flights in this search")).toBeVisible();
    expect(
      screen.getByText("Every flight here is local. Show all to see them."),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Show all flights" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(within(filter).getByRole("radio", { name: "All" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("shows no page buttons for ten flights or fewer", async () => {
    renderSearch();
    await screen.findByRole("group", { name: "Sort flights" });
    expect(screen.queryByRole("navigation", { name: "Result pages" })).toBeNull();
  });

  it("shows each sort's best value and re-sorts on a tap", async () => {
    renderSearch();

    const chips = await screen.findByRole("group", { name: "Sort flights" });
    const cheapest = within(chips).getByRole("button", { name: /Cheapest/ });
    expect(cheapest).toHaveAttribute("aria-pressed", "true");
    expect(cheapest).toHaveTextContent("$80.00");
    expect(within(chips).getByRole("button", { name: /Fastest/ })).toHaveTextContent(
      "1h",
    );
    expect(within(chips).getByRole("button", { name: /Earliest/ })).toHaveTextContent(
      "05:45",
    );
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("$80.00");

    fireEvent.click(within(chips).getByRole("button", { name: /Fastest/ }));
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("$120.00");

    fireEvent.click(within(chips).getByRole("button", { name: /Earliest/ }));
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("$100.00");
  });

  it("tags the one cheapest and the one fastest flight", async () => {
    renderSearch();

    const [cheap, , fast] = await screen.findAllByRole("article");
    expect(cheap).toHaveTextContent("$80.00");
    expect(within(cheap).getByText("Cheapest")).toBeInTheDocument();
    expect(fast).toHaveTextContent("$120.00");
    expect(within(fast).getByText("Fastest")).toBeInTheDocument();
    expect(screen.getAllByText("Cheapest", { selector: "article *" })).toHaveLength(1);
  });

  it("opens a flight's details: each leg, the bag and the fare rules", async () => {
    renderSearch();

    const [first] = await screen.findAllByRole("article");
    const toggle = within(first).getByRole("button", { name: "Details" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(first).toHaveTextContent("Test Air XX 101 · Boeing 737 · Economy");
    expect(first).toHaveTextContent("Checked bag: not listed for this fare");
    expect(first).toHaveTextContent("Refunds: Not listed for this fare");
  });

  it("names the airport where you change planes, and for how long", async () => {
    get.mockImplementation(() =>
      Promise.resolve(
        makeSearch({
          offers: [
            makeOffer({
              slices: [
                makeSlice([
                  makeSegment({ arriveAt: "2099-12-20T07:45:00" }),
                  makeSegment({
                    flightNumber: "XX 202",
                    departAt: "2099-12-20T09:55:00",
                    arriveAt: "2099-12-20T11:00:00",
                  }),
                ]),
              ],
            }),
          ],
        }),
      ),
    );
    renderSearch();

    const [offer] = await screen.findAllByRole("article");
    fireEvent.click(within(offer).getByRole("button", { name: "Details" }));

    expect(offer).toHaveTextContent("Change planes in Abuja (ABV) · 2h 10m");
  });
});

describe("the booking tracker", () => {
  it("marks the step a booking is on", () => {
    render(<BookingTracker status="TICKETING" />);

    const steps = within(
      screen.getByRole("list", { name: "Booking progress" }),
    ).getAllByRole("listitem");
    expect(steps.map((li) => li.textContent)).toEqual([
      "Paid (done)",
      "Issuing ticket (in progress)",
      "Confirmed (next)",
    ]);
    expect(steps[1]).toHaveAttribute("aria-current", "step");
  });

  it("isn't shown when a booking failed", () => {
    const { container } = render(<BookingTracker status="FAILED" />);
    expect(container).toBeEmptyDOMElement();
  });
});
