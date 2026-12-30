import Link from "next/link";
import { Icon } from "@/components/Icon";
import { getPlatformContext } from "@/lib/admin/data";
import { PlatformCompanies } from "@/features/platform/companies/components/PlatformCompanies";
import { CreateCompanyWizard } from "@/features/platform/companies/components/CreateCompanyWizard";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Companies - SANTRACK" };

export default async function PlatformPage() {
  const platformContext = await getPlatformContext();
  const { roles, permissions } = platformContext;
  if (!hasPlatformPermission(roles, "overview.read", permissions)) {
    return (
      <main className="p-md md:p-lg max-w-container-max mx-auto w-full">
        <div className="max-w-lg mx-auto mt-2xl text-center bg-surface border border-outline-variant rounded-xl p-xl shadow-xs">
          <div className="w-14 h-14 rounded-full bg-error-container/30 text-error flex items-center justify-center mx-auto mb-md">
            <Icon name="lock" size={28} />
          </div>
          <h2 className="font-headline-lg text-headline-lg text-on-surface mb-xs">Platform admins only</h2>
          <p className="font-body-md text-body-md text-on-surface-variant">
            This console is for platform administrators who create and manage companies. Ask a platform
            admin to grant you access.
          </p>
          <Link href="/admin" className="inline-flex items-center gap-2 mt-lg px-lg py-sm rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container-high transition-colors font-label-md text-label-md">
            <Icon name="arrow_back" size={18} /> Back to Administration
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="p-md md:p-lg max-w-container-max mx-auto w-full">
      <div className="mb-lg flex flex-col sm:flex-row sm:items-end sm:justify-between gap-md">
        <div>
          <h2 className="font-headline-xl text-headline-xl text-on-surface">Companies</h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-xs">
            Create companies and their owner accounts. Each company owner then manages users inside their own workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-sm">
          {hasPlatformPermission(roles, "companies.create", permissions) && <CreateCompanyWizard />}
        </div>
      </div>

      {hasPlatformPermission(roles, "companies.read", permissions) && (
        <PlatformCompanies
          userId={platformContext.userId ?? ""}
          canChangeStatus={hasPlatformPermission(roles, "companies.status.update", permissions)}
        />
      )}
    </main>
  );
}


