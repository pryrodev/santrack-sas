import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { Icon } from "@/components/Icon";
import { getProductOptions } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { createProductUnitConversion, setProductUnitConversionActive } from "@/features/inventory/unitConversions/actions";

export const metadata = { title: "Unit Conversions — SANTRACK" };

export default async function UnitConversionsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "unit_conversions")) {
    return <main className="p-xl text-center text-on-surface-variant">Unit conversions are not enabled for this workspace.</main>;
  }
  const supabase = await createClient();
  const [products, { data: conversions }] = await Promise.all([
    getProductOptions(org.orgId),
    supabase.from("product_unit_conversions")
      .select("id, product_id, name, code, base_units_per_pack, is_active, products(name, sku)")
      .eq("organization_id", org.orgId)
      .order("created_at", { ascending: false }),
  ]);
  const productNames = new Map(products.map((product) => [product.id, `${product.name} (${product.sku})`]));

  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Unit Conversions and Packaging</h1>
          <p className="mt-xs font-body-md text-body-md text-on-surface-variant">Define how many base stock units are in each pack for a product.</p>
        </div>
        <CrudDialog triggerLabel="Add pack size" title="New pack size" submitLabel="Save pack size" action={createProductUnitConversion}>
          <div>
            <label className={labelCls}>Product *</label>
            <select name="product_id" required defaultValue="" className={`${fieldCls} appearance-none`}>
              <option value="" disabled>Select product</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-md">
            <div><label className={labelCls}>Pack name *</label><input name="name" required className={fieldCls} placeholder="Case of 12" /></div>
            <div><label className={labelCls}>Code *</label><input name="code" required className={fieldCls} placeholder="CASE12" /></div>
          </div>
          <div><label className={labelCls}>Base units per pack *</label><input name="base_units_per_pack" type="number" min="2" step="1" required className={fieldCls} placeholder="12" /></div>
          <p className="text-xs text-muted-foreground">For example, receiving 2 cases at 12 each adds 24 base units to stock.</p>
        </CrudDialog>
      </header>

      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!conversions?.length ? (
          <div className="p-xl text-center"><Icon name="straighten" size={32} className="mx-auto mb-sm text-outline" /><p className="font-body-sm text-body-sm text-on-surface-variant">No pack sizes configured yet.</p></div>
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">Pack</th><th className="p-md">Code</th><th className="p-md">Base units / pack</th><th className="p-md">Status</th><th className="p-md">Action</th></tr></thead>
            <tbody className="divide-y divide-outline-variant/60">{conversions.map((conversion) => <tr key={conversion.id}>
              <td className="p-md">{productNames.get(conversion.product_id) ?? "Product"}</td><td className="p-md font-medium">{conversion.name}</td><td className="p-md font-mono">{conversion.code}</td><td className="p-md tabular-nums">{conversion.base_units_per_pack}</td>
              <td className="p-md">{conversion.is_active ? "Active" : "Inactive"}</td>
              <td className="p-md"><form action={setProductUnitConversionActive}><input type="hidden" name="conversion_id" value={conversion.id} /><input type="hidden" name="is_active" value={String(!conversion.is_active)} /><button className="font-medium text-primary hover:underline">{conversion.is_active ? "Deactivate" : "Activate"}</button></form></td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
    </main>
  );
}
