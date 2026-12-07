import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Logo } from "@/components/common/logo";

describe("Logo", () => {
  it("is one inline SVG under the site's name, not an image file", () => {
    const { container } = render(<Logo />);

    expect(screen.getByRole("link", { name: "E-Embassy" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("gives every copy its own gradient ids, so a hidden copy can't blank another", () => {
    const { container } = render(
      <>
        <Logo />
        <Logo />
      </>,
    );
    const ids = [...container.querySelectorAll("linearGradient")].map((g) => g.id);

    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("draws the wings from the brand ramp, so the admin's gold palette recolours them", () => {
    const { container } = render(<Logo gold />);
    const stops = [...container.querySelectorAll("stop")].map(
      (s) => s.getAttribute("style") ?? "",
    );

    expect(stops.some((s) => s.includes("var(--brand-600)"))).toBe(true);
  });
});
