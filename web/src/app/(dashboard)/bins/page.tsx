import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { getProductOptions, getWarehouseOptions } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { assignBinQuantity, createWarehouseBin } from "@/features/inventory/bins/actions";

export const metadata = { title: "Warehouse Bins — SANTRACK" };

export default async function BinsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "bin_locations")) return <main className="p-xl text-center text-on-surface-variant">Bin locations are not enabled for this workspace.</main>;
  const supabase = await createClient();
  const [warehouses, products, { data: bins }, { data: levels }] = await Promise.all([
    getWarehouseOptions(org.orgId),
    getProductOptions(org.orgId),
    supabase.from("warehouse_bins").select("id, warehouse_id, zone, code, name, is_active, warehouses(name)").eq("organization_id", org.orgId).order("zone").order("code"),
    supabase.from("inventory_bin_levels").select("id, bin_id, product_id, quantity, products(name, sku)").eq("organization_id", org.orgId).order("quantity", { ascending: false }),
  ]);

  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="font-headline-xl text-headline-xl text-on-surface">Zones and Bin Locations</h1><p className="mt-xs font-body-md text-body-md text-on-surface-variant">Create warehouse bins and assign part of a product’s on-hand quantity to each bin.</p></div>
        <div className="flex flex-wrap gap-sm">
          <CrudDialog triggerLabel="Add bin" title="New warehouse bin" submitLabel="Create bin" action={createWarehouseBin}>
            <div><label className={labelCls}>Warehouse *</label><select name="warehouse_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></div>
            <div className="grid grid-cols-2 gap-md"><div><label className={labelCls}>Zone *</label><input name="zone" required className={fieldCls} placeholder="Aisle A" /></div><div><label className={labelCls}>Bin code *</label><input name="code" required className={fieldCls} placeholder="A-01-02" /></div></div>
            <div><label className={labelCls}>Name *</label><input name="name" required className={fieldCls} placeholder="Shelf 2, position 1" /></div>
          </CrudDialog>
          <CrudDialog triggerLabel="Assign stock to bin" title="Assign quantity to bin" submitLabel="Save assignment" action={assignBinQuantity}>
            <div><label className={labelCls}>Product *</label><select name="product_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}</select></div>
            <div><label className={labelCls}>Bin *</label><select name="bin_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select bin</option>{(bins ?? []).filter((bin) => bin.is_active).map((bin) => { const warehouse = Array.isArray(bin.warehouses) ? bin.warehouses[0] : bin.warehouses; return <option key={bin.id} value={bin.id}>{warehouse?.name} · {bin.zone} · {bin.code}</option>; })}</select></div>
            <div><label className={labelCls}>Quantity in this bin *</label><input name="quantity" type="number" min="0" step="1" required className={fieldCls} /></div>
          </CrudDialog>
        </div>
      </header>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!bins?.length ? <p className="p-xl text-center text-sm text-on-surface-variant">No warehouse bins configured yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Warehouse</th><th className="p-md">Zone</th><th className="p-md">Bin</th><th className="p-md">Product assignments</th><th className="p-md">Status</th></tr></thead>
          <tbody className="divide-y divide-outline-variant/60">{bins.map((bin) => {
            const warehouse = Array.isArray(bin.warehouses) ? bin.warehouses[0] : bin.warehouses;
            const binLevels = (levels ?? []).filter((level) => level.bin_id === bin.id && level.quantity > 0);
            return <tr key={bin.id}><td className="p-md">{warehouse?.name ?? "Warehouse"}</td><td className="p-md">{bin.zone}</td><td className="p-md"><span className="font-mono font-medium">{bin.code}</span><span className="ml-2 text-xs text-on-surface-variant">{bin.name}</span></td><td className="p-md">{binLevels.length ? binLevels.map((level) => { const product = Array.isArray(level.products) ? level.products[0] : level.products; return <div key={level.id}>{product?.name ?? "Product"}: <span className="tabular-nums">{level.quantity}</span></div>; }) : "No stock assigned"}</td><td className="p-md">{bin.is_active ? "Active" : "Inactive"}</td></tr>;
          })}</tbody>
        </table></div>}
      </section>
      <p className="mt-sm text-xs text-on-surface-variant">Bin quantities are a location breakdown of warehouse stock. Reconcile them after warehouse receiving, sales, transfers, or stocktakes.</p>
    </main>
  );
}
