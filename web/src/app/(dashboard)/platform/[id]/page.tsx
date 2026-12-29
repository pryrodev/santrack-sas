import { redirect } from "next/navigation";

export default async function LegacyCompanyDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/platform/companies?companyId=${encodeURIComponent(id)}`);
}
