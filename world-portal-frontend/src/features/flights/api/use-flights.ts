import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  BookingResult,
  FlightBooking,
  FlightBookingStatus,
  FlightQuote,
  FlightSearch,
  Place,
} from "@/features/flights/types";
import { internalApi } from "@/lib/api-client";
import type { FlightBookingInput, FlightSearchInput } from "@/validations/flights";

export const flightKeys = {
  all: ["flights"] as const,
  places: (q: string) => ["flights", "places", q] as const,
  search: (id: string) => ["flights", "search", id] as const,
  mine: ["flights", "mine"] as const,
  booking: (reference: string) => ["flights", "booking", reference] as const,
};

/** The API asks LetsFG at most every 5 seconds; asking it more often is wasted. */
const SEARCH_POLL_MS = 4_000;
/** The API checks a ticketing booking at most every 15 seconds. */
const BOOKING_POLL_MS = 10_000;
const UNFINISHED: FlightBookingStatus[] = ["PENDING_PAYMENT", "PAID", "TICKETING"];

export function usePlaces(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: flightKeys.places(q),
    queryFn: () =>
      internalApi.get<Place[]>(`/flights/places?q=${encodeURIComponent(q)}`),
    enabled: q.length >= 2,
    staleTime: 5 * 60_000,
  });
}

/** Starts a search; the answer has an id to follow while airlines reply. */
export function useStartFlightSearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FlightSearchInput) =>
      internalApi.post<FlightSearch>("/flights/searches", input),
    onSuccess: (search) =>
      queryClient.setQueryData(flightKeys.search(search.id), search),
  });
}

/** A search's progress, then its offers. Polls until it finishes. */
export function useFlightSearch(id: string | null) {
  return useQuery({
    queryKey: flightKeys.search(id ?? ""),
    queryFn: () =>
      internalApi.get<FlightSearch>(
        `/flights/searches/${encodeURIComponent(id ?? "")}`,
      ),
    enabled: Boolean(id),
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "searching" ? SEARCH_POLL_MS : false,
  });
}

/** Opens one offer and locks its dollar total for 15 minutes. */
export function useFlightQuote() {
  return useMutation({
    mutationFn: ({ offerId, searchId }: { offerId: string; searchId: string }) =>
      internalApi.post<FlightQuote>(
        `/flights/offers/${encodeURIComponent(offerId)}/quote`,
        { searchId },
      ),
  });
}

export function useBookFlight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FlightBookingInput) =>
      internalApi.post<BookingResult>("/flights/bookings", input),
    onSuccess: (result) =>
      queryClient.setQueryData(
        flightKeys.booking(result.booking.reference),
        result.booking,
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: flightKeys.mine }),
  });
}

export function useMyFlights() {
  return useQuery({
    queryKey: flightKeys.mine,
    queryFn: () => internalApi.get<FlightBooking[]>("/flights/bookings"),
  });
}

/** One booking; refreshes while the airline is still issuing the ticket. */
export function useMyFlight(reference: string) {
  return useQuery({
    queryKey: flightKeys.booking(reference),
    queryFn: () =>
      internalApi.get<FlightBooking>(
        `/flights/bookings/${encodeURIComponent(reference)}`,
      ),
    refetchInterval: (query) =>
      query.state.data && UNFINISHED.includes(query.state.data.status)
        ? BOOKING_POLL_MS
        : false,
  });
}
