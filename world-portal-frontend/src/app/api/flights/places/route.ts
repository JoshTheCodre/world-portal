import { forwardFlights } from "@/server/flights/forward";

/** Airport and city suggestions for the search form. */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return Response.json([]);
  return forwardFlights(`/flights/places?q=${encodeURIComponent(q)}`);
}
