"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { Icon } from "./Icon";
import { navGroups, settingsNav, roleCan, type NavItem } from "@/lib/nav";
import type { UserRole } from "@/lib/supabase/database.types";
import { hasPlatformPermission, type PlatformPermission, type PlatformRole } from "@/lib/admin/permissions";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const base =
    "flex h-8 min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors";
  const activeCls = "bg-white text-primary font-semibold shadow-xs ring-1 ring-gray-200/80";
  const idleCls = "font-medium text-gray-700 hover:bg-gray-200/70 hover:text-gray-900";

  const content = (
    <>
      <Icon
        name={item.icon}
        size={16}
        filled={active}
        className={clsx("shrink-0", active ? "text-primary" : "text-gray-500")}
      />
      <span className="min-w-0 truncate leading-5">{item.label}</span>
    </>
  );

  if (item.stub) {
    return (
      <span
        className={clsx(base, idleCls, "cursor-not-allowed opacity-70")}
        title="Coming soon"
      >
        {content}
      </span>
    );
  }

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={clsx(base, active ? activeCls : idleCls)}
      onClick={onNavigate}
    >
      {content}
    </Link>
  );
}

export function Sidebar({
  open,
  onClose,
  isPlatformAdmin = false,
  platformRoles = [],
  platformPermissions = [],
  platformName = "SANTRACK",
  workspaceName = "Workspace",
  enabledModules = null,
  enabledFeatures = null,
  role,
}: {
  open: boolean;
  onClose: () => void;
  isPlatformAdmin?: boolean;
  platformRoles?: PlatformRole[];
  platformPermissions?: PlatformPermission[];
  platformName?: string;
  workspaceName?: string;
  enabledModules?: string[] | null;
  enabledFeatures?: string[] | null;
  role?: UserRole;
}) {
  const pathname = usePathname();

  // Role-filter groups; drop groups that end up empty for this role.
  const groups = (isPlatformAdmin ? [] : navGroups)
    .map((g) => ({
      ...g,
      items: g.items.filter((item) =>
        roleCan(role, item.roles)
        && (!item.moduleKeys || item.moduleKeys.every((key) => enabledModules?.includes(key)))
        && (!item.featureKey || enabledFeatures?.includes(item.featureKey))
      ),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <nav
      id="sidebar"
      aria-label="Primary navigation"
      className={clsx(
        "fixed left-0 top-0 z-50 flex h-dvh w-[248px] flex-col border-r border-gray-200 bg-gray-50/80 shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-xl font-semibold leading-6 tracking-tight text-primary">
            {platformName}
          </p>
          <p className="truncate text-xs text-gray-500" title={isPlatformAdmin ? "Platform administration" : workspaceName}>
            {isPlatformAdmin ? "System administration" : workspaceName}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex size-7 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          onClick={onClose}
          aria-label="Close menu"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-[10px] overflow-y-auto px-4 py-3">
        {isPlatformAdmin && (
          <div>
            <ul className="flex flex-col gap-1">
              {hasPlatformPermission(platformRoles, "overview.read", platformPermissions) && (
                <li>
                  <NavLink
                    item={{ label: "Overview", icon: "dashboard", href: "/platform" }}
                    active={pathname === "/platform"}
                    onNavigate={onClose}
                  />
                </li>
              )}
              {hasPlatformPermission(platformRoles, "companies.read", platformPermissions) && (
                <li>
                  <NavLink item={{ label: "Companies", icon: "business", href: "/platform/companies" }} active={isActive(pathname, "/platform/companies")} onNavigate={onClose} />
                </li>
              )}
              {hasPlatformPermission(platformRoles, "modules.read", platformPermissions) && (
                <li>
                  <NavLink
                    item={{ label: "Modules", icon: "view_module", href: "/platform/modules" }}
                    active={isActive(pathname, "/platform/modules")}
                    onNavigate={onClose}
                  />
                </li>
              )}
              {hasPlatformPermission(platformRoles, "billing.read", platformPermissions) && (
                <li>
                  <NavLink
                    item={{ label: "Billing", icon: "payments", href: "/platform/billing" }}
                    active={isActive(pathname, "/platform/billing")}
                    onNavigate={onClose}
                  />
                </li>
              )}
              {hasPlatformPermission(platformRoles, "support.read", platformPermissions) && (
                <li>
                  <NavLink
                    item={{ label: "Support", icon: "support_agent", href: "/platform/support" }}
                    active={isActive(pathname, "/platform/support")}
                    onNavigate={onClose}
                  />
                </li>
              )}
              {hasPlatformPermission(platformRoles, "audit_logs.read", platformPermissions) && (
                <li>
                  <NavLink
                    item={{ label: "Audit", icon: "receipt_long", href: "/platform/audit" }}
                    active={isActive(pathname, "/platform/audit")}
                    onNavigate={onClose}
                  />
                </li>
              )}
              <li>
                <NavLink item={settingsNav} active={isActive(pathname, settingsNav.href)} onNavigate={onClose} />
              </li>
            </ul>
          </div>
        )}
        {groups.map((group) => (
          <div key={group.title ?? group.items[0]?.href}>
            {group.title && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                {group.title}
              </p>
            )}
            <ul className="flex flex-col gap-1">
              {group.items.map((item) => (
                <li key={item.label}>
                  <NavLink item={item} active={isActive(pathname, item.href)} onNavigate={onClose} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!isPlatformAdmin ? (
          <ul className="flex flex-col gap-1">
            <li>
              <NavLink item={settingsNav} active={isActive(pathname, settingsNav.href)} onNavigate={onClose} />
            </li>
          </ul>
        ) : null}
      </div>

    </nav>
  );
}
