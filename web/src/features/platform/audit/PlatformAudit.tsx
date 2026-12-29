"use client";

import { useMemo, useState } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, SortingState } from "@tanstack/react-table";
import { Activity } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { StatCards } from "@/components/StatCards";
import type { PlatformAuditRow } from "@/lib/admin/data";

export function PlatformAudit({ events }: { events: PlatformAuditRow[] }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformAuditRow>[]>(() => [
    {
      accessorKey: "createdAt",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Timestamp" />,
      cell: ({ row }) => new Date(row.original.createdAt).toLocaleString(),
    },
    {
      accessorKey: "company",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Company" />,
    },
    {
      accessorKey: "severity",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Severity" />,
      cell: ({ row }) => {
        const tone = row.original.severity === "critical"
          ? "danger"
          : row.original.severity === "warning" ? "warning" : "info";
        return <StatusBadge tone={tone} className="capitalize">{row.original.severity}</StatusBadge>;
      },
    },
    {
      accessorKey: "user",
      header: ({ column }) => <DataGridColumnHeader column={column} title="User" />,
    },
    {
      accessorKey: "action",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Action" />,
      cell: ({ row }) => <span className="block max-w-[28rem] truncate" title={row.original.action}>{row.original.action}</span>,
    },
    {
      accessorKey: "ipAddress",
      header: "IP address",
      cell: ({ row }) => row.original.ipAddress ?? "—",
      enableSorting: false,
    },
  ], []);

  const table = useTable({
    features: dataGridFeatures,
    data: events,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getRowId: (event) => event.id,
  });
  const criticalCount = events.filter((event) => event.severity === "critical").length;
  const warningCount = events.filter((event) => event.severity === "warning").length;
  const emptyMessage = (
    <EmptyState
      icon={<Activity />}
      message="No audit activity. Platform events will appear here as activity is recorded."
    />
  );

  return (
    <>
      <StatCards orientation="horizontal" items={[
        { id: "events", label: "Recent events", value: events.length.toLocaleString() },
        { id: "warnings", label: "Warnings", value: warningCount.toLocaleString(), tone: "warning" },
        { id: "critical", label: "Critical events", value: criticalCount.toLocaleString(), tone: criticalCount ? "negative" : "neutral" },
      ]} />
      <SharedDataTable
        table={table}
        title="Platform audit trail"
        description="Latest 100 platform actions and workspace security or data change events."
        recordCount={events.length}
        emptyMessage={emptyMessage}
        minTableWidth="min-w-[760px]"
      />
    </>
  );
}
