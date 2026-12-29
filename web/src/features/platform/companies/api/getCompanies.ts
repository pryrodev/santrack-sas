import type { CompanyRow } from "@/lib/admin/data";

export async function getCompanies(): Promise<CompanyRow[]> {
  const response = await fetch("/api/platform/companies", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const message = await response.json().catch(() => null) as { error?: string } | null;
    throw Object.assign(new Error(message?.error ?? "Could not load companies."), {
      status: response.status,
    });
  }
  return response.json() as Promise<CompanyRow[]>;
}
