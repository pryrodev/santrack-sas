"use client";

import { useMemo } from "react";
import Link from "next/link";
import { BellIcon, CreditCardIcon, LogOutIcon, SettingsIcon, UserIcon } from "lucide-react";
import { Icon } from "./Icon";
import { CommandSearch, type CommandSearchItem } from "./CommandSearch";
import { AppLauncher, type AppLauncherItem } from "./AppLauncher";
import { navGroups, roleCan } from "@/lib/nav";
import type { UserRole } from "@/lib/supabase/database.types";
import { hasPlatformPermission, type PlatformPermission, type PlatformRole } from "@/lib/admin/permissions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";

export type TopBarNotification = {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  severity: "info" | "warning" | "critical";
  href: string;
};

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?";
}

export function TopBar({
  onMenu,
  menuOpen = false,
  userName = "You",
  userEmail,
  avatarUrl = null,
  role,
  enabledModules = null,
  isPlatformAdmin = false,
  platformRoles = [],
  platformPermissions = [],
  notifications = [],
  activityHref,
}: {
  onMenu: () => void;
  menuOpen?: boolean;
  userName?: string;
  userEmail?: string | null;
  avatarUrl?: string | null;
  role?: UserRole;
  enabledModules?: string[] | null;
  isPlatformAdmin?: boolean;
  platformRoles?: PlatformRole[];
  platformPermissions?: PlatformPermission[];
  notifications?: TopBarNotification[];
  activityHref?: string;
}) {
  const searchItems = useMemo<CommandSearchItem[]>(() => {
    const items: CommandSearchItem[] = [];
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.stub) continue;
        if (!roleCan(role, item.roles)) continue;
        if (item.moduleKeys && !item.moduleKeys.every((key) => enabledModules?.includes(key))) continue;
        items.push({
          id: item.href,
          label: item.label,
          description: item.href,
          group: group.title ?? "Overview",
          badge: group.title ?? "Page",
          href: item.href,
          icon: <Icon name={item.icon} size={16} />,
        });
      }
    }
    return items;
  }, [role, enabledModules]);

  const isAdmin = roleCan(role, ["owner", "admin"]);

  const { favoriteApps, moreApps } = useMemo(() => {
    const platformApps: AppLauncherItem[] = [];
    if (isPlatformAdmin) {
      const platformCatalog: Array<{
        id: string;
        label: string;
        href: string;
        icon: string;
        permission: Parameters<typeof hasPlatformPermission>[1];
      }> = [
        { id: "companies", label: "Company Management", href: "/platform/companies", icon: "business", permission: "companies.read" },
        { id: "billing", label: "Billing", href: "/platform/billing", icon: "payments", permission: "billing.read" },
        { id: "support", label: "Support", href: "/platform/support", icon: "support_agent", permission: "support.read" },
        { id: "modules", label: "Business Modules", href: "/platform/modules", icon: "apps", permission: "modules.read" },
      ];
      platformApps.push(...platformCatalog
        .filter((item) => hasPlatformPermission(platformRoles, item.permission, platformPermissions))
        .map(({ permission: _permission, ...item }) => item));
      if (hasPlatformPermission(platformRoles, "settings.manage", platformPermissions)) {
        platformApps.push({ id: "settings", label: "System Settings", href: "/settings?tab=system", icon: "settings" });
      }
      if (hasPlatformPermission(platformRoles, "platform_admins.read", platformPermissions)) {
        platformApps.push({ id: "admin-roles", label: "System Access", href: "/settings?tab=roles", icon: "manage_accounts" });
      }
    }

    const catalog: Array<{
      id: string;
      label: string;
      href: string;
      icon: string;
      moduleKey?: string;
      roles?: UserRole[];
    }> = [
      { id: "inventory", label: "Inventory", href: "/products", icon: "inventory_2", moduleKey: "inventory_management" },
      { id: "sales", label: "Sales & POS", href: roleCan(role, ["owner", "admin", "manager", "accountant"]) ? "/sales" : "/pos", icon: "point_of_sale", moduleKey: "sales_management", roles: ["owner", "admin", "manager", "accountant", "cashier", "staff"] },
      { id: "customers", label: "Customers", href: "/customers", icon: "groups", moduleKey: "customer_management" },
      { id: "purchasing", label: "Purchasing", href: "/purchases", icon: "shopping_cart", moduleKey: "purchasing", roles: ["owner", "admin", "manager"] },
      { id: "finance", label: "Finance", href: "/finance", icon: "payments", moduleKey: "finance", roles: ["owner", "admin", "accountant"] },
      { id: "reports", label: "Reports", href: "/reports", icon: "analytics", moduleKey: "business_reporting", roles: ["owner", "admin", "manager", "accountant"] },
      { id: "loyalty", label: "Loyalty", href: "/loyalty", icon: "loyalty", moduleKey: "loyalty", roles: ["owner", "admin", "manager"] },
      { id: "workforce", label: "Workforce", href: "/timesheets", icon: "schedule", moduleKey: "workforce" },
      { id: "ai", label: "AI", href: "/ai", icon: "psychology", moduleKey: "ai_intelligence", roles: ["owner", "admin", "manager", "accountant"] },
      { id: "admin", label: "Admin", href: "/admin", icon: "admin_panel_settings", roles: ["owner", "admin"] },
    ];

    const enabled: AppLauncherItem[] = [];
    const available: AppLauncherItem[] = [];

    if (role && enabledModules !== null) {
      for (const mod of catalog) {
        if (!roleCan(role, mod.roles)) continue;
        const isEnabled = !mod.moduleKey || enabledModules.includes(mod.moduleKey);
        if (isEnabled) {
          enabled.push({ id: mod.id, label: mod.label, href: mod.href, icon: mod.icon });
        } else {
          available.push({
            id: mod.id,
            label: mod.label,
            href: isAdmin ? "/workspace" : mod.href,
            icon: mod.icon,
            disabled: !isAdmin,
          });
        }
      }
    }

    return { favoriteApps: [...platformApps, ...enabled], moreApps: available };
  }, [role, enabledModules, isAdmin, isPlatformAdmin, platformRoles, platformPermissions]);

  return (
    <header className="sticky top-0 z-40 flex h-[52px] w-full items-center justify-between border-b border-gray-200 bg-white px-6 shadow-xs">
      <div className="flex min-w-0 items-center gap-4">
        <button
          type="button"
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
          onClick={onMenu}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="sidebar"
        >
          <Icon name="menu" size={16} />
        </button>
        <CommandSearch
          items={searchItems}
          placeholder="Search workspace..."
          inputPlaceholder="Search pages and modules..."
          emptyMessage="No matching pages found."
          triggerClassName="hidden md:inline-flex w-64"
        />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger
            className="inline-flex size-8 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            aria-label="Notifications"
          >
            <BellIcon className="size-4" aria-hidden="true" />
            <span className="sr-only">Notifications</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={8}
            className="w-[min(22rem,calc(100vw-1.5rem))] border border-gray-200 bg-white p-0 text-on-surface shadow-md ring-0"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center justify-between px-4 py-3 text-sm font-semibold">
                <span>Notifications</span>
                {notifications.length > 0 ? (
                  <span className="text-xs font-normal text-on-surface-variant">
                    {notifications.length} recent
                  </span>
                ) : null}
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-gray-200" />
              {notifications.length ? (
                <div className="max-h-80 overflow-y-auto py-1">
                  {notifications.map((notification) => (
                    <DropdownMenuItem
                      key={notification.id}
                      render={<Link href={notification.href} />}
                      className="flex items-start gap-3 whitespace-normal px-4 py-3"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          notification.severity === "critical"
                            ? "bg-error"
                            : notification.severity === "warning"
                              ? "bg-warning"
                              : "bg-primary"
                        }`}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="line-clamp-2 text-sm font-medium leading-snug">
                          {notification.title}
                        </span>
                        <span className="text-xs text-on-surface-variant">
                          {notification.detail} · {notification.timeLabel}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
                  <BellIcon className="size-6 text-gray-400" aria-hidden="true" />
                  <p className="text-sm font-medium text-on-surface">You’re all caught up</p>
                  <p className="text-xs text-on-surface-variant">New activity will appear here.</p>
                </div>
              )}
              {activityHref ? (
                <>
                  <DropdownMenuSeparator className="bg-gray-200" />
                  <DropdownMenuItem render={<Link href={activityHref} />} className="justify-center py-2.5 text-sm font-medium text-primary">
                    View activity
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <AppLauncher
          favorites={favoriteApps}
          more={moreApps}
          title={isPlatformAdmin ? (role ? "Platform areas and modules" : "Platform areas") : "Your modules"}
          moreTitle={isPlatformAdmin ? undefined : "Available modules"}
          manageHref={isAdmin ? "/workspace" : null}
        />
        <Link href="/ai" className="hidden h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-on-primary-fixed-variant focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:flex">
          <Icon name="psychology" size={16} />
          AI Assistant
        </Link>

        <DropdownMenu>
          <DropdownMenuTrigger
            className="inline-flex shrink-0 rounded-full outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            aria-label={userName}
          >
            <Avatar className="size-8 border border-gray-200">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={userName} /> : null}
              <AvatarFallback className="bg-primary-container text-on-primary-container text-xs font-bold">
                {initials(userName)}
              </AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={12}
            className="w-56 border border-gray-200 bg-white text-on-surface shadow-md ring-0"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-on-surface truncate">
                    {userName}
                  </span>
                  {userEmail ? (
                    <span className="text-xs text-on-surface-variant truncate">
                      {userEmail}
                    </span>
                  ) : null}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-gray-200" />
              <DropdownMenuGroup>
                <DropdownMenuItem render={<Link href="/settings" />}>
                  <UserIcon className="size-4 opacity-60" aria-hidden="true" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/finance" />}>
                  <CreditCardIcon className="size-4 opacity-60" aria-hidden="true" />
                  Billing
                </DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/settings" />}>
                  <SettingsIcon className="size-4 opacity-60" aria-hidden="true" />
                  Settings
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator className="bg-gray-200" />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => void signOut()}
              >
                <LogOutIcon className="size-4" aria-hidden="true" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
