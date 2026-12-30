"use client";

import { useMemo } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/reui/badge";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { setPlatformRole } from "@/lib/admin/actions";
import type { PlatformAdminRow, PlatformRoleDefinition } from "@/lib/admin/data";
import { PlatformAdminActions } from "./PlatformAdminActions";
import { PlatformRoleManager } from "./PlatformRoleManager";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function PlatformAdmins({ admins, roleDefinitions, canManage, canManageRoleDefinitions }: { admins: PlatformAdminRow[]; roleDefinitions: PlatformRoleDefinition[]; canManage: boolean; canManageRoleDefinitions: boolean }) {
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformAdminRow>[]>(() => [
    {
      accessorKey: "name",
      size: 150,
      minSize: 130,
      header: ({ column }) => <DataGridColumnHeader column={column} title="Name" />,
      cell: ({ row }) => <span className="font-medium text-foreground">{row.original.name}</span>,
    },
    {
      accessorKey: "email",
      size: 250,
      minSize: 230,
      header: ({ column }) => <DataGridColumnHeader column={column} title="Email" />,
      cell: ({ row }) => <span className="block max-w-full overflow-hidden text-ellipsis whitespace-nowrap" title={row.original.email}>{row.original.email}</span>,
    },
    {
      accessorKey: "invitationStatus",
      size: 150,
      minSize: 140,
      header: "Invitation",
      cell: ({ row }) => (
        <StatusBadge className="whitespace-nowrap" tone={row.original.invitationStatus === "accepted" ? "success" : "warning"}>
          {row.original.invitationStatus === "accepted" ? "Accepted" : "Pending"}
        </StatusBadge>
      ),
    },
    {
      id: "roles",
      size: 170,
      minSize: 150,
      accessorFn: (admin) => admin.roles.join(", "),
      header: "Roles",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1.5">
          {row.original.roles.map((role) => (
            <Badge key={role} variant={role === "super_admin" ? "primary-light" : "outline"} className="capitalize">
              {role.replaceAll("_", " ")}
            </Badge>
          ))}
        </div>
      ),
    },
    ...(canManage ? [{
      id: "manage",
      size: 72,
      minSize: 72,
      header: "Manage",
      enableSorting: false,
      cell: ({ row }: { row: { original: PlatformAdminRow } }) => (
        <div className="flex justify-end">
          <PlatformAdminActions admin={row.original} roleDefinitions={roleDefinitions} />
        </div>
      ),
      meta: { headerClassName: "text-end", cellClassName: "text-end" },
    }] : []),
  ], [canManage]);

  const table = useTable({
    features: dataGridFeatures,
    data: admins,
    columns,
    getRowId: (admin) => admin.userId,
  });

  return (
    <Tabs.Root defaultValue="administrators" className="min-w-0">
      <Tabs.List aria-label="Platform access settings" className="mb-md flex w-full gap-1 border-b border-gray-200">
        <Tabs.Tab value="administrators" className="rounded-t-lg border-b-2 border-transparent px-md py-sm text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface data-active:border-primary data-active:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          Administrators
        </Tabs.Tab>
        {canManageRoleDefinitions ? <Tabs.Tab value="roles" className="rounded-t-lg border-b-2 border-transparent px-md py-sm text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface data-active:border-primary data-active:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
          Role permissions
        </Tabs.Tab> : null}
      </Tabs.List>
      <Tabs.Panel value="administrators" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        <SharedDataTable
          table={table}
          title="Administrators"
          description="Users who can manage SANTRACK."
          recordCount={admins.length}
          minTableWidth="min-w-[900px]"
          toolbar={canManage ? <GrantPlatformRoleDialog roleDefinitions={roleDefinitions} /> : undefined}
          emptyMessage={<EmptyState icon={<ShieldCheck />} message="No administrators. Assign a role to give a user access to SANTRACK administration." />}
        />
      </Tabs.Panel>
      {canManageRoleDefinitions ? <Tabs.Panel value="roles" className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        <PlatformRoleManager roleDefinitions={roleDefinitions} />
      </Tabs.Panel> : null}
    </Tabs.Root>
  );
}

function GrantPlatformRoleDialog({ roleDefinitions }: { roleDefinitions: PlatformRoleDefinition[] }) {
  return (
    <CrudDialog
      triggerLabel="Add administrator"
      triggerIcon="shield_person"
      title="Add administrator"
      description="Assign a role or invite a new administrator."
      submitLabel="Add administrator"
      action={setPlatformRole}
    >
      <p className="-mt-xs font-body-sm text-body-sm text-on-surface-variant">
        Invited users receive an email to set their password.
      </p>
      <div>
        <label className={labelCls}>Full name <span className="text-error">*</span></label>
        <input name="full_name" required type="text" maxLength={120} className={fieldCls} placeholder="Jordan Lee" />
      </div>
      <div>
        <label className={labelCls}>Email address <span className="text-error">*</span></label>
        <input name="email" required type="email" className={fieldCls} placeholder="person@example.com" />
      </div>
      <div>
        <label className={labelCls}>Role <span className="text-error">*</span></label>
        <Select name="role" defaultValue={roleDefinitions.find((role) => role.key === "platform_operator")?.key ?? roleDefinitions.find((role) => role.key !== "super_admin")?.key ?? roleDefinitions[0]?.key} required>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent side="bottom" alignItemWithTrigger={false} className="max-h-48">
            {roleDefinitions.map((role) => <SelectItem key={role.key} value={role.key}>{role.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </CrudDialog>
  );
}
