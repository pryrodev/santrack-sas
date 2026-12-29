"use client";

import { useMemo } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { ShieldCheck } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/reui/badge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { setPlatformRole } from "@/lib/admin/actions";
import type { PlatformAdminRow } from "@/lib/admin/data";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function PlatformAdmins({ admins, canManage }: { admins: PlatformAdminRow[]; canManage: boolean }) {
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformAdminRow>[]>(() => [
    {
      accessorKey: "name",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Name" />,
      cell: ({ row }) => <span className="font-medium text-foreground">{row.original.name}</span>,
    },
    {
      accessorKey: "email",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Email" />,
    },
    {
      id: "roles",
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
  ], []);

  const table = useTable({
    features: dataGridFeatures,
    data: admins,
    columns,
    getRowId: (admin) => admin.userId,
  });

  return (
    <SharedDataTable
      table={table}
      title="Administrators"
      description="Users who can manage SANTRACK."
      recordCount={admins.length}
      toolbar={canManage ? <GrantPlatformRoleDialog /> : undefined}
      emptyMessage={<EmptyState icon={<ShieldCheck />} message="No administrators. Assign a role to give a user access to SANTRACK administration." />}
    />
  );
}

function GrantPlatformRoleDialog() {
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
        <label className={labelCls}>Full name *</label>
        <input name="full_name" required type="text" maxLength={120} className={fieldCls} placeholder="Jordan Lee" />
      </div>
      <div>
        <label className={labelCls}>Email address *</label>
        <input name="email" required type="email" className={fieldCls} placeholder="person@example.com" />
      </div>
      <div>
        <label className={labelCls}>SANTRACK role *</label>
        <Select name="role" defaultValue="platform_operator" required>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent side="bottom" alignItemWithTrigger={false} className="max-h-48">
            <SelectItem value="super_admin">Super Admin</SelectItem>
            <SelectItem value="platform_operator">Operator</SelectItem>
            <SelectItem value="support_agent">Support Agent</SelectItem>
            <SelectItem value="billing_admin">Billing Admin</SelectItem>
            <SelectItem value="auditor">Auditor</SelectItem>
            <SelectItem value="settings_admin">Settings Admin</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </CrudDialog>
  );
}
