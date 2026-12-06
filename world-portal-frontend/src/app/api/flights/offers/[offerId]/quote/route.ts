import { forwardFlights, notFound, SAFE_ID } from "@/server/flights/forward";
import { parseBody } from "@/server/http";
import { quoteOfferSchema } from "@/validations/flights";

/** Opens an offer from a search and locks its dollar total for 15 minutes. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/flights/offers/[offerId]/quote">,
) {
  const { offerId } = await params;
  if (!SAFE_ID.test(offerId)) return notFound();
  const { data, response } = await parseBody(request, quoteOfferSchema);
  if (response) return response;
  return forwardFlights(`/flights/offers/${offerId}/quote`, {
    method: "POST",
    body: data,
    status: 201,
  });
}
