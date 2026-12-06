import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/hire",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/features/applicant/hooks/use-applicant-session", () => ({
  useApplicantSession: () => ({ isAuthenticated: false }),
}));
vi.mock("@/features/applicant/components/worldstreet-sign-in-dialog", () => ({
  WorldStreetSignInDialog: () => null,
}));
vi.mock("@/features/basket/components/basket-button", () => ({
  BasketButton: () => null,
}));

const { SiteHeader } = await import("@/components/layout/site-header");

describe("the site header", () => {
  it("marks the page you are on in the nav, and only that one", () => {
    render(<SiteHeader variant="solid" />);
    const nav = screen.getByRole("navigation", { name: "Main" });

    expect(within(nav).getByRole("link", { name: "Hire a pro" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Landing-page sections are never "here" from another page.
    expect(within(nav).getByRole("link", { name: "Visas" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(within(nav).getAllByRole("link", { current: "page" })).toHaveLength(1);
  });

  it("keeps the menu button and the theme button reachable on a phone", () => {
    render(<SiteHeader variant="solid" />);
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveClass("shrink-0");
    expect(screen.getAllByRole("button", { name: "Toggle theme" })[0]).toHaveClass(
      "max-sm:[&>span]:sr-only",
    );
  });
});
