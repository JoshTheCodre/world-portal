import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * NEXT_PUBLIC_* values are inlined when `pnpm build` runs inside the image, so
 * the Dockerfile has to pass each one in as a build arg. One that is missing
 * is silently left at its default on the live site: that is how flights stayed
 * "Not open yet" with NEXT_PUBLIC_FLIGHTS_ENABLED=true set on the server.
 */
// A Windows checkout has CRLF line endings; the patterns below expect LF.
const read = (path: string) =>
  readFileSync(join(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");

function publicKeys() {
  const schema = /const clientSchema = z\.object\(\{([\s\S]*?)\n\}\);/.exec(
    read("src/config/env.ts"),
  );
  if (!schema) throw new Error("clientSchema not found in src/config/env.ts");
  return [...schema[1].matchAll(/^ {2}(NEXT_PUBLIC_[A-Z0-9_]+):/gm)].map((m) => m[1]);
}

function builderStage() {
  const stage = /FROM base AS builder\n([\s\S]*?)\nFROM /.exec(read("Dockerfile"));
  if (!stage) throw new Error("builder stage not found in Dockerfile");
  return stage[1];
}

describe("Dockerfile", () => {
  const keys = publicKeys();
  const builder = builderStage();

  it("finds the public settings to check", () => {
    expect(keys).toContain("NEXT_PUBLIC_FLIGHTS_ENABLED");
    expect(keys).toContain("NEXT_PUBLIC_API_URL");
  });

  it.each(keys)("passes %s into the build", (key) => {
    expect(builder).toMatch(new RegExp(`^ARG ${key}$`, "m"));
    expect(builder).toMatch(new RegExp(`\\b${key}=\\$${key}\\b`));
  });
});
