"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, SortingState } from "@tanstack/react-table";
import { Building2, SearchX } from "lucide-react";
import { StatCards } from "@/components/StatCards";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { getCompanies } from "../api/getCompanies";
import { platformCompanyKeys } from "../queryKeys";
import type { CompanyRow } from "@/lib/admin/data";
import { CompanyDetailSheet } from "./CompanyDetailSheet";

export function PlatformCompanies({ userId, canChangeStatus }: { userId: string; canChangeStatus: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedCompanyId = searchParams.get("companyId");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "suspended">("all");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  const sort = sorting[0];
  const companiesQuery = useQuery({
    queryKey: platformCompanyKeys.list(userId, { pagination, search, status, sorting }),
    queryFn: () => getCompanies({
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      search,
      status,
      sort: sort?.id ?? "createdAt",
      descending: sort?.desc ?? true,
    }),
    placeholderData: keepPreviousData,
  });

  const companies = companiesQuery.data?.rows ?? [];
  const totalCount = companiesQuery.data?.totalCount ?? 0;
  const summary = companiesQuery.data?.summary ?? { total: 0, active: 0, totalUsers: 0 };

  const columns = useMemo<ColumnDef<DataGridFeatures, CompanyRow>[]>(() => [
    {
      accessorKey: "name",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Company" />,
      meta: { skeleton: <Skeleton className="h-4 w-32" /> },
    },
    {
      accessorKey: "owner",
      enableSorting: false,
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
      enableSorting: false,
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
    data: companies,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    rowCount: totalCount,
    manualPagination: true,
    manualSorting: true,
    getRowId: (company) => company.id,
  });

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
  const noCompanies = !companiesQuery.isPending && summary.total === 0;
  const noMatches = !companiesQuery.isPending && summary.total > 0 && totalCount === 0;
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
      message="No matching companies. Clear your search or status filter to see more workspaces."
      action={
        <Button onClick={() => { setSearchInput(""); setSearch(""); setStatus("all"); setPagination((current) => ({ ...current, pageIndex: 0 })); }} variant="outline" size="sm">Clear filters</Button>
      }
    />
  ) : null;

  return (
    <>
      <StatCards
        orientation="horizontal"
        isLoading={companiesQuery.isPending || companiesQuery.isFetching}
        items={[
          { id: "companies", label: "Companies", value: String(summary.total) },
          { id: "users", label: "Total users", value: String(summary.totalUsers) },
          { id: "team-size", label: "Average team size", value: summary.total ? (summary.totalUsers / summary.total).toFixed(1) : "0" },
        ]}
      />

      <SharedDataTable
        table={table}
        title="Companies"
        description="Search and manage workspaces across the platform."
        recordCount={totalCount}
        isLoading={companiesQuery.isPending || companiesQuery.isFetching}
        emptyMessage={emptyMessage}
        minTableWidth="min-w-[860px]"
        toolbar={(
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPagination((current) => ({ ...current, pageIndex: 0 }));
              }}
              placeholder="Search companies..."
              aria-label="Search companies"
              className="w-52"
            />
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus((value as "all" | "active" | "suspended") ?? "all");
                setPagination((current) => ({ ...current, pageIndex: 0 }));
              }}
            >
              <SelectTrigger aria-label="Filter companies by status" className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
          </div>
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
