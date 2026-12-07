import { z } from "zod";

import { parseClientIpHeader } from "@/config/client-ip";

const DEV_ADMIN_PASSWORD = "worldportal";
const DEV_AGENCY_PASSWORD = "worldportal-agency";
const DEV_SESSION_SECRET = "world-portal-dev-session-secret";
/** The value .env.example ships, matching the backend's local key. Public. */
const DEV_SERVICE_AUTH_KEY = "local-dev-service-key-not-for-production";

/** Production minimums. Development keeps the looser schema minimums below. */
const MIN_PRODUCTION_ADMIN_PASSWORD = 16;
const MIN_PRODUCTION_SESSION_SECRET = 32;

/**
 * A variable that is *declared* but left blank arrives as `""`, not as absent —
 * this is what Vercel and most CI do, and it is the difference between a build
 * that works locally and one that dies on deploy. zod's `.default()` and
 * `.optional()` only fire on `undefined`, so `""` skips the fallback and then
 * fails `z.url()` instead. Normalise blanks to absent before parsing.
 *
 * This is not hypothetical: an empty NEXT_PUBLIC_SITE_URL reached
 * `new URL(siteConfig.url)` in the root layout and failed a Vercel build with
 * ERR_INVALID_URL.
 */
function withoutBlanks(source: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(source).map(([key, value]) => [
      key,
      typeof value === "string" && value.trim() === "" ? undefined : value,
    ]),
  );
}

/**
 * Where the site is served from. Explicit configuration wins; on Vercel we can
 * infer the deployment's own origin, so a preview or a first deploy works with
 * nothing set at all; localhost is the last resort.
 *
 * `NEXT_PUBLIC_VERCEL_URL` carries a bare host with no scheme.
 */
function defaultSiteUrl() {
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL?.trim();
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

/**
 * Fail the build loudly on a missing/invalid env var instead of failing at
 * runtime in front of a user. Add new vars here, not scattered across the app.
 *
 * NEXT_PUBLIC_* values are inlined at build time, so they must be referenced
 * as full literals (`process.env.NEXT_PUBLIC_X`) — never computed.
 */
const clientSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default(defaultSiteUrl),
  /** World Portal API origin, including its `/api` prefix. */
  NEXT_PUBLIC_API_URL: z.url().optional(),
  NEXT_PUBLIC_GA_ID: z.string().optional(),
  /**
   * WorldSpace — the sister social platform under the same parent (Tsion).
   * Public origin only: it is where a post card sends the visitor.
   *
   * The default is an obvious placeholder, not a guess at the real domain.
   * Set this to the real WorldSpace origin before launch.
   */
  NEXT_PUBLIC_WORLDSPACE_URL: z.url().default("https://worldspace.example"),
  /**
   * Flight booking (ADR 0018). "true" opens /flights and the section's
   * "Search flights" button; anything else keeps flights "coming soon".
   * The API has its own FLIGHTS_ENABLED; both must be on.
   */
  NEXT_PUBLIC_FLIGHTS_ENABLED: z.enum(["true", "false"]).default("false"),
  /**
   * WorldStreet — the parent platform, and the only place anyone signs in.
   * E-Embassy has no login of its own: it shares WorldStreet's Clerk instance
   * (NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY / CLERK_SECRET_KEY, read by Clerk
   * directly) and sends signed-out applicants to these pages with a
   * `redirect_url` back to where they were going.
   */
  NEXT_PUBLIC_WORLDSTREET_URL: z.url().default("https://www.worldstreetgold.com"),
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: z
    .url()
    .default("https://www.worldstreetgold.com/login"),
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: z
    .url()
    .default("https://www.worldstreetgold.com/register"),
  /**
   * Where a short wallet goes to add money: the WorldStreet dashboard, not
   * the hub's home page. Flights' "Add money in WorldStreet" opens it.
   */
  NEXT_PUBLIC_WORLDSTREET_TOPUP_URL: z
    .url()
    .default("https://worldstreetgold.com/welcome"),
});

