"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import type { UserRole } from "@/lib/supabase/database.types";
import type { PlatformRole } from "@/lib/admin/permissions";
import type { PlatformPermission } from "@/lib/admin/permissions";
import type { TopBarNotification } from "./TopBar";

/**
 * Fixed-fluid application chrome: a 248px fixed sidebar (drawer on mobile) plus a
 * sticky top bar. Pages supply their own <main> so each screen keeps its exact
 * padding/background from the source design.
 */
export function AppShell({
  children,
  isPlatformAdmin = false,
  platformRoles = [],
  platformPermissions = [],
  platformName = "SANTRACK",
  workspaceName = "Workspace",
  enabledModules = null,
  enabledFeatures = null,
  userName = "You",
  userEmail,
  avatarUrl = null,
  role,
  notifications = [],
  activityHref,
}: {
  children: React.ReactNode;
  isPlatformAdmin?: boolean;
  platformRoles?: PlatformRole[];
  platformPermissions?: PlatformPermission[];
  platformName?: string;
  workspaceName?: string;
  enabledModules?: string[] | null;
  enabledFeatures?: string[] | null;
  userName?: string;
  userEmail?: string | null;
  avatarUrl?: string | null;
  role?: UserRole;
  notifications?: TopBarNotification[];
  activityHref?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <div className="min-h-screen flex bg-white text-on-background">
      <Sidebar open={open} onClose={() => setOpen(false)} isPlatformAdmin={isPlatformAdmin} platformRoles={platformRoles} platformPermissions={platformPermissions} platformName={platformName} workspaceName={workspaceName} enabledFeatures={enabledFeatures} enabledModules={enabledModules} role={role} />

      {open && (
        <button
          type="button"
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close navigation menu"
        />
      )}

      <div className="flex-1 md:ml-[248px] min-w-0 flex flex-col bg-white">
        <TopBar onMenu={() => setOpen((current) => !current)} menuOpen={open} userName={userName} userEmail={userEmail} avatarUrl={avatarUrl} role={role} enabledModules={enabledModules} isPlatformAdmin={isPlatformAdmin} platformRoles={platformRoles} platformPermissions={platformPermissions} notifications={notifications} activityHref={activityHref} />
        {children}
      </div>
    </div>
  );
}
