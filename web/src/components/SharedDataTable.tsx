import type { ReactNode } from "react";
import type { ReactTable } from "@tanstack/react-table";
import { DataGrid, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";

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
            tableLayout={{ dense: true, headerBackground: true, headerBorder: true }}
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
