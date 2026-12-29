import Link from "next/link";
import { Icon } from "@/components/Icon";
import { signUp } from "@/lib/auth/actions";
import { getPlatformRuntimeSettings } from "@/lib/admin/data";

export const metadata = { title: "Create workspace — SANTRACK" };

const HERO =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuA6YhwloNfeFVCZHYfWz4v72M-6XIsgT4YucQEKMNPOb7DUkxULH5yj0pZvBJu-jkkKi-4G3xhXOuHB13DAr6iKI1EnZl2vatfn2AXL0UsK2CoHmxgYl0ynOw7BQmAemj9rvKOtjerITMRsbd-32wf_wsNyEztwwGsdfIiayc_qL9flo4P9tOKPr3D-g55d1yES-_UI_cISymud3JeWETzlrtpHYaLJDCi-_9Y2BhZKw1Rh-KS-8hfDAfQINQeSTw7_ZLJoKaWRKFY";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const platformSettings = await getPlatformRuntimeSettings();
  return (
    <div className="flex min-h-screen bg-background text-on-surface antialiased">
      <div className="grid min-h-screen w-full lg:grid-cols-2">
        {/* Hero */}
        <div className="relative hidden min-w-0 overflow-hidden bg-surface-container lg:flex">
          <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url('${HERO}')` }} />
          <div className="absolute inset-0 z-10 bg-linear-to-t from-inverse-surface/80 to-transparent" />
          <div className="absolute inset-x-10 bottom-10 z-20 max-w-xl">
            <h1 className="mb-md font-display-lg text-display-lg text-on-primary">{platformSettings.platformName}</h1>
            <p className="font-body-md text-body-md text-surface-container-low">
              Spin up an isolated, multi-tenant workspace for your business in seconds.
              Your data stays yours.
            </p>
          </div>
        </div>

        {/* Form */}
        <div className="relative z-20 flex min-w-0 items-center justify-center p-md glass-panel sm:p-xl">
          <div className="w-full max-w-[420px] bg-surface rounded-xl shadow-xs border border-outline-variant p-xl">
            <div className="lg:hidden mb-lg text-center">
              <h1 className="font-headline-xl-mobile text-headline-xl-mobile text-primary">{platformSettings.platformName}</h1>
            </div>

            <div className="mb-lg">
              <h2 className="font-headline-xl text-headline-xl text-on-surface mb-xs">Create your workspace</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Start managing inventory, sales and reports in minutes.
              </p>
            </div>

            {error && (
              <div className="mb-md rounded-lg border border-error/30 bg-error-container/40 px-md py-sm font-body-sm text-body-sm text-on-error-container">
                {error}
              </div>
            )}

            {platformSettings.maintenanceMode || !platformSettings.allowWorkspaceSignup ? (
              <div className="rounded-lg border border-outline-variant bg-muted p-4 text-sm">
                <p className="font-medium">
                  {platformSettings.maintenanceMode
                    ? `${platformSettings.platformName} is under maintenance.`
                    : "Workspace registration is currently closed."}
                </p>
                {platformSettings.supportEmail ? (
                  <a className="mt-2 inline-block text-primary underline" href={`mailto:${platformSettings.supportEmail}`}>Contact support</a>
                ) : null}
              </div>
            ) : (
              <form action={signUp} className="space-y-md">
                <Field id="full_name" label="Full Name" icon="person" type="text" placeholder="Jane Doe" />
                <Field id="company_name" label="Company / Workspace Name" icon="business" type="text" placeholder="Acme Corp Inventory" />
                <Field id="email" label="Work Email" icon="mail" type="email" placeholder="admin@company.com" />
                <Field id="password" label="Password" icon="lock" type="password" placeholder="••••••••" />

                <div className="mt-lg">
                  <button
                    className="w-full flex justify-center py-sm px-4 border border-transparent rounded-lg shadow-xs font-label-md text-label-md text-on-primary bg-primary-container hover:bg-primary focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-primary-container transition-colors active:scale-[0.98]"
                    type="submit"
                  >
                    Create Workspace
                  </button>
                </div>
              </form>
            )}

            <div className="mt-xl text-center">
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Already have an account?{" "}
                <Link className="font-label-md text-label-md text-primary hover:text-on-primary-container transition-colors" href="/login">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  icon,
  type,
  placeholder,
}: {
  id: string;
  label: string;
  icon: string;
  type: string;
  placeholder: string;
}) {
  return (
    <div>
      <label className="block font-label-md text-label-md text-on-surface-variant mb-xs" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <span className="absolute inset-y-0 left-0 pl-sm flex items-center text-outline pointer-events-none">
          <Icon name={icon} size={20} />
        </span>
        <input
          className="block w-full pl-[36px] pr-sm py-sm rounded-lg border-outline-variant bg-surface text-on-surface focus:border-primary-container focus:ring-primary-container font-body-sm text-body-sm shadow-xs transition-shadow hover:bg-surface-container-low"
          id={id}
          name={id}
          placeholder={placeholder}
          required
          type={type}
        />
      </div>
    </div>
  );
}
