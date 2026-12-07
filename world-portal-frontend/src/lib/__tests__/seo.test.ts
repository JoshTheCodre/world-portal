import { describe, expect, it } from "vitest";

import { buildMetadata } from "@/lib/seo";
import { absoluteUrl } from "@/lib/utils";

/** The first image a metadata field names, whatever shape Next allows. */
function firstImage(images: unknown) {
  const list = Array.isArray(images) ? images : [images];
  return list[0] as { url: string; width?: number; height?: number };
}

describe("buildMetadata link previews", () => {
  it("names the site's share image when a page has none of its own", () => {
    const meta = buildMetadata({ title: "Flights", path: "/flights" });

    for (const images of [meta.openGraph?.images, meta.twitter?.images]) {
      const image = firstImage(images);
      expect(image.url).toBe(absoluteUrl("/opengraph-image"));
      expect(image).toMatchObject({ width: 1200, height: 630 });
    }
  });

  it("uses a page's own image when it has one", () => {
    const meta = buildMetadata({ image: "/images/cover.jpg" });

    expect(firstImage(meta.openGraph?.images).url).toBe(
      absoluteUrl("/images/cover.jpg"),
    );
    expect(firstImage(meta.twitter?.images).url).toBe(absoluteUrl("/images/cover.jpg"));
  });
});
