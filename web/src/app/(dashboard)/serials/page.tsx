import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { getProductOptions, getWarehouseOptions } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { registerSerials, setSerialStatus } from "@/features/inventory/serials/actions";

export const metadata = { title: "Serial Tracking — SANTRACK" };

const STATUS_ACTIONS = ["in_stock", "sold", "returned", "damaged", "quarantined"] as const;

export default async function SerialTrackingPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "serial_tracking")) return <main className="p-xl text-center text-on-surface-variant">Serial tracking is not enabled for this workspace.</main>;
  const supabase = await createClient();
  const [products, warehouses, { data: serials }] = await Promise.all([
    getProductOptions(org.orgId), getWarehouseOptions(org.orgId),
    supabase.from("inventory_serials").select("id, product_id, warehouse_id, serial_number, status, notes, created_at, products(name, sku), warehouses(name)").eq("organization_id", org.orgId).order("created_at", { ascending: false }).limit(500),
  ]);
  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between"><div><h1 className="font-headline-xl text-headline-xl text-on-surface">Serial Number Tracking</h1><p className="mt-xs font-body-md text-body-md text-on-surface-variant">Register identifiable units already included in warehouse stock and update their lifecycle status.</p></div>
        <CrudDialog triggerLabel="Register serials" title="Register serial numbers" submitLabel="Register" action={registerSerials}>
          <div><label className={labelCls}>Product *</label><select name="product_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}</select></div>
          <div><label className={labelCls}>Warehouse *</label><select name="warehouse_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></div>
          <div><label className={labelCls}>Serial numbers *</label><textarea name="serial_numbers" required className={fieldCls} rows={5} placeholder="One per line" /></div>
          <div><label className={labelCls}>Notes</label><input name="notes" className={fieldCls} /></div>
          <p className="text-xs text-muted-foreground">Registered serial count can’t exceed untracked on-hand units for the selected product and warehouse.</p>
        </CrudDialog>
      </header>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!serials?.length ? <p className="p-xl text-center text-sm text-on-surface-variant">No serial numbers registered yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">Serial number</th><th className="p-md">Warehouse</th><th className="p-md">Status</th><th className="p-md">Registered</th><th className="p-md">Update lifecycle</th></tr></thead>
          <tbody className="divide-y divide-outline-variant/60">{serials.map((serial) => { const product = Array.isArray(serial.products) ? serial.products[0] : serial.products; const warehouse = Array.isArray(serial.warehouses) ? serial.warehouses[0] : serial.warehouses; return <tr key={serial.id}><td className="p-md"><span className="font-medium">{product?.name ?? "Product"}</span><span className="ml-2 text-xs text-on-surface-variant">{product?.sku ?? ""}</span></td><td className="p-md font-mono">{serial.serial_number}</td><td className="p-md">{warehouse?.name ?? "Warehouse"}</td><td className="p-md capitalize">{serial.status.replaceAll("_", " ")}</td><td className="p-md">{new Date(serial.created_at).toLocaleDateString()}</td><td className="p-md"><form action={setSerialStatus} className="flex items-center gap-xs"><input type="hidden" name="serial_id" value={serial.id} /><select name="status" defaultValue={serial.status} className="rounded border border-outline-variant bg-surface px-xs py-1 text-xs">{STATUS_ACTIONS.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select><button className="font-medium text-primary hover:underline">Save</button></form></td></tr>; })}</tbody>
        </table></div>}
      </section>
      <p className="mt-sm text-xs text-on-surface-variant">Manual lifecycle status changes adjust warehouse stock when a unit enters or leaves an available status. Sales checkout does not yet automatically select a serial number.</p>
    </main>
  );
}
