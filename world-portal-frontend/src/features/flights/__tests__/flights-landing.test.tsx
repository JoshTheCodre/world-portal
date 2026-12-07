import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as ApiClient from "@/lib/api-client";

import { makeOffer, makeSearch } from "./fixtures";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const params = vi.hoisted(() => ({ current: new URLSearchParams() }));

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof ApiClient>()),
  internalApi: { get, post },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => params.current,
}));

const { FlightSearch } = await import("@/features/flights/components/flight-search");

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <FlightSearch />
    </QueryClientProvider>,
  );
}

const field = (name: string) => screen.getByRole("combobox", { name });

beforeEach(() => {
  params.current = new URLSearchParams();
  get.mockReset();
  post.mockReset();
  get.mockResolvedValue([]);
});

describe("the flights page before a search", () => {
  it("leads with the title, then the promises, routes and questions", () => {
    renderSearch();

    expect(
      screen.getByRole("heading", { level: 1, name: /Book your flight/ }),
    ).toBeVisible();
    const promises = screen.getByRole("region", { name: "Why book flights here" });
    expect(within(promises).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("region", { name: "Popular routes" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "How long is a price held?" }),
    ).toBeInTheDocument();
  });

  it("groups the popular routes into Nigeria and abroad", () => {
    renderSearch();

    const local = screen.getByRole("list", { name: "Within Nigeria" });
    const abroad = screen.getByRole("list", { name: "International" });
    expect(
      within(local).getByRole("button", { name: "Search flights from Lagos to Abuja" }),
    ).toBeInTheDocument();
    expect(
      within(abroad).getByRole("button", {
        name: "Search flights from Lagos to London",
      }),
    ).toBeInTheDocument();
    expect(within(local).queryByRole("button", { name: /to London/ })).toBeNull();
    expect(within(abroad).queryByRole("button", { name: /to Abuja/ })).toBeNull();
  });

  it("fills From and To from a popular route and moves on to the dates", () => {
    renderSearch();

    fireEvent.click(
      screen.getByRole("button", { name: "Search flights from Lagos to London" }),
    );

    expect(field("From")).toHaveValue("Lagos (LOS)");
    expect(field("To")).toHaveValue("London (LHR)");
    expect(screen.getByLabelText("Depart")).toHaveFocus();
  });

  it("swaps what the From and To boxes show, not just the codes", () => {
    renderSearch();
    fireEvent.click(
      screen.getByRole("button", { name: "Search flights from Lagos to Accra" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Swap from and to" }));

    expect(field("From")).toHaveValue("Accra (ACC)");
    expect(field("To")).toHaveValue("Lagos (LOS)");
  });

  it("offers to add a return to a one-way trip", () => {
    renderSearch();
    fireEvent.click(screen.getByRole("radio", { name: "One way" }));
    expect(screen.queryByLabelText("Return")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add a return/ }));

    expect(screen.getByRole("radio", { name: "Return" })).toBeChecked();
    expect(screen.getByLabelText("Return")).toHaveFocus();
  });

  it("picks travellers and cabin in one box, one infant per adult", () => {
    renderSearch();
    const trigger = screen.getByRole("button", { name: /Travellers and cabin/ });
    expect(trigger).toHaveTextContent("1 adult · Economy");

    fireEvent.click(trigger);
    const addInfant = screen.getByRole("button", { name: "Add an infant" });
    fireEvent.click(addInfant);
    expect(addInfant).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Add an adult" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a child" }));
    fireEvent.click(screen.getByRole("radio", { name: "Business" }));

    expect(screen.getByLabelText("Child 1 age")).toBeInTheDocument();
    expect(trigger).toHaveTextContent("2 adults, 1 child, 1 infant · Business");

    // Fewer adults than infants is never offered: the infants follow.
    fireEvent.click(screen.getByRole("button", { name: "Remove an adult" }));
    expect(screen.getByRole("button", { name: "Remove an adult" })).toBeDisabled();
    expect(trigger).toHaveTextContent("1 adult, 1 child, 1 infant · Business");
  });
});

describe("the flights page opened from the home page with children", () => {
  it("opens the form for their ages instead of searching without them", () => {
    params.current = new URLSearchParams(
      "from=LOS&to=LHR&depart=2099-12-20&return=2099-12-27&adults=2&cabin=economy&edit=1",
    );
    renderSearch();

    expect(screen.getByRole("form", { name: "Search flights" })).not.toHaveClass(
      "hidden",
    );
    // The airport box may show the city once it is known; the code is there.
    expect((field("From") as HTMLInputElement).value).toContain("LOS");
    expect((field("To") as HTMLInputElement).value).toContain("LHR");
    expect(post).not.toHaveBeenCalled();
  });
});

describe("the flights page with a search on screen", () => {
  it("drops the routes and questions so the results lead", async () => {
    const search = makeSearch({ offers: [makeOffer()] });
    params.current = new URLSearchParams(
      `from=LOS&to=ABV&depart=2099-12-20&adults=1&search=${search.id}`,
    );
    get.mockResolvedValue(search);
    renderSearch();

    expect(await screen.findAllByRole("article")).not.toHaveLength(0);
    expect(screen.queryByRole("region", { name: "Popular routes" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Why book flights here" })).toBeNull();
  });
});
