export const platformCompanyKeys = {
  all: ["platform", "companies"] as const,
  lists: () => [...platformCompanyKeys.all, "list"] as const,
  list: (userId: string) => [...platformCompanyKeys.lists(), userId] as const,
  details: () => [...platformCompanyKeys.all, "detail"] as const,
  detail: (companyId: string) => [...platformCompanyKeys.details(), companyId] as const,
};
