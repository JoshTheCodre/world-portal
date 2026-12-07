import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as Env from "@/config/env";
import type * as ApiClient from "@/lib/api-client";

/**
 * ADR 0019: the home page's flight search shows its built-in airports at
 * once and adds the API's in the background, for every visitor.
 */

const get = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof ApiClient>()),
  internalApi: { get, post: vi.fn() },
}));
vi.mock("@/config/env", async (original) => ({
  ...(await original<typeof Env>()),
  flightsEnabled: true,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const { FlightSearch } =
  await import("@/features/flights/components/hero-flight-search");

const HEATHROW = { iataCode: "LHR", name: "Heathrow", city: "London", country: "GB" };
const LONDON_CITY = {
  iataCode: "LCY",
  name: "London City Airport",
  city: "London",
  country: "GB",
};

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FlightSearch />
    </QueryClientProvider>,
  );
}

/** Opens a picker and types into its search box. */
function typeInto(label: "From" | "To", text: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${label}`) }));
  fireEvent.change(screen.getByRole("textbox", { name: `${label}: search airports` }), {
    target: { value: text },
  });
  return screen.getByRole("listbox", { name: label });
}

const option = (list: HTMLElement, code: string) =>
  within(list).queryAllByRole("option", { name: new RegExp(`\\b${code}$`) });

/** The picker's own "Searching more airports…" line. */
const searching = (list: HTMLElement) =>
  within(list.parentElement as HTMLElement).queryByRole("status");

beforeEach(() => {
  get.mockReset();
});

describe("the home page's airport picker", () => {
  it("shows the built-in airports at once, then adds the API's, once each", async () => {
    let answer: (places: unknown[]) => void = () => {};
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderSearch();

    const list = typeInto("From", "lon");

    // Before the API is even asked.
    expect(option(list, "LHR")).toHaveLength(1);
    expect(get).not.toHaveBeenCalled();

    await waitFor(() => expect(get).toHaveBeenCalledWith("/flights/places?q=lon"));
    expect(searching(list)).toHaveTextContent("Searching more airports");

    answer([HEATHROW, LONDON_CITY]);

    await waitFor(() => expect(option(list, "LCY")).toHaveLength(1));
    expect(option(list, "LHR")).toHaveLength(1);
    expect(searching(list)).toBeNull();
  });

  it("keeps an airport only the API knows once picked, and never offers it as To", async () => {
    get.mockResolvedValue([LONDON_CITY]);
    renderSearch();

    const from = typeInto("From", "lon");
    fireEvent.click(await within(from).findByRole("option", { name: /LCY$/ }));

    expect(screen.getByRole("button", { name: /^From/ })).toHaveTextContent(
      "London LCY",
    );

    // Another London airport is fine (the results filter local trips);
    // the one you leave from is not, built in or from the API's answer for
    // "lon" (reused from From).
    const to = typeInto("To", "lon");
    expect(option(to, "LHR")).toHaveLength(1);
    await waitFor(() => expect(searching(to)).toBeNull());
    expect(option(to, "LCY")).toHaveLength(0);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("lets a trip stay inside Nigeria", async () => {
    get.mockResolvedValue([]);
    renderSearch();

    // From is Lagos to start with; Abuja is offered as To, Lagos is not.
    const to = typeInto("To", "a");
    expect(option(to, "ABV")).toHaveLength(1);
    expect(option(to, "LOS")).toHaveLength(0);
  });

  it("still offers the built-in airports when the API fails", async () => {
    get.mockRejectedValue(new Error("down"));
    renderSearch();

    const list = typeInto("From", "lon");

    await waitFor(() => expect(get).toHaveBeenCalled());
    await waitFor(() => expect(searching(list)).toBeNull());
    expect(option(list, "LHR")).toHaveLength(1);
  });

  it("says nothing matches only once the API has answered too", async () => {
    let answer: (places: unknown[]) => void = () => {};
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderSearch();

    const list = typeInto("From", "zzq");

    expect(screen.queryByText(/No airport matches/)).toBeNull();
    expect(searching(list)).toHaveTextContent("Searching more airports");

    await waitFor(() => expect(get).toHaveBeenCalled());
    answer([]);

    expect(await screen.findByText(/No airport matches “zzq”/)).toBeInTheDocument();
  });
});
