"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { updatePlatformSettings } from "@/lib/admin/actions";
import type { PlatformSettings } from "@/lib/admin/data";
import { SettingsCard } from "@/components/SettingsCard";

type EditableSettings = PlatformSettings;

export function PlatformSettingsForm({ initialSettings }: { initialSettings: PlatformSettings }) {
  const [settings, setSettings] = useState<EditableSettings>(initialSettings);
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async (next: EditableSettings) => {
      const formData = new FormData();
      formData.set("platform_name", next.platformName);
      formData.set("support_email", next.supportEmail);
      formData.set("allow_workspace_signup", String(next.allowWorkspaceSignup));
      formData.set("maintenance_mode", String(next.maintenanceMode));
      formData.set("default_trial_days", String(next.defaultTrialDays));
      const result = await updatePlatformSettings(formData);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      toast.success("Platform settings saved.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function update<K extends keyof EditableSettings>(key: K, value: EditableSettings[K]) {
    mutation.reset();
    setSettings((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="flex flex-col gap-5">
      <SettingsCard title="Platform identity" subtitle="Names and contact details used across the service.">
        <div className="grid gap-lg p-lg md:grid-cols-2">
          <label className="grid gap-2 font-body-md text-body-md font-medium">
            Platform name
            <Input value={settings.platformName} onChange={(event) => update("platformName", event.target.value)} maxLength={80} />
          </label>
          <label className="grid gap-2 font-body-md text-body-md font-medium">
            Support email
            <Input type="email" value={settings.supportEmail} onChange={(event) => update("supportEmail", event.target.value)} placeholder="support@example.com" />
          </label>
        </div>
      </SettingsCard>

      <div className="grid gap-lg xl:grid-cols-2">
        <SettingsCard title="Workspace registration" subtitle="Control whether new customers can create a workspace.">
          <div className="flex items-center justify-between gap-4 p-lg">
            <div>
              <p className="font-body-md text-body-md font-medium text-on-surface">Allow workspace signups</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">Existing users can still sign in when this is off.</p>
            </div>
            <Checkbox
              checked={settings.allowWorkspaceSignup}
              onCheckedChange={(checked) => update("allowWorkspaceSignup", checked === true)}
              aria-label="Allow workspace signups"
            />
          </div>

        </SettingsCard>

        <SettingsCard title="Maintenance mode" subtitle="Temporarily block workspace use while platform work is in progress.">
          <div className="flex items-center justify-between gap-4 p-lg">
            <div>
              <p className="font-body-md text-body-md font-medium text-on-surface">Enable maintenance mode</p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">Platform administrators retain access.</p>
            </div>
            <Checkbox
              checked={settings.maintenanceMode}
              onCheckedChange={(checked) => update("maintenanceMode", checked === true)}
              aria-label="Enable maintenance mode"
            />
          </div>
        </SettingsCard>
      </div>

      <SettingsCard title="Default trial length" subtitle="Applied when a platform admin creates a new company subscription.">
        <div className="flex flex-wrap items-end gap-3 p-lg">
          <label className="grid max-w-xs flex-1 gap-2 font-body-md text-body-md font-medium">
            Trial days
            <Input
              type="number"
              min={0}
              max={365}
              step={1}
              value={settings.defaultTrialDays}
              onChange={(event) => update("defaultTrialDays", Number(event.target.value))}
            />
          </label>
          <span className="pb-2 font-body-sm text-body-sm text-on-surface-variant">0 disables the default trial.</span>
        </div>
      </SettingsCard>

      <div className="flex justify-end">
        <Button onClick={() => mutation.mutate(settings)} disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
