import { forwardFlights } from "@/server/flights/forward";
import { parseBody } from "@/server/http";
import { flightBookingSchema } from "@/validations/flights";

/** The signed-in applicant's flights, newest first. */
export async function GET() {
  return forwardFlights("/flights/bookings");
}

/** Pays from the WorldStreet wallet and books. */
export async function POST(request: Request) {
  const { data, response } = await parseBody(request, flightBookingSchema);
  if (response) return response;
  return forwardFlights("/flights/bookings", {
    method: "POST",
    body: data,
    status: 201,
  });
}
