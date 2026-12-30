"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Tabs } from "@base-ui/react/tabs";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HoldToDelete } from "@/components/HoldToDelete";
import { EmptyState } from "@/components/EmptyState";
import { SharedDataTable } from "@/components/SharedDataTable";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPlatformRole, deletePlatformRole, updatePlatformRole } from "@/lib/admin/actions";
import { PLATFORM_PERMISSIONS, type PlatformPermission } from "@/lib/admin/permissions";
import type { PlatformRoleDefinition } from "@/lib/admin/data";
import { useTable } from "@tanstack/react-table";

const permissionLabels: Record<PlatformPermission, string> = {
  "overview.read": "View overview",
  "companies.read": "View companies",
  "companies.create": "Create companies",
  "companies.status.update": "Suspend or reactivate companies",
  "users.read": "View users",
  "users.manage": "Manage users",
  "platform_admins.read": "View administrators",
  "platform_admins.manage": "Manage administrators",
  "billing.read": "View billing",
  "billing.manage": "Manage billing",
  "support.read": "View support",
  "support.manage": "Manage support",
  "audit_logs.read": "View audit logs",
  "audit_logs.manage": "Manage audit logs",
  "settings.manage": "Manage system settings",
  "modules.read": "View modules",
  "modules.manage": "Manage modules",
};

const permissionGroups: { key: string; label: string; permissions: PlatformPermission[] }[] = [
  { key: "overview", label: "Overview", permissions: ["overview.read"] },
  { key: "companies", label: "Companies & users", permissions: ["companies.read", "companies.create", "companies.status.update", "users.read", "users.manage"] },
  { key: "admins", label: "Admin access", permissions: ["platform_admins.read", "platform_admins.manage"] },
  { key: "billing", label: "Billing", permissions: ["billing.read", "billing.manage"] },
  { key: "support", label: "Support", permissions: ["support.read", "support.manage"] },
  { key: "audit", label: "Audit", permissions: ["audit_logs.read", "audit_logs.manage"] },
  { key: "modules", label: "Modules", permissions: ["modules.read", "modules.manage"] },
  { key: "settings", label: "Settings", permissions: ["settings.manage"] },
];

