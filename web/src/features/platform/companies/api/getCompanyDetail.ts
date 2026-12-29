import type { CompanyDetail } from "@/lib/admin/data";

export async function getCompanyDetail(companyId: string): Promise<CompanyDetail> {
  const response = await fetch(`/api/platform/companies/${encodeURIComponent(companyId)}`, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const message = await response.json().catch(() => null) as { error?: string } | null;
    throw Object.assign(new Error(message?.error ?? "Could not load company details."), {
      status: response.status,
    });
  }
  return response.json() as Promise<CompanyDetail>;
}
