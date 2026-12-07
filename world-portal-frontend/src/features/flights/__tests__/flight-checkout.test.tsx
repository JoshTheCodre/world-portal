import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// These fill a whole booking form, which validates on every change. Alone
// they take about a second; with the full suite sharing the machine they
// can pass 5s, so give them room rather than let them flake.
vi.setConfig({ testTimeout: 20_000 });
configure({ asyncUtilTimeout: 5_000 });

import type * as ApiClient from "@/lib/api-client";

import { makeOffer, makeQuote } from "./fixtures";

const post = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof ApiClient>()),
  internalApi: { post },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}));
vi.mock("@/features/applicant/hooks/use-applicant-session", () => ({
  useApplicantSession: () => ({ email: "ada@example.test" }),
}));

const { ApiError } = await import("@/lib/api-client");
const { CheckoutForm } = await import("@/features/flights/components/flight-checkout");

function renderCheckout(quote = makeQuote()) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CheckoutForm quote={quote} />
    </QueryClientProvider>,
  );
}

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** A made-up traveller whose passport outlasts the 2099 trip. */
function fillEverything() {
  change("First and middle names", "Ada");
  change("Last name", "Okafor");
  change("Date of birth", "1990-04-12");
  change("Passport number", "A01234567");
  change("Date issued", "2022-01-10");
  change("Expiry date", "2100-01-09");
  change("Phone number", "0801 234 5678");
  change("Street address", "12 Marina Road");
  change("City", "Lagos");
  change("Postal code", "101001");
}

const currentStep = () =>
  within(screen.getByRole("list", { name: "Checkout steps" }))
    .getAllByRole("listitem")
    .find((li) => li.getAttribute("aria-current") === "step");

const payButton = () =>
  screen.getAllByRole("button", { name: /Pay \$98\.70 from wallet/ })[0];

beforeEach(() => {
  post.mockReset();
  push.mockReset();
});

describe("checkout steps", () => {
  it("starts on the travellers and moves to Pay once everything is filled", async () => {
    renderCheckout();
    expect(currentStep()).toHaveTextContent("Travellers");

    fillEverything();

    await waitFor(() => expect(currentStep()).toHaveTextContent("Pay"));
    expect(
      within(screen.getByRole("list", { name: "Checkout steps" })).getByText(/Contact/)
        .parentElement,
    ).toHaveTextContent("(done)");
  });

  it("asks before paying, with the amount, and sends a bare phone number", async () => {
    post.mockResolvedValue({ booking: { reference: "EF-TEST01" }, pending: true });
    renderCheckout();
    fillEverything();

    fireEvent.click(payButton());
    fireEvent.click(await screen.findByRole("button", { name: "Pay and book" }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        "/flights/bookings",
        expect.objectContaining({
          quoteId: makeQuote().quoteId,
          contact: { email: "ada@example.test", phone: "+2348012345678" },
        }),
      ),
    );
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/flights/bookings/EF-TEST01"),
    );
  });

  it("doesn't open the payment while details are missing, and shows what is", async () => {
    renderCheckout();

    fireEvent.click(payButton());

    expect(await screen.findByText("Enter the first name")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay and book" })).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});

describe("field errors", () => {
  it("show once a field is left, and clear as soon as it's put right", async () => {
    renderCheckout();
    const given = screen.getByLabelText("First and middle names");

    fireEvent.focus(given);
    fireEvent.blur(given);
    expect(await screen.findByText("Enter the first name")).toBeInTheDocument();

    fireEvent.change(given, { target: { value: "Ada" } });
    await waitFor(() => expect(screen.queryByText("Enter the first name")).toBeNull());
  });

  it("say when a passport runs out before the trip ends", async () => {
    renderCheckout();
    const expiry = screen.getByLabelText("Expiry date");

    fireEvent.change(expiry, { target: { value: "2099-12-15" } });
    fireEvent.blur(expiry);

    expect(
      await screen.findByText("This passport expires before your trip ends"),
    ).toBeInTheDocument();
  });

  it("take a phone number typed with spaces", async () => {
    renderCheckout();
    const phone = screen.getByLabelText("Phone number");

    fireEvent.change(phone, { target: { value: "0801 234 5678" } });
    fireEvent.blur(phone);

    await waitFor(() =>
      expect(screen.getByText(/We text you if the airline/)).toBeInTheDocument(),
    );
    expect(screen.queryByText(/Enter a full phone number/)).toBeNull();
  });
});

describe("a short wallet", () => {
  it("is a calm top-up card, not an error, and keeps what was typed", async () => {
    post.mockRejectedValue(
      new ApiError({ message: "Not enough money in the Dollar Account.", status: 402 }),
    );
    renderCheckout();
    fillEverything();

    fireEvent.click(payButton());
    fireEvent.click(await screen.findByRole("button", { name: "Pay and book" }));

    expect(await screen.findByText("Top up to book this flight")).toBeInTheDocument();
    expect(screen.getByText("You need $98.70")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    const topUp = screen.getByRole("link", { name: /Add money in WorldStreet/ });
    // The WorldStreet dashboard, where the wallet is, not the hub's home page.
    expect(topUp).toHaveAttribute("href", "https://worldstreetgold.com/welcome");
    expect(topUp).toHaveAttribute("target", "_blank");
    expect(topUp).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByLabelText("First and middle names")).toHaveValue("Ada");

    // After topping up, paying again asks again; it never pays on its own.
    post.mockResolvedValue({ booking: { reference: "EF-TEST02" }, pending: true });
    fireEvent.click(screen.getByRole("button", { name: /I've added money/ }));
    expect(
      await screen.findByRole("button", { name: "Pay and book" }),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe("when the held price runs out", () => {
  const ended = () =>
    makeQuote({ expiresAt: new Date(Date.now() - 1_000).toISOString() });

  it("gets a new price in place, keeping every field", async () => {
    post.mockResolvedValue(
      makeQuote({
        quoteId: "1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d",
        offer: makeOffer({ total: "104.20" }),
      }),
    );
    renderCheckout(ended());
    change("First and middle names", "Ada");

    expect(await screen.findByText("Your held price has run out")).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Get a new price",
      }),
    );

    expect(
      await screen.findByText(
        "The price changed from $98.70 to $104.20. Check it before you pay.",
      ),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/flights/offers/off_1/quote", {
      searchId: makeQuote().searchId,
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByLabelText("First and middle names")).toHaveValue("Ada");
    expect(
      screen.getAllByRole("button", { name: /Pay \$104\.20 from wallet/ }).length,
    ).toBeGreaterThan(0);
  });

  it("offers a new search when the fares are too old to price again", async () => {
    post.mockRejectedValue(
      new ApiError({
        message: "These prices are out of date. Please search again.",
        status: 409,
      }),
    );
    renderCheckout(ended());

    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Get a new price",
      }),
    );
    fireEvent.click(
      await within(screen.getByRole("dialog")).findByRole("button", {
        name: "Start a new search",
      }),
    );

    expect(push).toHaveBeenCalledWith(
      "/flights?from=LOS&to=ABV&depart=2099-12-20&adults=1",
    );
  });
});