export function PlatformRoleManager({ roleDefinitions }: { roleDefinitions: PlatformRoleDefinition[] }) {
  const [editing, setEditing] = useState<PlatformRoleDefinition | null>(null);
  const [creating, setCreating] = useState(false);
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: async ({ action, formData }: { action: typeof createPlatformRole | typeof updatePlatformRole; formData: FormData }) => {
      const result = await action(formData);
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: (result) => {
      setCreating(false);
      setEditing(null);
      toast.success(result.message ?? "Role saved.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformRoleDefinition>[]>(() => [
    {
      accessorKey: "name",
      size: 180,
      minSize: 150,
      header: ({ column }) => <DataGridColumnHeader column={column} title="Role" />,
      cell: ({ row }) => <span className="font-medium text-foreground">{row.original.name}</span>,
    },
    {
      accessorKey: "description",
      size: 360,
      minSize: 220,
      header: "Description",
      cell: ({ row }) => <span className="block max-w-full overflow-hidden text-ellipsis whitespace-nowrap" title={row.original.description}>{row.original.description || "—"}</span>,
    },
    {
      id: "permissionCount",
      size: 150,
      minSize: 120,
      accessorFn: (role) => role.permissions.length,
      header: "Permissions",
      cell: ({ row }) => <span>{row.original.permissions.length} assigned</span>,
    },
    {
      id: "manage",
      size: 140,
      minSize: 130,
      header: "Manage",
      enableSorting: false,
      cell: ({ row }) => <div className="flex items-center justify-end gap-1.5">
        <TooltipProvider delay={250}>
          <Tooltip>
            <TooltipTrigger render={<Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={`Edit ${row.original.name}`}
              onClick={() => setEditing(row.original)}
              className="border-gray-200 bg-white text-secondary hover:border-secondary/40 hover:bg-secondary/5 hover:text-secondary focus-visible:border-secondary/40 focus-visible:ring-secondary/30"
            />}>
              <Pencil aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent side="right">Edit role</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        {row.original.key !== "super_admin" ? <RoleDeleteAction role={row.original} /> : null}
      </div>,
      meta: { headerClassName: "text-end", cellClassName: "text-end" },
    },
  ], []);

  const table = useTable({
    features: dataGridFeatures,
    data: roleDefinitions.filter((role) => role.key !== "super_admin"),
    columns,
    getRowId: (role) => role.key,
  });

  function submit(formData: FormData, role?: PlatformRoleDefinition) {
    if (role) formData.set("role_key", role.key);
    mutation.mutate({ action: role ? updatePlatformRole : createPlatformRole, formData });
  }

  return <>
    <SharedDataTable
      table={table}
      title="Role permissions"
      description="Create roles and choose which system areas they can access."
      recordCount={roleDefinitions.filter((role) => role.key !== "super_admin").length}
      minTableWidth="min-w-[760px]"
      toolbar={<Button type="button" onClick={() => setCreating(true)}><Plus aria-hidden="true" /> Create role</Button>}
      emptyMessage={<EmptyState icon={<ShieldCheck />} message="No platform roles are configured." />}
    />
    <RoleEditorDialog
      key={editing?.key ?? (creating ? "new" : "closed")}
      open={creating || !!editing}
      role={editing ?? undefined}
      pending={mutation.isPending}
      onOpenChange={(open) => {
        if (!open) {
          setCreating(false);
          setEditing(null);
        }
      }}
      onSubmit={(formData) => submit(formData, editing ?? undefined)}
    />
  </>;
}

function RoleDeleteAction({ role }: { role: PlatformRoleDefinition }) {
  const [open, setOpen] = useState(false);
  return <>
    <TooltipProvider delay={250}>
      <Tooltip>
        <TooltipTrigger render={<Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Delete ${role.name}`}
          onClick={() => setOpen(true)}
          className="border-gray-200 bg-white text-error hover:border-error/40 hover:bg-error/5 hover:text-error focus-visible:border-error/40 focus-visible:ring-error/30"
        />}>
          <Trash2 aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent side="right">Delete role</TooltipContent>
      </Tooltip>
    </TooltipProvider>
    <HoldToDelete
      open={open}
      onOpenChange={setOpen}
      actionLabel="delete"
      title={`Delete ${role.name}?`}
      description="This role can only be deleted when no administrator is assigned to it."
      action={() => deletePlatformRole(role.key)}
      successMessage="Role deleted."
    />
  </>;
}

function RoleEditorDialog({
  open,
  role,
  pending,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  role?: PlatformRoleDefinition;
  pending: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (formData: FormData) => void;
}) {
  const [selected, setSelected] = useState<Set<PlatformPermission>>(() => new Set(role?.permissions ?? []));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.delete("permissions");
    for (const permission of selected) formData.append("permissions", permission);
    onSubmit(formData);
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    {open ? <DialogContent className="max-h-[90dvh] w-[min(42rem,calc(100vw-2rem))] max-w-none overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{role ? `Edit ${role.name}` : "Create platform role"}</DialogTitle>
        <DialogDescription>{role ? "Update access granted by this role." : "Name the role, then select its permissions by area."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-md">
        <label className="grid gap-1 text-sm font-medium">Role name<Input name="name" defaultValue={role?.name} required minLength={2} maxLength={80} /></label>
        <label className="grid gap-1 text-sm font-medium">Description<Input name="description" defaultValue={role?.description} maxLength={240} /></label>
        <PermissionTabs selected={selected} onChange={setSelected} />
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Cancel</DialogClose>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : role ? "Save changes" : "Create role"}</Button>
        </DialogFooter>
      </form>
    </DialogContent> : null}
  </Dialog>;
}

function PermissionTabs({ selected, onChange }: {
  selected: Set<PlatformPermission>;
  onChange: (permissions: Set<PlatformPermission>) => void;
}) {
  return <Tabs.Root defaultValue={permissionGroups[0].key} className="grid gap-sm">
    <Tabs.List aria-label="Permission areas" className="flex gap-1 overflow-x-auto border-b border-gray-200 pb-1">
      {permissionGroups.map((group) => <Tabs.Tab
        key={group.key}
        value={group.key}
        className="shrink-0 rounded-md px-2.5 py-2 text-sm text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface data-active:bg-primary-container/30 data-active:font-medium data-active:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >{group.label}</Tabs.Tab>)}
    </Tabs.List>
    {permissionGroups.map((group) => <Tabs.Panel key={group.key} value={group.key} className="min-h-48 rounded-lg border border-gray-200 p-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      <div className="grid gap-1 sm:grid-cols-2">
        {group.permissions.map((permission) => <label key={permission} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-surface-container">
          <Checkbox
            checked={selected.has(permission)}
            onCheckedChange={(checked) => {
              const next = new Set(selected);
              if (checked) next.add(permission); else next.delete(permission);
              onChange(next);
            }}
          />
          <span>{permissionLabels[permission]}</span>
        </label>)}
      </div>
    </Tabs.Panel>)}
  </Tabs.Root>;
}
