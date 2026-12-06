import { afterEach, describe, expect, it, vi } from "vitest";

import type ServicePage from "@/app/(app)/services/[slug]/page";
import type * as Env from "@/config/env";

/**
 * Every place outside the flights pages that used to say flights were
 * "coming soon" follows NEXT_PUBLIC_FLIGHTS_ENABLED: off, it still says so;
 * on, it sends people to the real search. Hotels and experiences stay "soon".
 *
 * `flightsEnabled` is read once, when a module loads, so each case resets the
 * module graph and loads the modules again with the switch set.
 */
const flags = vi.hoisted(() => ({ open: false }));

vi.mock("@/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof Env>();
  return {
    ...actual,
    get flightsEnabled() {
      return flags.open;
    },
  };
});

async function load(open: boolean) {
  flags.open = open;
  vi.resetModules();
  const [destinations, pageContext, voice, contact, servicePage] = await Promise.all([
    import("@/features/vivid/destinations"),
    import("@/features/vivid/page-context"),
    import("@/server/vivid/voice-instructions"),
    import("@/components/sections/contact"),
    import("@/app/(app)/services/[slug]/page"),
  ]);
  return { destinations, pageContext, voice, contact, servicePage };
}

const params = (slug: string) =>
  ({ params: Promise.resolve({ slug }) }) as Parameters<typeof ServicePage>[0];

afterEach(() => {
  flags.open = false;
});

describe.each([
  { open: false, label: "off" },
  { open: true, label: "on" },
])("with flights $label", ({ open }) => {
  it("points Vivid's flights destination at the right page", async () => {
    const { destinations } = await load(open);
    const flight = destinations.VIVID_DESTINATIONS.find((d) => d.id === "flights");
    expect(flight?.path).toBe(open ? "/flights" : "/services/flights");
    expect(flight?.label.includes("coming soon")).toBe(!open);
    // Hotels and experiences are not part of this switch.
    const hotels = destinations.VIVID_DESTINATIONS.find((d) => d.id === "hotels");
    expect(hotels?.label).toContain("coming soon");
  });

  it("tells Vivid whether flights are open", async () => {
    const { pageContext, voice } = await load(open);
    expect(pageContext.getPageInfo("/").summary.includes("flights (open")).toBe(open);
    expect(
      pageContext.getPageInfo("/services/hotels").summary.includes("flights"),
    ).toBe(!open);
    expect(pageContext.getPageInfo("/flights").name === "Flights").toBe(open);

    const text = voice.buildVividVoiceInstructions();
    expect(text.includes("Flights are open")).toBe(open);
    expect(text.includes("Flights, hotels and experiences are coming soon")).toBe(
      !open,
    );
    expect(text).toMatch(/[Hh]otels and experiences are coming soon/);
  });

  it("marks flights in the contact list as live only when open", async () => {
    const { contact } = await load(open);
    const services = contact.contactServices(open);
    const flight = services.find((s) => s.label === "Flight booking");
    expect(flight).toMatchObject(
      open
        ? { href: "/flights", status: "live" }
        : { href: "/services/flights", status: "soon" },
    );
    expect(services.find((s) => s.label === "Hotel booking")?.status).toBe("soon");
    // Hrefs are the list's keys, so they must stay unique.
    expect(new Set(services.map((s) => s.href)).size).toBe(services.length);
  });

  it("sends the header's Flights link to the search only when open", async () => {
    flags.open = open;
    vi.resetModules();
    const { mainNav } = await import("@/config/navigation");
    expect(mainNav.find((item) => item.title === "Flights")?.href).toBe(
      open ? "/flights" : "/#flights-hotels",
    );
  });

  it("redirects the flights coming-soon page to the search only when open", async () => {
    const { servicePage } = await load(open);
    const render = servicePage.default(params("flights"));
    if (open) {
      await expect(render).rejects.toMatchObject({
        digest: expect.stringContaining("/flights"),
      });
    } else {
      await expect(render).resolves.toBeTruthy();
    }
    // The other services keep their pages either way.
    await expect(servicePage.default(params("hotels"))).resolves.toBeTruthy();
  });
});
