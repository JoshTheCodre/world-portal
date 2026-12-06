import { useMutation, useQueryClient } from "@tanstack/react-query";

import { dashboardKeys } from "@/features/dashboard/api/use-dashboard";
import { passportKeys } from "@/features/passports/api/use-passports";
import { internalApi } from "@/lib/api-client";
import type { ApiResponse, PassportApplication } from "@/types";
import type { InviteApplicantInput } from "@/validations/admin";

export function useInvitePassportApplicant(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...passportKeys.detail(id), "invite"],
    mutationFn: (input: InviteApplicantInput) =>
      internalApi
        .post<ApiResponse<PassportApplication>>(`/admin/passports/${id}/invite`, input)
        .then((r) => r.data),
    onSuccess: (passport) => {
      queryClient.setQueryData(passportKeys.detail(id), passport);
      queryClient.invalidateQueries({ queryKey: passportKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.overview });
    },
  });
}
