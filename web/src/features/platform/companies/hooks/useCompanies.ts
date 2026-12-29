import { useQuery } from "@tanstack/react-query";
import { getCompanies } from "../api/getCompanies";
import { platformCompanyKeys } from "../queryKeys";

export function useCompanies(
  userId: string,
  input: Parameters<typeof getCompanies>[0],
) {
  return useQuery({
    queryKey: platformCompanyKeys.list(userId, input),
    queryFn: () => getCompanies(input),
  });
}
