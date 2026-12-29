import type { CompanyPage } from "@/lib/admin/data";

export async function getCompanies(input: {
  pageIndex: number;
  pageSize: number;
  search: string;
  status: "all" | "active" | "suspended";
  sort: string;
  descending: boolean;
}): Promise<CompanyPage> {
  const params = new URLSearchParams({
    page: String(input.pageIndex),
    size: String(input.pageSize),
    search: input.search,
    status: input.status,
    sort: input.sort,
    desc: String(input.descending),
  });
  const response = await fetch(`/api/platform/companies?${params}`, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const message = await response.json().catch(() => null) as { error?: string } | null;
    throw Object.assign(new Error(message?.error ?? "Could not load companies."), {
      status: response.status,
    });
  }
  return response.json() as Promise<CompanyPage>;
}
