import { Icon } from "@/components/Icon";
import { StatCards, type StatCardData } from "@/components/StatCards";
import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { getActiveOrg } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { getBrands, getProductsWithStock, compactMoney } from "@/lib/data";
import { createBrand } from "@/lib/config/actions";
import { BrandsTable, type BrandTableRow } from "@/features/inventory/components/BrandsTable";

export const metadata = { title: "Brand Management — SANTRACK" };

export default async function BrandsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  const [brands, products] = org
    ? await Promise.all([getBrands(org.orgId), getProductsWithStock(org.orgId)])
    : [[], []];
  const currency = org?.currency ?? "USD";

  const agg = new Map<string, { skus: number; value: number }>();
  for (const product of products) {
    const stats = agg.get(product.brand) ?? { skus: 0, value: 0 };
    stats.skus += 1;
    stats.value += product.qty * product.price;
    agg.set(product.brand, stats);
  }

  const rows: BrandTableRow[] = brands.map((brand) => {
    const stats = agg.get(brand.name) ?? { skus: brand.productCount, value: 0 };
    return {
      id: brand.id,
      name: brand.name,
      website: brand.website,
      logoUrl: brand.logoUrl,
      status: brand.status,
      productCount: brand.productCount,
      skuCount: stats.skus,
      stockValue: compactMoney(stats.value, currency),
    };
  });
  const activeBrands = brands.filter((brand) => brand.status === "active").length;
  const totalSkus = rows.reduce((sum, brand) => sum + brand.skuCount, 0);
  const totalValue = [...agg.values()].reduce((sum, stats) => sum + stats.value, 0);
  const statCards: StatCardData[] = [
    { id: "brands", label: "Brands", value: brands.length.toLocaleString(), icon: <Icon name="sell" size={18} />, tone: "neutral" },
    { id: "active-brands", label: "Active Brands", value: activeBrands.toLocaleString(), icon: <Icon name="verified" size={18} />, tone: "positive" },
    { id: "skus", label: "Products / SKUs", value: totalSkus.toLocaleString(), icon: <Icon name="inventory_2" size={18} />, tone: "neutral" },
    { id: "stock-value", label: "Stock Value", value: compactMoney(totalValue, currency), icon: <Icon name="savings" size={18} />, tone: "positive" },
  ];

  return (
    <main className="flex-1 p-md md:p-lg">
      <div className="mx-auto flex w-full max-w-container-max flex-col gap-lg">
        <header className="flex flex-col gap-md sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-xs flex items-center gap-sm text-label-md text-on-surface-variant">
              <Icon name="sell" size={16} />
              <span>Inventory</span>
            </div>
            <h1 className="font-headline-xl text-headline-xl text-on-surface">Brand Management</h1>
            <p className="mt-xs font-body-md text-body-md text-on-surface-variant">
              Manage manufacturer records and track products across your inventory.
            </p>
          </div>
          <NewBrandDialog />
        </header>

        <StatCards items={statCards} orientation="horizontal" />

        <BrandsTable
          brands={rows}
          emptyMessage={
            <div className="flex flex-col items-center gap-2 py-10 text-center text-on-surface-variant">
              <Icon name="sell" size={36} className="text-outline-variant" />
              <p className="font-body-sm text-body-sm">
                {org ? "No brands yet. Add your first manufacturer." : "Sign in to manage brands."}
              </p>
            </div>
          }
        />
      </div>
    </main>
  );
}

function NewBrandDialog() {
  return (
    <CrudDialog
      triggerLabel="New Brand"
      triggerIcon="add"
      title="New Brand"
      submitLabel="Create Brand"
      action={createBrand}
      triggerClassName="inline-flex items-center justify-center gap-sm rounded-lg bg-primary px-md py-sm font-label-md text-label-md text-on-primary shadow-xs transition-opacity hover:opacity-90"
    >
      <div>
        <label className={labelCls}>Name <span className="text-error">*</span></label>
        <input name="name" required className={fieldCls} placeholder="NexusTech" type="text" />
      </div>
      <div className="grid grid-cols-2 gap-md">
        <div>
          <label className={labelCls}>Website</label>
          <input name="website" className={fieldCls} placeholder="nexustech.io" type="text" />
        </div>
        <div>
          <label className={labelCls}>Status</label>
          <select name="status" className={`${fieldCls} appearance-none`} defaultValue="active">
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>
    </CrudDialog>
  );
}
