import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { getProductOptions, getWarehouseOptions } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { placeQualityHold, resolveQualityHold } from "@/features/inventory/quality/actions";

export const metadata = { title: "Quality Holds — SANTRACK" };

export default async function QualityHoldsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "quality_control")) return <main className="p-xl text-center text-on-surface-variant">Quality controls are not enabled for this workspace.</main>;
  const supabase = await createClient();
  const [products, warehouses, { data: holds }] = await Promise.all([
    getProductOptions(org.orgId),
    getWarehouseOptions(org.orgId),
    supabase.from("inventory_quality_holds").select("id, product_id, warehouse_id, quantity, reason, status, created_at, resolved_at, products(name, sku), warehouses(name)").eq("organization_id", org.orgId).order("created_at", { ascending: false }),
  ]);
  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between"><div><h1 className="font-headline-xl text-headline-xl text-on-surface">Quality Holds</h1><p className="mt-xs font-body-md text-body-md text-on-surface-variant">Remove suspect stock from available balances while it is inspected. Release accepted stock or discard rejected stock.</p></div>
        <CrudDialog triggerLabel="Place stock on hold" title="Quality inspection hold" submitLabel="Place on hold" action={placeQualityHold}>
          <div><label className={labelCls}>Product *</label><select name="product_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}</select></div>
          <div><label className={labelCls}>Warehouse *</label><select name="warehouse_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></div>
          <div><label className={labelCls}>Quantity *</label><input name="quantity" type="number" min="1" step="1" required className={fieldCls} /></div>
          <div><label className={labelCls}>Inspection reason *</label><textarea name="reason" required className={fieldCls} rows={3} placeholder="Damage, contamination check, label review…" /></div>
        </CrudDialog>
      </header>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!holds?.length ? <p className="p-xl text-center text-sm text-on-surface-variant">No quality holds recorded.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">Warehouse</th><th className="p-md">Quantity</th><th className="p-md">Reason</th><th className="p-md">Placed</th><th className="p-md">Status</th><th className="p-md">Inspection action</th></tr></thead>
          <tbody className="divide-y divide-outline-variant/60">{holds.map((hold) => { const product = Array.isArray(hold.products) ? hold.products[0] : hold.products; const warehouse = Array.isArray(hold.warehouses) ? hold.warehouses[0] : hold.warehouses; return <tr key={hold.id}><td className="p-md"><span className="font-medium">{product?.name ?? "Product"}</span><span className="ml-2 text-xs text-on-surface-variant">{product?.sku ?? ""}</span></td><td className="p-md">{warehouse?.name ?? "Warehouse"}</td><td className="p-md tabular-nums">{hold.quantity.toLocaleString()}</td><td className="p-md">{hold.reason}</td><td className="p-md">{new Date(hold.created_at).toLocaleDateString()}</td><td className="p-md capitalize">{hold.status}</td><td className="p-md">{hold.status === "held" ? <div className="flex gap-sm"><HoldAction id={hold.id} status="released" label="Release stock" /><HoldAction id={hold.id} status="discarded" label="Discard" /></div> : "—"}</td></tr>; })}</tbody>
        </table></div>}
      </section>
    </main>
  );
}

function HoldAction({ id, status, label }: { id: string; status: "released" | "discarded"; label: string }) {
  return <form action={resolveQualityHold}><input type="hidden" name="hold_id" value={id} /><input type="hidden" name="status" value={status} /><button className={status === "discarded" ? "font-medium text-error hover:underline" : "font-medium text-primary hover:underline"}>{label}</button></form>;
}