const serverShape = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /**
   * The World Portal API, including its `/api` prefix. Server-side only:
   * the console proxies through route handlers so the access token never
   * reaches the browser. Falls back to the public value so one variable is
   * enough in development.
   */
  WORLD_PORTAL_API_URL: z
    .url()
    // Same blank trap as above: a declared-but-empty NEXT_PUBLIC_API_URL
    // would otherwise become an empty default and fail `z.url()`.
    .default(
      () => process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:4000/api",
    ),
  // Console credentials. The defaults exist so a fresh clone runs, and are
  // refused in production below — shipping them would publish the password.
  ADMIN_EMAIL: z.email().default("admin@worldportal.travel"),
  ADMIN_PASSWORD: z.string().min(8).default(DEV_ADMIN_PASSWORD),
  SESSION_SECRET: z.string().min(16).default(DEV_SESSION_SECRET),
  /**
   * @deprecated Unused. Agencies sign in with an emailed code
   * (src/server/agency/auth.ts) and nothing reads this any more, so production
   * no longer requires it. Still parsed so an old deployment that sets it keeps
   * booting; remove it once no environment sets it.
   */
  AGENCY_PASSWORD: z.string().min(8).default(DEV_AGENCY_PASSWORD),
  /**
   * Shared with the World Portal API (its SERVICE_AUTH_KEY), sent as
   * `x-service-key` by this server only — see `src/server/api/service-key.ts`.
   * The service issues console tokens to holders of it, and answers the agency
   * portal's and the console helpers' routes only for them. Required in
   * production (below), where the local development value is refused.
   */
  SERVICE_AUTH_KEY: z.string().min(32).optional(),
  /**
   * The request header that names the visitor's IP, set by this deployment's
   * own proxy — see `visitorIpHeaders()` in src/server/api/service-key.ts.
   * Unset picks a default for the platform. Behind Cloudflare it must be
   * `cf-connecting-ip`.
   */
  CLIENT_IP_HEADER: z
    .string()
    .transform((value, ctx) => {
      const header = parseClientIpHeader(value);
      if (!header) {
        ctx.addIssue({
          code: "custom",
          message:
            "CLIENT_IP_HEADER must be one of x-vercel-forwarded-for, cf-connecting-ip, x-real-ip or x-forwarded-for.",
        });
        return z.NEVER;
      }
      return header;
    })
    .optional(),
  /**
   * The future WorldSpace posts API origin. Optional on purpose: absent
   * means the feed falls back to the curated placeholder posts, which is a
   * supported state, not a misconfiguration. Server-side only so any key the
   * API eventually needs never reaches the browser.
   */
  WORLDSPACE_API_URL: z.url().optional(),
  /**
   * Vivid voice — Sira, WorldStreet's voice session broker. The key is the
   * same one the WorldStreet app uses and is read only by
   * `src/server/vivid/sira.ts`; the browser only ever sees a single-use
   * session token. Unset means the orb answers "unavailable", nothing more.
   */
  SIRA_API_KEY: z.string().min(1).optional(),
  SIRA_API_URL: z.url().optional(),
  /**
   * Vivid is free on E-Embassy today. "true" makes it honour WorldStreet's
   * paid Vivid subscription instead — see `src/server/vivid/access.ts`.
   */
  VIVID_REQUIRE_SUBSCRIPTION: z.enum(["true", "false"]).default("false"),
});

