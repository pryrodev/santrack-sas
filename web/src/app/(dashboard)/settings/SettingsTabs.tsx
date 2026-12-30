"use client";

import { useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Icon } from "@/components/Icon";
import { SettingsForm } from "./SettingsForm";
import { ProfileForm } from "./ProfileForm";
import { SettingsCard } from "@/components/SettingsCard";
import { PlatformAdmins } from "@/features/platform/admins/PlatformAdmins";
import { PlatformSettingsForm } from "@/features/platform/settings/PlatformSettingsForm";
import { PlatformEmailSettings } from "@/features/platform/email/PlatformEmailSettings";
import type { PlatformEmailOverview } from "@/features/platform/email/server";
import type { PlatformAdminRow, PlatformRoleDefinition, PlatformSettings } from "@/lib/admin/data";

type Tab = "profile" | "workspace" | "preferences" | "system" | "email" | "roles";

export function SettingsTabs({
  org,
  profile,
  canManage,
  platformSettings,
  platformEmail,
  platformAdmins,
  platformRoleDefinitions,
  canManagePlatformAdmins,
  canManageRoleDefinitions,
  initialTab,
}: {
  org: { name: string; currency: string; taxRate: number; role: string } | null;
  profile: { name: string; avatarUrl: string | null };
  canManage: boolean;
  platformSettings: PlatformSettings | null;
  platformEmail: PlatformEmailOverview | null;
  platformAdmins: PlatformAdminRow[] | null;
  platformRoleDefinitions: PlatformRoleDefinition[] | null;
  canManagePlatformAdmins: boolean;
  canManageRoleDefinitions: boolean;
  initialTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabs: { key: Tab; icon: string; label: string }[] = [
    { key: "profile", icon: "person", label: "Profile" },
    ...(org ? [{ key: "workspace" as const, icon: "tune", label: "Workspace" }] : []),
    ...(org ? [{ key: "preferences" as const, icon: "palette", label: "Preferences" }] : []),
    ...(platformSettings ? [{ key: "system" as const, icon: "settings", label: "System" }] : []),
    ...(platformEmail ? [{ key: "email" as const, icon: "mail", label: "Email" }] : []),
    ...(platformAdmins ? [{ key: "roles" as const, icon: "manage_accounts", label: "Admin roles" }] : []),
  ];

  return (
    <Tabs.Root
      value={tab}
      onValueChange={(value) => setTab(value as Tab)}
      className="grid grid-cols-1 items-start gap-md lg:grid-cols-12 lg:gap-lg"
    >
      <div className="lg:col-span-3 lg:sticky lg:top-6">
        <Tabs.List aria-label="Settings sections" className="flex gap-1.5 overflow-x-auto no-scrollbar lg:w-60 lg:flex-col lg:items-start">
          {tabs.map((item) => (
            <Tabs.Tab
              key={item.key}
              value={item.key}
              className="flex w-fit shrink-0 items-center gap-sm rounded-xl border border-transparent px-sm py-2 font-body-md text-body-md text-on-surface-variant whitespace-nowrap transition-colors hover:bg-surface-container hover:text-on-surface data-active:border-outline-variant/30 data-active:bg-surface data-active:font-medium data-active:text-primary data-active:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none lg:w-full"
            >
              <Icon name={item.icon} filled={tab === item.key} className="text-current" />
              {item.label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </div>

      <div className="flex min-w-0 flex-col gap-xl lg:col-span-9">
        <Tabs.Panel value="profile" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          <SettingsCard title="Your Profile" subtitle={org ? "How you appear across the workspace." : "Your SANTRACK account details."}>
            <ProfileForm name={profile.name} avatarUrl={profile.avatarUrl} />
          </SettingsCard>
        </Tabs.Panel>

        {org ? <Tabs.Panel value="workspace" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          <>
            <SettingsCard title="General Information" subtitle={`Configure your organization.${!canManage ? " Only owners and admins can edit these." : ""}`}>
              <SettingsForm name={org.name} currency={org.currency} taxRate={org.taxRate} canManage={canManage} />
            </SettingsCard>
            <SettingsCard title="Workspace" subtitle="Your current plan and identifiers.">
              <div className="p-lg grid grid-cols-1 md:grid-cols-3 gap-lg">
                <Fact icon="badge" label="Your Role" value={org.role} />
                <Fact icon="payments" label="Currency" value={org.currency} />
                <Fact icon="percent" label="Tax Rate" value={`${org.taxRate}%`} />
              </div>
            </SettingsCard>
          </>
        </Tabs.Panel> : null}

        <Tabs.Panel value="preferences" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          <SettingsCard title="Preferences" subtitle="Appearance and notification preferences (saved on this device).">
            <div className="p-lg flex flex-col gap-md">
              <PrefRow icon="dark_mode" title="Theme" desc="Follows your system light/dark setting automatically." control={<span className="font-label-md text-label-md text-on-surface-variant">System</span>} />
              <PrefToggle icon="notifications" title="Low-stock alerts" desc="Highlight products that need reordering." defaultOn />
              <PrefToggle icon="mail" title="Email summaries" desc="Requires connecting an email service." disabled />
              <PrefToggle icon="volume_up" title="Sound on new sale" desc="Play a chime at the POS on checkout." />
            </div>
          </SettingsCard>
        </Tabs.Panel>

        {platformSettings ? <Tabs.Panel value="system" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          <PlatformSettingsForm initialSettings={platformSettings} />
        </Tabs.Panel> : null}

        {platformEmail ? <Tabs.Panel value="email" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          <PlatformEmailSettings initialOverview={platformEmail} />
        </Tabs.Panel> : null}

        {platformAdmins ? <Tabs.Panel value="roles" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          <PlatformAdmins admins={platformAdmins} roleDefinitions={platformRoleDefinitions ?? []} canManage={canManagePlatformAdmins} canManageRoleDefinitions={canManageRoleDefinitions} />
        </Tabs.Panel> : null}
      </div>
    </Tabs.Root>
  );
}

function Fact({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="border border-outline-variant/40 rounded-2xl p-md bg-surface-bright flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-primary-container/20 text-primary flex items-center justify-center"><Icon name={icon} /></div>
      <div>
        <p className="font-label-md text-label-md text-on-surface-variant uppercase tracking-wide">{label}</p>
        <p className="font-body-md text-body-md text-on-surface capitalize">{value}</p>
      </div>
    </div>
  );
}

function PrefRow({ icon, title, desc, control }: { icon: string; title: string; desc: string; control: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border border-outline-variant/40 rounded-xl p-md bg-surface-bright">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-surface-container-high text-on-surface-variant flex items-center justify-center"><Icon name={icon} /></div>
        <div><p className="font-body-md text-body-md text-on-surface">{title}</p><p className="font-body-sm text-body-sm text-on-surface-variant">{desc}</p></div>
      </div>
      {control}
    </div>
  );
}

function PrefToggle({ icon, title, desc, defaultOn, disabled }: { icon: string; title: string; desc: string; defaultOn?: boolean; disabled?: boolean }) {
  const [on, setOn] = useState(!!defaultOn);
  return (
    <PrefRow icon={icon} title={title} desc={desc} control={
      <button type="button" disabled={disabled} onClick={() => setOn((value) => !value)} className={`relative w-11 h-6 rounded-full transition-colors ${on && !disabled ? "bg-primary" : "bg-surface-variant"} ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-xs transition-transform ${on && !disabled ? "translate-x-5" : ""}`} />
      </button>
    } />
  );
}
