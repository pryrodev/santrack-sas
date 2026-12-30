import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { getProductOptions } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";
import { createReservation, updateReservationStatus } from "@/features/inventory/reservations/actions";

export const metadata = { title: "Stock Reservations — SANTRACK" };

export default async function ReservationsPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "stock_reservations")) {
    return <main className="p-xl text-center text-on-surface-variant">Stock reservations are not enabled for this workspace.</main>;
  }
  const supabase = await createClient();
  const [products, { data: levels }, { data: reservations }] = await Promise.all([
    getProductOptions(org.orgId),
    supabase.from("inventory_levels").select("product_id, quantity").eq("organization_id", org.orgId),
    supabase.from("inventory_reservations").select("id, product_id, quantity, reference, notes, status, expires_at, created_at, products(name, sku)").eq("organization_id", org.orgId).order("created_at", { ascending: false }),
  ]);
  const onHand = new Map<string, number>();
  for (const level of levels ?? []) onHand.set(level.product_id, (onHand.get(level.product_id) ?? 0) + level.quantity);
  const now = Date.now();
  const reserved = new Map<string, number>();
  for (const reservation of reservations ?? []) {
    if (reservation.status === "active" && (!reservation.expires_at || Date.parse(reservation.expires_at) > now)) {
      reserved.set(reservation.product_id, (reserved.get(reservation.product_id) ?? 0) + reservation.quantity);
    }
  }

  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div><h1 className="font-headline-xl text-headline-xl text-on-surface">Stock Reservations</h1><p className="mt-xs font-body-md text-body-md text-on-surface-variant">Reserve on-hand stock for a customer, order, or internal request. Release it or mark it fulfilled when finished.</p></div>
        <CrudDialog triggerLabel="Reserve stock" title="New stock reservation" submitLabel="Reserve" action={createReservation}>
          <div><label className={labelCls}>Product *</label><select name="product_id" required defaultValue="" className={`${fieldCls} appearance-none`}><option value="" disabled>Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}</select></div>
          <div className="grid grid-cols-2 gap-md"><div><label className={labelCls}>Quantity *</label><input name="quantity" type="number" min="1" step="1" required className={fieldCls} /></div><div><label className={labelCls}>Expires at</label><input name="expires_at" type="datetime-local" className={fieldCls} /></div></div>
          <div><label className={labelCls}>Reference</label><input name="reference" className={fieldCls} placeholder="Order or customer reference" /></div>
          <div><label className={labelCls}>Notes</label><textarea name="notes" className={fieldCls} rows={2} /></div>
        </CrudDialog>
      </header>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!reservations?.length ? <p className="p-xl text-center text-sm text-on-surface-variant">No reservations yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">Reference</th><th className="p-md">On hand</th><th className="p-md">Reserved</th><th className="p-md">Available</th><th className="p-md">Expires</th><th className="p-md">Status</th><th className="p-md">Action</th></tr></thead>
          <tbody className="divide-y divide-outline-variant/60">{reservations.map((reservation) => {
            const product = Array.isArray(reservation.products) ? reservation.products[0] : reservation.products;
            const isLive = reservation.status === "active" && (!reservation.expires_at || Date.parse(reservation.expires_at) > now);
            const productReserved = reserved.get(reservation.product_id) ?? 0;
            const available = Math.max(0, (onHand.get(reservation.product_id) ?? 0) - productReserved);
            return <tr key={reservation.id}>
              <td className="p-md"><span className="font-medium">{product?.name ?? "Product"}</span><span className="ml-2 text-xs text-on-surface-variant">{product?.sku ?? ""}</span></td>
              <td className="p-md">{reservation.reference ?? reservation.notes ?? "—"}</td><td className="p-md tabular-nums">{(onHand.get(reservation.product_id) ?? 0).toLocaleString()}</td><td className="p-md tabular-nums">{productReserved.toLocaleString()}</td><td className="p-md tabular-nums">{available.toLocaleString()}</td>
              <td className="p-md">{reservation.expires_at ? new Date(reservation.expires_at).toLocaleString() : "No expiry"}</td><td className="p-md capitalize">{reservation.status === "active" && !isLive ? "expired" : reservation.status}</td>
              <td className="p-md">{isLive ? <div className="flex gap-sm"><ReservationAction id={reservation.id} status="fulfilled" label="Fulfill" /><ReservationAction id={reservation.id} status="released" label="Release" /></div> : "—"}</td>
            </tr>;
          })}</tbody>
        </table></div>}
      </section>
      <p className="mt-sm text-xs text-on-surface-variant">Available quantity is on hand minus active, unexpired reservations. POS and sales order checkout are not blocked by manual reservations yet.</p>
    </main>
  );
}

function ReservationAction({ id, status, label }: { id: string; status: "released" | "fulfilled"; label: string }) {
  return <form action={updateReservationStatus}><input type="hidden" name="reservation_id" value={id} /><input type="hidden" name="status" value={status} /><button className="font-medium text-primary hover:underline">{label}</button></form>;
}
