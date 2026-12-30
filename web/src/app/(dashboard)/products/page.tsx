import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StatCards, type StatCardData } from "@/components/StatCards";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { getProductsWithStock, computeProductStats } from "@/lib/data";
import { ProductsExplorer } from "./ProductsExplorer";

export const metadata = { title: "Products — SANTRACK" };

export default async function ProductsPage() {
  const org = await getActiveOrg();
  const products = org ? await getProductsWithStock(org.orgId) : [];
  const stats = computeProductStats(products);
  const currency = org?.currency ?? "USD";
  const canBulkImport = org ? hasWorkspaceFeature(org, "inventory_management", "bulk_import") : false;
  const statCards: StatCardData[] = [
    {
      id: "total-products",
      label: "Total Products",
      value: stats.total.toLocaleString(),
      icon: <Icon name="inventory_2" size={18} />,
      tone: "neutral",
    },
    {
      id: "low-stock",
      label: "Low Stock",
      value: stats.low.toLocaleString(),
      icon: <Icon name="warning" size={18} />,
      tone: "warning",
    },
    {
      id: "out-of-stock",
      label: "Out of Stock",
      value: stats.out.toLocaleString(),
      icon: <Icon name="error" size={18} />,
      tone: "negative",
    },
  ];

  return (
    <main className="flex-1 p-md md:p-lg lg:p-xl bg-surface-bright pb-32">
      <div className="max-w-container-max mx-auto space-y-lg">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-md">
          <div>
            <h2 className="font-headline-xl text-headline-xl font-bold text-on-surface">
              Products
            </h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-xs">
              Manage your inventory catalog and track stock levels across
              warehouses.
            </p>
          </div>
          <div className="flex items-center gap-md">
            <button className="flex items-center gap-sm px-md py-sm rounded-lg border border-outline-variant text-on-surface font-label-md text-label-md hover:bg-surface-container transition-colors shadow-xs">
              <Icon name="download" size={18} />
              Export
            </button>
            {canBulkImport ? (
              <Link
                href="/products/import"
                className="flex items-center gap-sm px-md py-sm rounded-lg border border-outline-variant text-on-surface font-label-md text-label-md hover:bg-surface-container transition-colors shadow-xs"
              >
                <Icon name="upload_file" size={18} />
                Import
              </Link>
            ) : null}
            <Link
              href="/products/new"
              className="flex items-center gap-sm px-md py-sm rounded-lg bg-primary-container text-white font-label-md text-label-md hover:bg-[#059669] transition-colors shadow-xs active:scale-95"
            >
              <Icon name="add" size={18} />
              Add Product
            </Link>
          </div>
        </div>

        <StatCards items={statCards} orientation="horizontal" />

        {/* Filters + table (interactive) */}
        <ProductsExplorer products={products} currency={currency} hasOrg={!!org} />
      </div>
    </main>
  );
}
