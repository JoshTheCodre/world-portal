import { forwardFlights, notFound, SAFE_ID } from "@/server/flights/forward";

/** One of the applicant's flights (someone else's answers 404). */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/flights/bookings/[reference]">,
) {
  const { reference } = await params;
  if (!SAFE_ID.test(reference)) return notFound();
  return forwardFlights(`/flights/bookings/${reference}`);
}
