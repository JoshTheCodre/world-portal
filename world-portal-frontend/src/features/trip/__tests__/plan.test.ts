import { describe, expect, it } from "vitest";

import {
  buildPlan,
  isExtraOpen,
  primaryStep,
  type TripAnswers,
} from "@/features/trip/plan";

const base: TripAnswers = {
  origin: "NG",
  destination: "CA",
  passport: null,
  visa: null,
  extras: [],
};

/**
 * The ordering here is the actual dependency chain, not presentation: a visa
 * is stamped into a passport, so a missing passport has to come first or the
 * visa application is wasted money.
 */
describe("buildPlan", () => {
  it("sends someone with no passport to the passport page first", () => {
    const [first] = buildPlan({ ...base, passport: "no", visa: "no" });
    expect(first.href).toBe("/passport");
    expect(first.state).toBe("now");
  });

  it("treats an expiring passport as blocking too", () => {
    const [first] = buildPlan({ ...base, passport: "expiring", visa: "no" });
    expect(first.href).toBe("/passport");
    expect(first.state).toBe("now");
  });

  it("holds the visa back until the passport is sorted", () => {
    const steps = buildPlan({ ...base, passport: "no", visa: "no" });
    expect(steps.find((s) => s.id === "visa")?.state).toBe("next");
  });

  it("makes the visa the immediate step when the passport is fine", () => {
    const steps = buildPlan({ ...base, passport: "yes", visa: "no" });
    expect(steps.find((s) => s.id === "passport")?.state).toBe("done");
    expect(steps.find((s) => s.id === "visa")?.state).toBe("now");
  });

  it("marks both done when the traveller already has everything", () => {
    const steps = buildPlan({ ...base, passport: "yes", visa: "yes" });
    expect(steps.every((s) => s.state === "done")).toBe(true);
    expect(primaryStep(steps)).toBeUndefined();
  });

  it("names the destination in the visa step", () => {
    const steps = buildPlan({ ...base, passport: "yes", visa: "unsure" });
    expect(steps.find((s) => s.id === "visa")?.title).toContain("Canada");
  });

  it("adds only the extras that were asked for", () => {
    const steps = buildPlan({
      ...base,
      passport: "yes",
      visa: "yes",
      extras: ["experiences"],
    });
    expect(steps.some((s) => s.id === "experiences")).toBe(true);
    expect(steps.some((s) => s.id === "flights-hotels")).toBe(false);
  });

  it("collapses flights and hotels into one step", () => {
    const steps = buildPlan({
      ...base,
      passport: "yes",
      visa: "yes",
      extras: ["flights", "hotels"],
    });
    expect(steps.filter((s) => s.id === "flights-hotels")).toHaveLength(1);
  });

  it("marks unopened services as soon, never as the next action", () => {
    const steps = buildPlan({
      ...base,
      passport: "yes",
      visa: "yes",
      extras: ["flights"],
    });
    expect(steps.find((s) => s.id === "flights-hotels")?.state).toBe("soon");
    expect(primaryStep(steps)).toBeUndefined();
  });
});

/** Once NEXT_PUBLIC_FLIGHTS_ENABLED is on, flights stop being "soon"; hotels and tours do not. */
describe("buildPlan with flights open", () => {
  const open = { flightsOpen: true };

  it("only flights count as open, and only when the switch is on", () => {
    expect(isExtraOpen("flights", open)).toBe(true);
    expect(isExtraOpen("flights")).toBe(false);
    expect(isExtraOpen("flights", { flightsOpen: false })).toBe(false);
    expect(isExtraOpen("hotels", open)).toBe(false);
    expect(isExtraOpen("experiences", open)).toBe(false);
  });

  it("sends flights straight to the search, not the coming-soon page", () => {
    const steps = buildPlan(
      { ...base, passport: "yes", visa: "yes", extras: ["flights"] },
      open,
    );
    const flight = steps.find((s) => s.id === "flights");
    expect(flight).toMatchObject({
      href: "/flights",
      cta: "Search flights",
      state: "next",
    });
    expect(steps.some((s) => s.state === "soon")).toBe(false);
    expect(steps.some((s) => s.href === "/services/flights")).toBe(false);
    // With the paperwork done, booking the flight is the thing to do next.
    expect(primaryStep(steps)?.id).toBe("flights");
  });

  it("keeps flights after the paperwork and tells them to book once the visa is approved", () => {
    const steps = buildPlan(
      { ...base, passport: "yes", visa: "no", extras: ["flights"] },
      open,
    );
    expect(steps.map((s) => s.id)).toEqual(["passport", "visa", "flights"]);
    expect(primaryStep(steps)?.id).toBe("visa");
    expect(steps.at(-1)?.body).toMatch(/once your visa is approved/);
  });

  it("splits hotels out as their own coming-soon step", () => {
    const steps = buildPlan(
      { ...base, passport: "yes", visa: "yes", extras: ["flights", "hotels"] },
      open,
    );
    expect(steps.find((s) => s.id === "flights")?.state).toBe("next");
    expect(steps.find((s) => s.id === "hotels")).toMatchObject({
      state: "soon",
      href: "/services/hotels",
    });
    expect(steps.some((s) => s.id === "flights-hotels")).toBe(false);
  });

  it("sends hotels alone to the hotels page, not the flights one", () => {
    const steps = buildPlan(
      { ...base, passport: "yes", visa: "yes", extras: ["hotels"] },
      open,
    );
    expect(steps.some((s) => s.id === "flights")).toBe(false);
    expect(steps.find((s) => s.id === "hotels")).toMatchObject({
      state: "soon",
      href: "/services/hotels",
    });
  });
});

describe("country search", () => {
  it("finds countries by the name people actually type", async () => {
    const { countries, matchesQuery } = await import("@/lib/countries");
    const find = (q: string) => countries.filter((c) => matchesQuery(c, q));

    // Intl.DisplayNames says "Türkiye"; travellers type "Turkey".
    expect(find("Turkey").map((c) => c.code)).toContain("TR");
    expect(find("UK").map((c) => c.code)).toContain("GB");
    expect(find("USA").map((c) => c.code)).toContain("US");
    expect(find("UAE").map((c) => c.code)).toContain("AE");
    expect(find("Holland").map((c) => c.code)).toContain("NL");
    expect(find("South Korea").map((c) => c.code)).toContain("KR");
  });

  it("still matches the official name and the ISO code", async () => {
    const { countries, matchesQuery } = await import("@/lib/countries");
    const find = (q: string) => countries.filter((c) => matchesQuery(c, q));
    expect(find("Nigeria").map((c) => c.code)).toContain("NG");
    expect(find("ng").map((c) => c.code)).toContain("NG");
  });
});
