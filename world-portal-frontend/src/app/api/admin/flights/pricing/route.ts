import { NextResponse } from "next/server";

import type { FlightPricing, FlightPricingOverview } from "@/features/flights/types";
import { backend } from "@/server/api/backend";
import { DESK_ROLES, requireRole } from "@/server/auth";
import { backendErrorResponse, parseBody } from "@/server/http";
import { flightPricingSchema } from "@/validations/flights";

/** Our flight fee and naira display rate, and the last 20 changes (ADR 0018 §4.4). */
export async function GET() {
  const { session, response } = await requireRole(DESK_ROLES);
  if (response) return response;
  try {
    const overview = await backend<FlightPricingOverview>("/flights/admin/pricing", {
      token: session.token,
    });
    return NextResponse.json(overview);
  } catch (error) {
    return backendErrorResponse(error);
  }
}

/** Sets a new rate and fee — managers only, as on the service. */
export async function POST(request: Request) {
  const { session, response } = await requireRole(["MANAGER"]);
  if (response) return response;

  const body = await parseBody(request, flightPricingSchema);
  if (body.response) return body.response;

  try {
    const pricing = await backend<FlightPricing>("/flights/admin/pricing", {
      method: "POST",
      token: session.token,
      body: JSON.stringify(body.data),
    });
    return NextResponse.json(
      { data: pricing, message: "Flight pricing saved" },
      { status: 201 },
    );
  } catch (error) {
    return backendErrorResponse(error);
  }
}
