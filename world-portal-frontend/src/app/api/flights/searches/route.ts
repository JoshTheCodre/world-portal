import { forwardFlights } from "@/server/flights/forward";
import { parseBody } from "@/server/http";
import { flightSearchSchema } from "@/validations/flights";

/** Starts a flight search as the signed-in applicant; poll the id it returns. */
export async function POST(request: Request) {
  const { data, response } = await parseBody(request, flightSearchSchema);
  if (response) return response;
  return forwardFlights("/flights/searches", {
    method: "POST",
    body: data,
    status: 201,
  });
}
