import { NextResponse } from "next/server";

import { applicantBackend } from "@/server/applicant/backend";
import { backendErrorResponse } from "@/server/http";

/**
 * Forwards a flights call to the World Portal API as the signed-in
 * WorldStreet applicant (ADR 0018). The browser never sees the API's
 * address or token; errors keep their status and message so the page can
 * say what happened (402 not enough in the wallet, 409 price expired or fare gone, 503 not priced yet, …).
 */
export async function forwardFlights(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; status?: number } = {},
) {
  try {
    const data = await applicantBackend<unknown>(path, {
      method: init.method ?? "GET",
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    return NextResponse.json(data, { status: init.status ?? 200 });
  } catch (error) {
    return backendErrorResponse(error);
  }
}

/** Path segments from the URL are checked before they reach the API. */
export const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
/** Search ids are our own UUIDs. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function notFound() {
  return NextResponse.json({ message: "Not found" }, { status: 404 });
}
