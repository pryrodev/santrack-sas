import Link from "next/link";
import { RegisterForm } from "./RegisterForm";
import { getPlatformRuntimeSettings } from "@/lib/admin/data";

export const metadata = { title: "Create workspace — SANTRACK" };

export default async function RegisterPage() {
  const platformSettings = await getPlatformRuntimeSettings();
  return (
    <div className="flex min-h-screen bg-background text-on-surface antialiased">
      <div className="grid min-h-screen w-full lg:grid-cols-2">
        {/* Hero */}
        <div className="relative hidden min-w-0 overflow-hidden bg-surface-container lg:flex">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: "url('/images/santrack-login-hero.png')" }}
          />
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
        <div className="relative z-20 flex min-w-0 items-center justify-center bg-surface p-md sm:p-xl">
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
              <RegisterForm />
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
