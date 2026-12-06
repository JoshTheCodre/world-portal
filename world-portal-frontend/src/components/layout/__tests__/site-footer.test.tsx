import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SiteFooter } from "@/components/layout/site-footer";
import { mainNav } from "@/config/navigation";
import { siteConfig } from "@/config/site";

describe("the site footer", () => {
  it("carries the tagline under the logo", () => {
    render(<SiteFooter />);
    expect(screen.getByText(`${siteConfig.tagline}.`)).toBeInTheDocument();
  });

  it("lists every nav link in one tone, none stuck looking selected", () => {
    render(<SiteFooter />);
    const links = within(screen.getByRole("navigation", { name: "Footer" }))
      .getAllByRole("link")
      .filter((a) => !a.getAttribute("target"));

    expect(links.map((a) => a.textContent)).toEqual(mainNav.map((i) => i.title));
    const tones = new Set(links.map((a) => a.className));
    expect(tones.size).toBe(1);
  });

  it("opens the social links in a new tab without handing over the opener", () => {
    render(<SiteFooter />);
    for (const name of ["Facebook", "Instagram"]) {
      for (const link of screen.getAllByRole("link", { name })) {
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
    }
  });

  it("closes with the rights line and the parent company", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/All rights reserved\./)).toBeInTheDocument();
    expect(screen.getByText(`A ${siteConfig.parent} service`)).toBeInTheDocument();
    expect(screen.getByText("Open every day")).toBeInTheDocument();
  });
});
