import { render, screen, within } from "@testing-library/react";
import { ShieldCheck } from "lucide-react";
import { describe, expect, it } from "vitest";

import { PageHeader } from "@/components/ui/page-header";

describe("the page header", () => {
  it("leads back home, names this page, and titles it in two tones", () => {
    render(
      <PageHeader
        crumb="Hire a pro"
        lead="Bring the right people"
        accent="with you."
        body="Vetted pros at your destination."
      />,
    );

    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "E-Embassy" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(within(crumbs).getByText("Hire a pro")).toHaveAttribute(
      "aria-current",
      "page",
    );

    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveTextContent("Bring the right people with you.");
    expect(within(title).getByText("with you.")).toHaveClass("heading-serif");
    expect(screen.getByText("Vetted pros at your destination.")).toBeInTheDocument();
  });

  it("is compact: no eyebrow pill, and a title well under the old 42px", () => {
    render(<PageHeader crumb="Passport" lead="Get your passport" />);

    const title = screen.getByRole("heading", { level: 1 });
    expect(title.className).not.toMatch(/42px/);
    expect(title).toHaveClass("text-[24px]");
    expect(document.querySelector("[data-slot=badge]")).toBeNull();
  });

  it("shows a note as a small chip, with its icon", () => {
    render(
      <PageHeader
        crumb="Hire a pro"
        lead="Bring the right people"
        note="We handle the booking."
        noteIcon={ShieldCheck}
      />,
    );

    const note = screen.getByText("We handle the booking.");
    expect(note).toHaveClass("rounded-xl");
    expect(note.querySelector("svg")).not.toBeNull();
  });

  it("leaves the chip out when there is no note", () => {
    const { container } = render(<PageHeader crumb="Start my trip" lead="Tell us" />);
    expect(container.querySelector(".rounded-xl")).toBeNull();
  });
});
