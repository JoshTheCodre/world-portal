import type { AdminFlightBooking } from "@/features/flights/types";
import { backend } from "@/server/api/backend";
import { DESK_ROLES, requireRole } from "@/server/auth";
import { byDate, byNumber, listResponse, type ListSpec } from "@/server/data/list";
import { backendErrorResponse, readListParams } from "@/server/http";

const spec: ListSpec<AdminFlightBooking> = {
  statusOf: (b) => b.status,
  dateOf: (b) => b.createdAt,
  sorters: {
    createdAt: byDate((b) => b.createdAt),
    departAt: byDate((b) => b.departAt),
    total: byNumber((b) => Number(b.price.total)),
  },
  defaultSort: { key: "createdAt", dir: "desc" },
  csv: {
    filename: "flight-bookings",
    columns: [
      { header: "Reference", value: (b) => b.reference },
      { header: "Airline code (PNR)", value: (b) => b.bookingReference ?? "" },
      { header: "Status", value: (b) => b.status },
      {
        header: "Route",
        value: (b) => `${b.origin}-${b.destination}${b.returnAt ? `-${b.origin}` : ""}`,
      },
      { header: "Departs", value: (b) => b.departAt },
      { header: "Airline", value: (b) => b.airline },
      { header: "Passengers", value: (b) => b.passengerCount },
      { header: "Contact", value: (b) => b.contactEmail },
      { header: "Total", value: (b) => b.price.total },
      { header: "Service fee", value: (b) => b.price.serviceFee },
      { header: "Charged in", value: (b) => b.price.currency },
      { header: "About (NGN)", value: (b) => b.price.nairaEstimate ?? "" },
      { header: "Payment", value: (b) => b.payment },
      { header: "Wallet charge", value: (b) => b.walletChargeId ?? "" },
      { header: "Refunded", value: (b) => b.refundedAt ?? "" },
      { header: "LetsFG charged", value: (b) => b.chargedAmount ?? "" },
      { header: "LetsFG currency", value: (b) => b.offer.currency },
      { header: "LetsFG booking", value: (b) => b.providerBookingId ?? "" },
      { header: "LetsFG state", value: (b) => b.providerState ?? "" },
      { header: "Needs attention", value: (b) => (b.needsAttention ? "Yes" : "No") },
      { header: "Booked", value: (b) => b.createdAt },
    ],
  },
};

/**
 * Flight bookings for the desk (ADR 0018 §4.8). The API returns the newest
 * 500; search, the attention filter, counts, sorting and paging happen here
 * like every other console list.
 */
export async function GET(request: Request) {
  const { session, response } = await requireRole(DESK_ROLES);
  if (response) return response;

  const { params, response: invalid } = readListParams(request);
  if (invalid) return invalid;
  const attention = new URL(request.url).searchParams.get("attention") === "true";

  try {
    const rows = await backend<AdminFlightBooking[]>("/flights/admin/bookings", {
      token: session.token,
    });
    const q = params.q?.toLowerCase();
    const filtered = (Array.isArray(rows) ? rows : []).filter(
      (b) =>
        (!attention || b.needsAttention) &&
        (!q ||
          [
            b.reference,
            b.bookingReference,
            b.contactEmail,
            b.origin,
            b.destination,
            ...b.passengerNames.map((p) => `${p.given} ${p.family}`),
          ].some((field) => (field ?? "").toLowerCase().includes(q))),
    );
    return listResponse(filtered, params, spec);
  } catch (error) {
    return backendErrorResponse(error);
  }
}
