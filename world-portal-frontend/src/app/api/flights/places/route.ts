import { NextResponse } from "next/server";

import { backend } from "@/server/api/backend";
import { visitorIpHeaders } from "@/server/api/service-key";
import { applicantToken } from "@/server/applicant/backend";
import { backendErrorResponse } from "@/server/http";

/**
 * Airport and city suggestions for both flight searches: the home page's,
 * which anyone may use, and /flights (ADR 0019). The API answers this server
 * (its service key) for any visitor and counts each lookup against the
 * visitor's own address. A signed-in visitor's token goes too, so /flights
 * keeps working against an API that still asks for a sign-in.
 */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return Response.json([]);
  try {
    const token = await applicantToken().catch(() => null);
    const places = await backend<unknown>("/flights/places", {
      query: { q },
      service: true,
      token,
      headers: visitorIpHeaders(request),
    });
    return NextResponse.json(places);
  } catch (error) {
    return backendErrorResponse(error);
  }
}
