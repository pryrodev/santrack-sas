"use client";

import { useMemo, useState } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState, SortingState } from "@tanstack/react-table";
import { Download, ScrollText } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { SharedDataTable } from "@/components/SharedDataTable";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import type { LogRow } from "@/lib/data";

function csvCell(value: string) {
  const safeValue = /^[=+@\t\r-]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}

export function WorkspaceAuditLogTable({ logs, emptyMessage }: { logs: LogRow[]; emptyMessage: string }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "timestamp", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const columns = useMemo<ColumnDef<DataGridFeatures, LogRow>[]>(() => [
    {
      id: "timestamp",
      accessorFn: (log) => `${log.date} ${log.time}`,
      header: ({ column }) => <DataGridColumnHeader column={column} title="Timestamp" />,
      cell: ({ row }) => <span className="whitespace-nowrap font-mono text-xs">{row.original.date} · {row.original.time}</span>,
    },
    {
      accessorKey: "severity",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Severity" />,
      cell: ({ row }) => {
        const severity = row.original.severity;
        const tone = severity === "critical" ? "danger" : severity === "warning" ? "warning" : "info";
        return <StatusBadge tone={tone} className="capitalize">{severity}</StatusBadge>;
      },
    },
    {
      accessorKey: "userName",
      header: ({ column }) => <DataGridColumnHeader column={column} title="User" />,
      cell: ({ row }) => <div className="flex items-center gap-2"><span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-full bg-surface-container-high text-[10px] font-semibold">{row.original.userInitials}</span>{row.original.userName}</div>,
    },
    {
      accessorKey: "action",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Action" />,
      cell: ({ row }) => <span className="block max-w-[28rem] truncate" title={row.original.action}>{row.original.action}</span>,
    },
    {
      accessorKey: "ipAddress",
      header: "IP address",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.ipAddress ?? "—"}</span>,
      enableSorting: false,
    },
  ], []);

  const table = useTable({
    features: dataGridFeatures,
    data: logs,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getRowId: (log) => log.id,
  });

  function exportLogs() {
    const rows = [
      ["Timestamp", "Severity", "User", "Action", "IP address"],
      ...logs.map((log) => [`${log.date} ${log.time}`, log.severity, log.userName, log.action, log.ipAddress ?? ""]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `santrack-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <SharedDataTable
      table={table}
      title="Audit trail"
      description={`Showing the ${logs.length} most recent ${logs.length === 1 ? "entry" : "entries"}.`}
      recordCount={logs.length}
      emptyMessage={<EmptyState icon={<ScrollText />} message={emptyMessage} />}
      minTableWidth="min-w-[760px]"
      toolbar={
        <button
          type="button"
          onClick={exportLogs}
          disabled={logs.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-outline-variant bg-white px-3 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download aria-hidden="true" className="size-4" />
          Export CSV
        </button>
      }
    />
  );
}
