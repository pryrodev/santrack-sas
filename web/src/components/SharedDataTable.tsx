"use client";

import { useLayoutEffect, useReducer } from "react";
import type { ReactNode } from "react";
import type { ReactTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { DataGrid, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Skeleton } from "@/components/ui/skeleton";

const ROW_NUMBER_COLUMN_ID = "__shared_row_number";

export function SharedDataTable<TData extends object>({
  table,
  title,
  description,
  recordCount,
  emptyMessage,
  toolbar,
  isLoading = false,
  minTableWidth = "min-w-[720px]",
}: {
  table: ReactTable<DataGridFeatures, TData>;
  title: string;
  description?: string;
  recordCount: number;
  emptyMessage: ReactNode;
  toolbar?: ReactNode;
  isLoading?: boolean;
  minTableWidth?: string;
}) {
  const [, refreshColumns] = useReducer((revision: number) => revision + 1, 0);
  const configuredColumns = table.options.columns;

  useLayoutEffect(() => {
    if (configuredColumns.some((column) => column.id === ROW_NUMBER_COLUMN_ID)) return;

    const rowNumberColumn: ColumnDef<DataGridFeatures, TData> = {
      id: ROW_NUMBER_COLUMN_ID,
      header: "#",
      enableSorting: false,
      enableHiding: false,
      enableColumnFilter: false,
      cell: ({ row }) => {
        const pagination = table.state.pagination;
        const displayedIndex = table.getRowModel().rows.findIndex((visibleRow) => visibleRow.id === row.id);
        const pageOffset = (pagination?.pageIndex ?? 0) * (pagination?.pageSize ?? 0);
        return <span className="tabular-nums text-muted-foreground">{pageOffset + (displayedIndex < 0 ? row.index : displayedIndex) + 1}</span>;
      },
      meta: {
        headerClassName: "w-14 text-center",
        cellClassName: "w-14 text-center",
        skeleton: <Skeleton className="mx-auto h-4 w-5" />,
      },
    };

    table.setOptions((previous) => {
      if (previous.columns.some((column) => column.id === ROW_NUMBER_COLUMN_ID)) return previous;
      return { ...previous, columns: [rowNumberColumn, ...previous.columns] };
    });
    refreshColumns();
  }, [configuredColumns, table]);

  return (
    <Frame variant="ghost" spacing="sm" className="min-w-0 w-full">
      <FramePanel className="min-w-0 overflow-hidden border-gray-200 bg-white p-0">
        <FrameHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <FrameTitle>{title}</FrameTitle>
            {description ? <FrameDescription>{description}</FrameDescription> : null}
          </div>
          {toolbar ? <div className="min-w-0">{toolbar}</div> : null}
        </FrameHeader>
        <div className="mx-1.5 mb-1.5 min-w-0 overflow-hidden rounded-lg border border-gray-200 bg-white">
          <DataGrid
            table={table}
            recordCount={recordCount}
            emptyMessage={emptyMessage}
            isLoading={isLoading}
            tableLayout={{ headerBackground: true, headerBorder: true }}
            tableClassNames={{ base: minTableWidth }}
          >
            <DataGridScrollArea>
              <DataGridTable />
            </DataGridScrollArea>
            <DataGridPagination className="mx-3" />
          </DataGrid>
        </div>
      </FramePanel>
    </Frame>
  );
}