const serverSchema = serverShape.superRefine((env, ctx) => {
  if (env.NODE_ENV !== "production") return;

  if (env.ADMIN_PASSWORD === DEV_ADMIN_PASSWORD) {
    ctx.addIssue({
      code: "custom",
      path: ["ADMIN_PASSWORD"],
      message: "Set ADMIN_PASSWORD in production — the development default is public.",
    });
  }
  if (env.ADMIN_PASSWORD.length < MIN_PRODUCTION_ADMIN_PASSWORD) {
    ctx.addIssue({
      code: "custom",
      path: ["ADMIN_PASSWORD"],
      message: `ADMIN_PASSWORD must be at least ${MIN_PRODUCTION_ADMIN_PASSWORD} characters in production — it is the shared gate to the admin console.`,
    });
  }
  if (env.SESSION_SECRET === DEV_SESSION_SECRET) {
    ctx.addIssue({
      code: "custom",
      path: ["SESSION_SECRET"],
      message: "Set SESSION_SECRET in production — the development default is public.",
    });
  }
  if (env.SESSION_SECRET.length < MIN_PRODUCTION_SESSION_SECRET) {
    ctx.addIssue({
      code: "custom",
      path: ["SESSION_SECRET"],
      message: `SESSION_SECRET must be at least ${MIN_PRODUCTION_SESSION_SECRET} characters in production — generate one with: openssl rand -base64 32`,
    });
  }
  if (!env.SERVICE_AUTH_KEY) {
    ctx.addIssue({
      code: "custom",
      path: ["SERVICE_AUTH_KEY"],
      message:
        "Set SERVICE_AUTH_KEY in production (32+ characters, the backend's own value) — without it console sign-in and the agency portal are refused.",
    });
  } else if (env.SERVICE_AUTH_KEY === DEV_SERVICE_AUTH_KEY) {
    ctx.addIssue({
      code: "custom",
      path: ["SERVICE_AUTH_KEY"],
      message:
        "Set a private SERVICE_AUTH_KEY in production — the local development key from .env.example is public.",
    });
  }
});

const clientEnv = clientSchema.safeParse(
  withoutBlanks({
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_GA_ID: process.env.NEXT_PUBLIC_GA_ID,
    NEXT_PUBLIC_WORLDSPACE_URL: process.env.NEXT_PUBLIC_WORLDSPACE_URL,
    NEXT_PUBLIC_FLIGHTS_ENABLED: process.env.NEXT_PUBLIC_FLIGHTS_ENABLED,
    NEXT_PUBLIC_WORLDSTREET_URL: process.env.NEXT_PUBLIC_WORLDSTREET_URL,
    NEXT_PUBLIC_CLERK_SIGN_IN_URL: process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL,
    NEXT_PUBLIC_CLERK_SIGN_UP_URL: process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL,
    NEXT_PUBLIC_WORLDSTREET_TOPUP_URL: process.env.NEXT_PUBLIC_WORLDSTREET_TOPUP_URL,
  }),
);

if (!clientEnv.success) {
  console.error(
    "Invalid public environment variables:",
    z.treeifyError(clientEnv.error),
  );
  throw new Error("Invalid public environment variables");
}

export const env = clientEnv.data;

/** Whether flight booking is open on the site (ADR 0018). */
export const flightsEnabled = env.NEXT_PUBLIC_FLIGHTS_ENABLED === "true";

/** Server-only. Importing this from a client component is a build error. */
export function serverEnv() {
  const parsed = serverSchema.safeParse(withoutBlanks(process.env));
  if (!parsed.success) {
    console.error(
      "Invalid server environment variables:",
      z.treeifyError(parsed.error),
    );
    throw new Error("Invalid server environment variables");
  }
  return parsed.data;
}

/**
 * The server settings the applicant side reads — the backend URL, Vivid and
 * WorldSpace — and nothing else.
 *
 * `serverEnv()` refuses to run at all in production while a console setting
 * is unset, weak or a dev default, which is right for the consoles and wrong
 * for everyone else: an unset (now deprecated) AGENCY_PASSWORD once took down
 * applicant sign-up, "My applications" and Vivid. So the applicant paths validate only
 * what they use, and a console misconfiguration stays in the consoles.
 */
const applicantSchema = serverShape.pick({
  NODE_ENV: true,
  WORLD_PORTAL_API_URL: true,
  WORLDSPACE_API_URL: true,
  SIRA_API_KEY: true,
  SIRA_API_URL: true,
  VIVID_REQUIRE_SUBSCRIPTION: true,
});

/** Server-only. For applicant and Vivid code; the consoles use `serverEnv()`. */
export function applicantEnv() {
  const parsed = applicantSchema.safeParse(withoutBlanks(process.env));
  if (!parsed.success) {
    console.error(
      "Invalid server environment variables:",
      z.treeifyError(parsed.error),
    );
    throw new Error("Invalid server environment variables");
  }
  return parsed.data;
}

export const isProduction = process.env.NODE_ENV === "production";
export const isDevelopment = process.env.NODE_ENV === "development";
