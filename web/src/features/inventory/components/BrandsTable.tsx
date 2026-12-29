"use client";

import { useMemo, type ReactNode } from "react";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/reui/badge";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { SharedDataTable } from "@/components/SharedDataTable";
import { DeleteButton } from "@/components/DeleteButton";
import { deleteBrand } from "@/lib/config/actions";

export type BrandTableRow = {
  id: string;
  name: string;
  website: string | null;
  logoUrl: string | null;
  status: "active" | "inactive";
  productCount: number;
  skuCount: number;
  stockValue: string;
};

export function BrandsTable({
  brands,
  toolbar,
  emptyMessage,
}: {
  brands: BrandTableRow[];
  toolbar?: ReactNode;
  emptyMessage: ReactNode;
}) {
  const columns = useMemo<ColumnDef<DataGridFeatures, BrandTableRow>[]>(() => [
    {
      accessorKey: "name",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Brand" />,
      cell: ({ row }) => (
        <div className="flex min-w-40 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
            {row.original.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={row.original.logoUrl} alt="" className="size-full rounded-lg object-contain" />
            ) : (
              row.original.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()
            )}
          </span>
          <span className="font-medium text-foreground">{row.original.name}</span>
        </div>
      ),
    },
    {
      accessorKey: "website",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Website" />,
      cell: ({ row }) => {
        const website = row.original.website;
        if (!website) return <span className="text-muted-foreground">—</span>;
        const href = website.startsWith("http") ? website : `https://${website}`;
        return (
          <a href={href} target="_blank" rel="noreferrer" className="text-primary hover:underline">
            {website.replace(/^https?:\/\//, "")}
          </a>
        );
      },
    },
    {
      accessorKey: "productCount",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Products" />,
      cell: ({ row }) => <span className="tabular-nums">{row.original.productCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "skuCount",
      header: ({ column }) => <DataGridColumnHeader column={column} title="SKUs" />,
      cell: ({ row }) => <span className="tabular-nums">{row.original.skuCount.toLocaleString()}</span>,
    },
    {
      accessorKey: "stockValue",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Stock Value" />,
      cell: ({ row }) => <span className="font-medium tabular-nums">{row.original.stockValue}</span>,
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Status" />,
      cell: ({ row }) => (
        <Badge variant={row.original.status === "active" ? "primary-light" : "outline"} className="capitalize">
          {row.original.status}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <DeleteButton
            id={row.original.id}
            action={deleteBrand}
            confirmLabel={`Delete brand "${row.original.name}"?`}
            title={`Delete ${row.original.name}`}
            size={16}
          />
        </div>
      ),
    },
  ], []);

  const table = useTable({
    features: dataGridFeatures,
    data: brands,
    columns,
    getRowId: (brand) => brand.id,
  });

  return (
    <SharedDataTable
      table={table}
      title="Brands"
      description="Manufacturer records and the products associated with each brand."
      recordCount={brands.length}
      emptyMessage={emptyMessage}
      toolbar={toolbar}
      minTableWidth="min-w-[860px]"
    />
  );
}
