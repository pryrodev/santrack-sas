"use client";

import { useMemo, useState } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, SortingState } from "@tanstack/react-table";
import { Activity, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { HoldToDelete } from "@/components/HoldToDelete";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { StatCards } from "@/components/StatCards";
import { deletePlatformAuditEvent } from "@/lib/admin/actions";
import type { PlatformAuditRow } from "@/lib/admin/data";

export function PlatformAudit({ events, canDelete }: { events: PlatformAuditRow[]; canDelete: boolean }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformAuditRow>[]>(() => {
    const result: ColumnDef<DataGridFeatures, PlatformAuditRow>[] = [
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
        cell: ({ row }) => row.original.ipAddress ?? "-",
        enableSorting: false,
      },
    ];
    if (canDelete) {
      result.push({
        id: "manage",
        header: "Manage",
        enableSorting: false,
        cell: ({ row }) => {
          const event = row.original;
          return event.platformEventId && event.action !== "audit.event.deleted"
            ? (
              <HoldToDelete
                trigger={
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Delete audit entry" className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                    <Trash2 aria-hidden="true" />
                  </Button>
                }
                title="Delete this audit entry?"
                description={`“${event.action}” will be removed. SANTRACK will keep a new audit entry recording this deletion.`}
                action={() => deletePlatformAuditEvent(event.platformEventId!)}
                successMessage="Audit entry deleted."
              />
            )
            : <span className="text-muted-foreground">-</span>;
        },
      });
    }
    return result;
  }, [canDelete]);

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
        title="Audit trail"
        description="Latest 100 actions and workspace security or data change events."
        recordCount={events.length}
        emptyMessage={emptyMessage}
        minTableWidth="min-w-[760px]"
      />
    </>
  );
}
