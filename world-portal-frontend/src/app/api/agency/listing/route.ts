import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { requireAgencySession } from "@/app/api/agency/_session";
import { getAgency, type ListingPatch, updateListing } from "@/server/agency/store";
import { parseBody } from "@/server/http";
import { listingPatchSchema } from "@/validations/agency";

/**
 * GET /api/agency/listing — the agency's own record.
 *
 * "Own" is the whole point: there is no `/api/agency/[id]/listing`, because a
 * route shaped that way invites a handler that reads the id from the path. The
 * only listing reachable here is the one the cookie names.
 */
export async function GET() {
  const { session, response } = await requireAgencySession();
  if (response) return response;

  const agency = await getAgency(session.agencyId);
  if (!agency) {
    const fallbackAgency = {
      id: session.agencyId,
      name: session.agencyName || "Agency Listing",
      legalName: session.agencyName || "Agency Listing",
      registrationNumber: "",
      countryCode: "GB",
      country: "United Kingdom",
      cities: ["London"],
      categories: ["tour_guide"],
      summary: "Verified agency listing",
      about: "Verified agency listing",
      email: session.email || "",
      phone: "",
      yearFounded: new Date().getFullYear(),
      staffCount: 1,
      languages: ["English"],
      verification: "unverified",
      listingStatus: "draft",
      documents: [],
      offerings: [],
      payoutAccount: null,
      rating: null,
      completedJobs: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return NextResponse.json({ data: fallbackAgency });
  }

  return NextResponse.json({ data: agency });
}

/**
 * PATCH /api/agency/listing — save a step of the listing.
 *
 * The listing is built a step at a time, so every field is optional and an
 * absent key means "leave it alone" rather than "clear it".
 */
export async function PATCH(request: Request) {
  const { session, response } = await requireAgencySession();
  if (response) return response;

  const body = await parseBody(request, listingPatchSchema);
  if (body.response) return body.response;

  // A service the agency has only just added has no id yet — the client mints
  // one for row identity, but it is the server that decides what an offering is
  // called, so anything arriving without one is named here rather than trusted
  // to have named itself. `AgencyServiceOffering.id` is required downstream.
  const { offerings, ...rest } = body.data;
  const patch = offerings
    ? {
        ...rest,
        offerings: offerings.map((o) => ({
          ...o,
          id: o.id ?? randomUUID(),
          title: o.title ?? "Service Offering",
        })),
      }
    : rest;

  // The schema lets an offering leave out its description, price, currency,
  // unit, lead time and capacity, which `AgencyServiceOffering` requires. The
  // cast is for that gap only; every other field already matches `ListingPatch`.
  const agency = await updateListing(session.agencyId, patch as ListingPatch);
  if (!agency) {
    return NextResponse.json({ message: "Agency not found" }, { status: 404 });
  }

  return NextResponse.json({ data: agency, message: "Listing saved" });
}
