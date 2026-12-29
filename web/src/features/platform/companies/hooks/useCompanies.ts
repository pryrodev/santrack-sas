import { useQuery } from "@tanstack/react-query";
import { getCompanies } from "../api/getCompanies";
import { platformCompanyKeys } from "../queryKeys";

export function useCompanies(userId: string) {
  return useQuery({
    queryKey: platformCompanyKeys.list(userId),
    queryFn: getCompanies,
  });
}
