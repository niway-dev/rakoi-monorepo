import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export const recurringKeys = {
  all: ["recurring-configs"] as const,
  byGroup: (groupId: string) => [...recurringKeys.all, groupId] as const,
};

export const recurringQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: recurringKeys.byGroup(groupId),
    queryFn: () => api.recurring.getRecurringConfigs({ groupId }),
  });
