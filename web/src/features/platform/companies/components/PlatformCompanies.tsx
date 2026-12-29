"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, SortingState } from "@tanstack/react-table";
import { Building2, SearchX } from "lucide-react";
import { StatCards } from "@/components/StatCards";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { Filters } from "@/components/reui/filters/filters";
import { SharedDataTable } from "@/components/SharedDataTable";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCompanies } from "../api/getCompanies";
import { platformCompanyKeys } from "../queryKeys";
import type { CompanyRow } from "@/lib/admin/data";
import { createFilterQuery, flattenFilterConditions } from "@/components/reui/filters/filters-query";
import type { FilterField, FilterQuery } from "@/components/reui/filters/filters-types";
import { CompanyDetailSheet } from "./CompanyDetailSheet";

function matchesCondition(company: CompanyRow, condition: ReturnType<typeof flattenFilterConditions>[number]) {
  const value = condition.field === "status"
    ? (company.active ? "active" : "suspended")
    : company.name.toLocaleLowerCase();
  const first = String(condition.values[0] ?? "").toLocaleLowerCase();
  const values = condition.values.map((item) => String(item).toLocaleLowerCase());
  let matches: boolean;

  switch (condition.operator) {
    case "contains": matches = value.includes(first); break;
    case "not_contains": matches = !value.includes(first); break;
    case "starts_with": matches = value.startsWith(first); break;
    case "ends_with": matches = value.endsWith(first); break;
    case "is": matches = value === first; break;
    case "is_not": matches = value !== first; break;
    case "is_any_of": matches = values.includes(value); break;
    case "is_none_of": matches = !values.includes(value); break;
    case "empty": matches = value.length === 0; break;
    case "not_empty": matches = value.length > 0; break;
    default: matches = false;
  }
  return condition.negated ? !matches : matches;
}

export function PlatformCompanies({ userId, canChangeStatus }: { userId: string; canChangeStatus: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedCompanyId = searchParams.get("companyId");
  const companiesQuery = useQuery({
    queryKey: platformCompanyKeys.list(userId),
    queryFn: getCompanies,
  });
  const [filterQuery, setFilterQuery] = useState<FilterQuery>(() => createFilterQuery());
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const fields = useMemo<FilterField[]>(() => [
    { id: "name", label: "Company", type: "text" },
    {
      id: "status",
      label: "Status",
      type: "select",
      options: [
        { value: "active", label: "Active" },
        { value: "suspended", label: "Suspended" },
      ],
    },
  ], []);

  const companies = companiesQuery.data ?? [];
  const filterConditions = flattenFilterConditions(filterQuery);
  const filteredCompanies = useMemo(() => {
    if (!filterConditions.length) return companies;
    return companies.filter((company) => {
      const results = filterConditions.map((condition) => matchesCondition(company, condition));
      return filterQuery.combinator === "or" ? results.some(Boolean) : results.every(Boolean);
    });
  }, [companies, filterConditions, filterQuery.combinator]);

  const columns = useMemo<ColumnDef<DataGridFeatures, CompanyRow>[]>(() => [
    {
      accessorKey: "name",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Company" />,
      meta: { skeleton: <Skeleton className="h-4 w-32" /> },
    },
    {
      accessorKey: "owner",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Owner" />,
      meta: { skeleton: <Skeleton className="h-4 w-24" /> },
    },
    {
      id: "status",
      accessorFn: (company) => company.active ? "Active" : "Suspended",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Status" />,
      cell: ({ row }) => (
        <StatusBadge tone={row.original.active ? "success" : "danger"}>
          {row.original.active ? "Active" : "Suspended"}
        </StatusBadge>
      ),
      meta: { skeleton: <Skeleton className="h-5 w-20" /> },
    },
    {
      accessorKey: "currency",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Currency" />,
      meta: { skeleton: <Skeleton className="h-4 w-12" /> },
    },
    {
      accessorKey: "members",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Users" />,
      meta: {
        headerClassName: "text-end [&>div]:justify-end",
        cellClassName: "text-end tabular-nums",
        skeleton: <Skeleton className="ml-auto h-4 w-8" />,
      },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Created" />,
      meta: { skeleton: <Skeleton className="h-4 w-24" /> },
    },
    {
      id: "manage",
      header: "Manage",
      enableSorting: false,
      cell: ({ row }) => (
        <Button nativeButton={false} render={<Link href={`/platform/companies?companyId=${encodeURIComponent(row.original.id)}`} scroll={false} />} variant="ghost" size="sm">
          View
        </Button>
      ),
      meta: { skeleton: <Skeleton className="ml-auto h-4 w-14" /> },
    },
  ], []);

  const table = useTable({
    features: dataGridFeatures,
    data: filteredCompanies,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getRowId: (company) => company.id,
  });

  const totalMembers = companies.reduce((sum, company) => sum + company.members, 0);
  const averageTeamSize = companies.length ? (totalMembers / companies.length).toFixed(1) : "0";

  if (companiesQuery.isError) {
    return (
      <ErrorState
        title="Could not load companies"
        message={companiesQuery.error.message}
        onRetry={() => void companiesQuery.refetch()}
        retrying={companiesQuery.isFetching}
      />
    );
  }
  const noCompanies = !companiesQuery.isPending && companies.length === 0;
  const noMatches = !companiesQuery.isPending && companies.length > 0 && filteredCompanies.length === 0;
  const emptyMessage = noCompanies ? (
    <EmptyState
      icon={<Building2 />}
      message="No companies yet. Create a workspace to begin onboarding companies."
      action={
        <Button nativeButton={false} render={<Link href="#create-company" />} size="sm">Create company</Button>
      }
    />
  ) : noMatches ? (
    <EmptyState
      icon={<SearchX />}
      message="No matching companies. Clear the filters to see all company workspaces."
      action={
        <Button onClick={() => setFilterQuery(createFilterQuery())} variant="outline" size="sm">Clear filters</Button>
      }
    />
  ) : null;

  return (
    <>
      <StatCards
        orientation="horizontal"
        isLoading={companiesQuery.isPending}
        items={[
          { id: "companies", label: "Companies", value: String(companies.length) },
          { id: "users", label: "Total users", value: String(totalMembers) },
          { id: "team-size", label: "Average team size", value: averageTeamSize },
        ]}
      />

      <SharedDataTable
        table={table}
        title="Companies"
        description="Search and manage workspaces across the platform."
        recordCount={filteredCompanies.length}
        isLoading={companiesQuery.isPending}
        emptyMessage={emptyMessage}
        minTableWidth="min-w-[860px]"
        toolbar={(
          <Filters
            fields={fields}
            query={filterQuery}
            onQueryChange={(next) => {
              setFilterQuery(next);
              setPagination((current) => ({ ...current, pageIndex: 0 }));
            }}
            size="sm"
            variant="basic"
            showClear
          />
        )}
      />
      <CompanyDetailSheet
        companyId={selectedCompanyId}
        canChangeStatus={canChangeStatus}
        onOpenChange={(open) => {
          if (open || !selectedCompanyId) return;
          const next = new URLSearchParams(searchParams.toString());
          next.delete("companyId");
          const query = next.toString();
          router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
        }}
      />
    </>
  );
}
