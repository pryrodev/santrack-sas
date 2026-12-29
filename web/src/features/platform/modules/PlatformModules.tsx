"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { Boxes } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/reui/badge";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { SharedDataTable } from "@/components/SharedDataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CrudDialog } from "@/components/CrudDialog";
import { updateOrganizationModules } from "@/lib/admin/actions";
import type { PlatformModule, PlatformModuleCompany } from "@/lib/admin/data";

function ModuleAssignmentDialog({ company, modules }: { company: PlatformModuleCompany; modules: PlatformModule[] }) {
  return (
    <CrudDialog
      triggerLabel="Manage modules"
      triggerIcon="tune"
      title={`Modules for ${company.company}`}
      description="Choose which business domains are available to this workspace. Workspace roles still control what each person can do inside an enabled module."
      submitLabel="Save modules"
      action={updateOrganizationModules}
      triggerClassName="h-8 px-3"
    >
      <input type="hidden" name="organization_id" value={company.organizationId} />
      <div className="grid gap-2">
        {modules.filter((module) => module.available).map((module) => (
          <label key={module.key} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/50">
            <Checkbox name="module_key" value={module.key} defaultChecked={company.enabledModules.includes(module.key)} className="mt-0.5" />
            <span className="grid gap-1">
              <span className="text-sm font-medium">{module.name}</span>
              <span className="text-xs text-muted-foreground">{module.description}</span>
            </span>
          </label>
        ))}
      </div>
    </CrudDialog>
  );
}

export function PlatformModules({
  modules,
  companies,
  canManage,
}: {
  modules: PlatformModule[];
  companies: PlatformModuleCompany[];
  canManage: boolean;
}) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const moduleName = new Map(modules.map((module) => [module.key, module.name] as const));
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformModuleCompany>[]>(() => [
    {
      accessorKey: "company",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Company" />,
      cell: ({ row }) => (
        <Button nativeButton={false} render={<Link href={`/platform/companies?companyId=${encodeURIComponent(row.original.organizationId)}`} />} variant="link" className="h-auto p-0 font-medium">
          {row.original.company}
        </Button>
      ),
    },
    {
      id: "enabledCount",
      accessorFn: (company) => company.enabledModules.length,
      header: ({ column }) => <DataGridColumnHeader column={column} title="Enabled modules" />,
      cell: ({ row }) => <span className="tabular-nums">{row.original.enabledModules.length}</span>,
    },
    {
      id: "modules",
      accessorFn: (company) => company.enabledModules.map((key) => moduleName.get(key) ?? key).join(", "),
      header: "Workspace modules",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex max-w-[34rem] flex-wrap gap-1.5">
          {row.original.enabledModules.map((key) => (
            <Badge key={key} variant="outline">{moduleName.get(key) ?? key}</Badge>
          ))}
          {!row.original.enabledModules.length ? <span className="text-sm text-muted-foreground">No modules enabled</span> : null}
        </div>
      ),
    },
    ...(canManage ? [{
      id: "manage",
      header: "",
      enableSorting: false,
      cell: ({ row }: { row: { original: PlatformModuleCompany } }) => <ModuleAssignmentDialog company={row.original} modules={modules} />,
    } satisfies ColumnDef<DataGridFeatures, PlatformModuleCompany>] : []),
  ], [canManage, moduleName, modules]);
  const table = useTable({
    features: dataGridFeatures,
    data: companies,
    columns,
    state: { pagination },
    onPaginationChange: setPagination,
    getRowId: (company) => company.organizationId,
  });

  return (
    <div className="flex flex-col gap-5">
      <Frame spacing="sm">
        <FramePanel>
          <FrameHeader>
            <div>
              <FrameTitle>Available business modules</FrameTitle>
              <FrameDescription>Reusable domains currently shipped in SANTRACK.</FrameDescription>
            </div>
          </FrameHeader>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map((module) => (
              <Card key={module.key} size="sm">
                <CardHeader>
                  <CardTitle>{module.name}</CardTitle>
                  <StatusBadge tone={module.available ? "success" : "neutral"}>{module.available ? "Available" : "Unavailable"}</StatusBadge>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>{module.description}</p>
                  <p className="capitalize">{module.category.replaceAll("_", " ")} · default {module.defaultEnabled ? "on" : "off"}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </FramePanel>
      </Frame>

      <SharedDataTable
        table={table}
        title="Workspace assignments"
        description={`${companies.length} companies`}
        recordCount={companies.length}
        emptyMessage={<EmptyState icon={<Boxes />} message="No companies found. Create a company to configure its modules." />}
      />
    </div>
  );
}
