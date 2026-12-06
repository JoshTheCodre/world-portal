import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  AdminFlightBooking,
  FlightPricing,
  FlightPricingOverview,
  FlightProvider,
} from "@/features/flights/types";
import { internalApi } from "@/lib/api-client";
import type { ApiResponse, ListParams, Paginated } from "@/types";
import type { FlightPricingInput } from "@/validations/flights";

export const adminFlightKeys = {
  all: ["admin", "flights"] as const,
  list: (params: ListParams & { attention?: boolean }) =>
    [...adminFlightKeys.all, "list", params] as const,
  pricing: ["admin", "flights", "pricing"] as const,
  provider: ["admin", "flights", "provider"] as const,
};

export function useAdminFlights(params: ListParams & { attention?: boolean }) {
  const { attention, ...rest } = params;
  return useQuery({
    queryKey: adminFlightKeys.list(params),
    queryFn: () =>
      internalApi.get<Paginated<AdminFlightBooking>>("/admin/flights", {
        params: { ...rest, ...(attention ? { attention: "true" } : {}) },
      }),
    placeholderData: keepPreviousData,
  });
}

/** The fee and naira display rate in force, and the last 20 changes. */
export function useFlightPricing() {
  return useQuery({
    queryKey: adminFlightKeys.pricing,
    queryFn: () => internalApi.get<FlightPricingOverview>("/admin/flights/pricing"),
  });
}

export function useSetFlightPricing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FlightPricingInput) =>
      internalApi.post<ApiResponse<FlightPricing>>("/admin/flights/pricing", input),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: adminFlightKeys.pricing }),
  });
}

/** Our LetsFG account: mode, balance, free searches left. */
export function useFlightProvider() {
  return useQuery({
    queryKey: adminFlightKeys.provider,
    queryFn: () => internalApi.get<FlightProvider>("/admin/flights/provider"),
    staleTime: 60_000,
  });
}
