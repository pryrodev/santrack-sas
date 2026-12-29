import { redirect } from "next/navigation";
import { BusinessOnboarding } from "@/features/onboarding/BusinessOnboarding";
import { getOnboardingModules } from "@/features/onboarding/data";
import { requireRole } from "@/lib/rbac";

export const metadata = { title: "Workspace Setup — SANTRACK" };

export default async function WorkspaceOnboardingPage() {
  const org = await requireRole(["owner"]);
  if (org.businessProfileComplete === true) redirect("/dashboard");
  const modules = await getOnboardingModules();

  return <BusinessOnboarding workspaceName={org.orgName} modules={modules} />;
}
