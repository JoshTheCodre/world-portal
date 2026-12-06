import { NextResponse } from "next/server";

import type { FlightProvider } from "@/features/flights/types";
import { backend } from "@/server/api/backend";
import { DESK_ROLES, requireRole } from "@/server/auth";
import { backendErrorResponse } from "@/server/http";

/** Our LetsFG account at a glance: mode, balance, free searches left. */
export async function GET() {
  const { session, response } = await requireRole(DESK_ROLES);
  if (response) return response;
  try {
    const provider = await backend<FlightProvider>("/flights/admin/provider", {
      token: session.token,
    });
    return NextResponse.json(provider);
  } catch (error) {
    return backendErrorResponse(error);
  }
}
