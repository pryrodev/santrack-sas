"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Tabs } from "@base-ui/react/tabs";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import Link from "next/link";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { Boxes } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/reui/badge";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CrudDialog } from "@/components/CrudDialog";
import { updateOrganizationModules, updatePlatformModuleCatalog } from "@/lib/admin/actions";
import type { PlatformModule, PlatformModuleCompany } from "@/lib/admin/data";

function ModuleCatalogCard({ module, canManage }: { module: PlatformModule; canManage: boolean }) {
  const router = useRouter();
  const [available, setAvailable] = useState(module.available);
  const [defaultEnabled, setDefaultEnabled] = useState(module.defaultEnabled);
  const mutation = useMutation({
    mutationFn: async (next: { available: boolean; defaultEnabled: boolean }) => {
      const result = await updatePlatformModuleCatalog({
        moduleKey: module.key,
        available: next.available,
        defaultEnabled: next.defaultEnabled,
      });
      if (!result.ok) throw new Error(result.error);
      return next;
    },
    onMutate: (next) => {
      const previous = { available, defaultEnabled };
      setAvailable(next.available);
      setDefaultEnabled(next.defaultEnabled);
      return previous;
    },
    onSuccess: (next) => {
      toast.success(`${module.name} marketplace settings saved.`);
      router.refresh();
    },
    onError: (error: Error, _next, previous) => {
      if (previous) {
        setAvailable(previous.available);
        setDefaultEnabled(previous.defaultEnabled);
      }
      toast.error(error.message);
    },
  });

  function save(nextAvailable: boolean, nextDefaultEnabled: boolean) {
    if (mutation.isPending) return;
    mutation.mutate({
      available: nextAvailable,
      defaultEnabled: nextAvailable && nextDefaultEnabled,
    });
  }

  return (
    <Card size="sm">
      <CardHeader className="flex items-start justify-between gap-3">
        <CardTitle>{module.name}</CardTitle>
        <StatusBadge tone={available ? "success" : "neutral"}>
          {mutation.isPending ? "Saving" : available ? "Available" : "Unavailable"}
        </StatusBadge>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">{module.description}</p>
        <p className="text-xs capitalize text-muted-foreground">{module.category.replaceAll("_", " ")}</p>
        <div className="grid gap-2 border-t border-border pt-3">
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Assignable to workspaces</span>
            <Checkbox
              aria-label={`Make ${module.name} available for assignment`}
              checked={available}
              disabled={!canManage || mutation.isPending}
              onCheckedChange={(checked) => save(checked === true, checked === true && defaultEnabled)}
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            <span>Default on for new companies</span>
            <Checkbox
              aria-label={`Enable ${module.name} for new companies by default`}
              checked={defaultEnabled}
              disabled={!canManage || !available || mutation.isPending}
              onCheckedChange={(checked) => save(available, checked === true)}
            />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          {module.assignedWorkspaceCount} {module.assignedWorkspaceCount === 1 ? "workspace assignment" : "workspace assignments"}.
          {!available ? " Existing workspace access stays on until removed in Workspace assignments." : ""}
        </p>
      </CardContent>
    </Card>
  );
}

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
        {modules.map((module) => {
          const isEnabled = company.enabledModules.includes(module.key);
          return (
            <label key={module.key} className="flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted">
              <Checkbox
                name="module_key"
                value={module.key}
                defaultChecked={isEnabled}
                disabled={!module.available && !isEnabled}
                className="mt-0.5"
              />
              <span className="grid min-w-0 gap-1">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {module.name}
                  {!module.available ? <StatusBadge tone="neutral">Unavailable to add</StatusBadge> : null}
                </span>
                <span className="text-xs text-muted-foreground">{module.description}</span>
                {!module.available && isEnabled ? (
                  <span className="text-xs text-muted-foreground">Uncheck to remove this workspace’s existing access.</span>
                ) : null}
              </span>
            </label>
          );
        })}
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
    <Tabs.Root defaultValue="catalog" className="grid min-w-0 gap-4">
      <Tabs.List
        aria-label="Business module management"
        className="flex min-w-0 gap-1 overflow-x-auto border-b border-border"
      >
        <Tabs.Tab
          value="catalog"
          className="inline-flex min-h-10 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-active:border-primary data-active:text-primary"
        >
          Module catalog <Badge variant="outline">{modules.length}</Badge>
        </Tabs.Tab>
        <Tabs.Tab
          value="assignments"
          className="inline-flex min-h-10 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-active:border-primary data-active:text-primary"
        >
          Workspace assignments <Badge variant="outline">{companies.length}</Badge>
        </Tabs.Tab>
      </Tabs.List>

      <Tabs.Panel value="catalog" className="grid min-w-0 gap-3 outline-none">
        <header className="grid gap-0.5">
          <h2 className="text-base font-semibold tracking-tight">Module catalog</h2>
          <p className="text-sm text-muted-foreground">
            Control which modules can be assigned and which are enabled for newly created companies. Existing workspace assignments are managed separately.
          </p>
        </header>
        {modules.length ? (
          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {modules.map((module) => (
              <ModuleCatalogCard
                key={`${module.key}:${module.available}:${module.defaultEnabled}`}
                module={module}
                canManage={canManage}
              />
            ))}
          </div>
        ) : (
          <EmptyState icon={<Boxes />} message="No business modules are in the catalog yet." />
        )}
      </Tabs.Panel>

      <Tabs.Panel value="assignments" className="min-w-0 outline-none">
        <SharedDataTable
          table={table}
          title="Workspace assignments"
          description={`${companies.length} companies`}
          recordCount={companies.length}
          emptyMessage={<EmptyState icon={<Boxes />} message="No companies found. Create a company to configure its modules." />}
        />
      </Tabs.Panel>
    </Tabs.Root>
  );
}
