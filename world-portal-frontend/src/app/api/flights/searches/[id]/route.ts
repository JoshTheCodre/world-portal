import { forwardFlights, notFound, UUID } from "@/server/flights/forward";

/** A search's progress, and its offers once the airlines have answered. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/flights/searches/[id]">,
) {
  const { id } = await params;
  if (!UUID.test(id)) return notFound();
  return forwardFlights(`/flights/searches/${id}`);
}
