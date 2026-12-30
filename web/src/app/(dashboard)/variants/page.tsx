import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { getProductOptions, getWarehouseOptions } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { createProductVariant, setVariantStock } from "@/features/inventory/variants/actions";

export const metadata = { title: "Product Variants — SANTRACK" };

export default async function ProductVariantsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "product_variants")) return <main className="p-xl text-center text-on-surface-variant">Product variants are not enabled for this workspace.</main>;
  const supabase = await createClient();
  const [products, warehouses, { data: variants }] = await Promise.all([
    getProductOptions(org.orgId),
    getWarehouseOptions(org.orgId),
    supabase.from("product_variants").select("id, product_id, sku, barcode, name, is_active, products(name, sku)").eq("organization_id", org.orgId).order("name"),
  ]);
  const { data: stock } = await supabase.from("product_variant_stock").select("id, variant_id, warehouse_id, quantity, warehouses(name)").eq("organization_id", org.orgId);
  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between"><div><h1 className="font-headline-xl text-headline-xl text-on-surface">Product Variants</h1><p className="mt-xs font-body-md text-body-md text-on-surface-variant">Create variant SKUs and assign part of the product’s warehouse stock to each variant.</p></div>
        <div className="flex flex-wrap gap-sm">
          <CrudDialog triggerLabel="Add variant" title="New product variant" submitLabel="Create variant" action={createProductVariant}>
            <div><label className={labelCls}>Product *</label><select name="product_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}</select></div>
            <div className="grid grid-cols-2 gap-md"><div><label className={labelCls}>Variant name *</label><input name="name" required className={fieldCls} placeholder="Blue · Large" /></div><div><label className={labelCls}>Variant SKU *</label><input name="sku" required className={fieldCls} placeholder="SHIRT-BLU-L" /></div></div>
            <div><label className={labelCls}>Barcode</label><input name="barcode" className={fieldCls} /></div>
          </CrudDialog>
          <CrudDialog triggerLabel="Set variant quantity" title="Variant stock breakdown" submitLabel="Save quantity" action={setVariantStock}>
            <div><label className={labelCls}>Variant *</label><select name="variant_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select variant</option>{(variants ?? []).map((variant) => <option key={variant.id} value={variant.id}>{variant.name} · {variant.sku}</option>)}</select></div>
            <div><label className={labelCls}>Warehouse *</label><select name="warehouse_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></div>
            <div><label className={labelCls}>Quantity of this variant *</label><input name="quantity" type="number" min="0" step="1" required className={fieldCls} /></div>
          </CrudDialog>
        </div>
      </header>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!variants?.length ? <p className="p-xl text-center text-sm text-on-surface-variant">No product variants configured.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">Variant</th><th className="p-md">SKU</th><th className="p-md">Barcode</th><th className="p-md">Warehouse stock breakdown</th></tr></thead>
          <tbody className="divide-y divide-outline-variant/60">{variants.map((variant) => { const product = Array.isArray(variant.products) ? variant.products[0] : variant.products; const levels = (stock ?? []).filter((level) => level.variant_id === variant.id); return <tr key={variant.id}><td className="p-md">{product?.name ?? "Product"}</td><td className="p-md font-medium">{variant.name}</td><td className="p-md font-mono">{variant.sku}</td><td className="p-md font-mono">{variant.barcode ?? "—"}</td><td className="p-md">{levels.length ? levels.map((level) => { const warehouse = Array.isArray(level.warehouses) ? level.warehouses[0] : level.warehouses; return <div key={level.id}>{warehouse?.name ?? "Warehouse"}: <span className="tabular-nums">{level.quantity}</span></div>; }) : "No breakdown assigned"}</td></tr>; })}</tbody>
        </table></div>}
      </section>
      <p className="mt-sm text-xs text-on-surface-variant">Variant and bin quantities are breakdowns of the product’s existing warehouse on-hand stock. Sales and purchasing still transact at the parent product level.</p>
    </main>
  );
}
