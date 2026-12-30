import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StatCards, type StatCardData } from "@/components/StatCards";
import { ReceiveStockDialog } from "../ReceiveStockDialog";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { getProductOptions, getWarehouseOptions, getSupplierOptions, money } from "@/lib/data";
import { getPurchasingOverview, STATUS_META } from "@/lib/purchasing/data";

export const metadata = { title: "Goods Receiving — SANTRACK" };

export default async function ReceivingPage() {
  const org = await getActiveOrg();
  const currency = org?.currency ?? "USD";
  if (!org) return <div className="p-xl text-center text-on-surface-variant">Sign in to receive goods.</div>;

  const [o, products, warehouses, suppliers] = await Promise.all([
    getPurchasingOverview(org.orgId),
    getProductOptions(org.orgId),
    getWarehouseOptions(org.orgId),
    getSupplierOptions(org.orgId),
  ]);
  const trackBatches = hasWorkspaceFeature(org, "inventory_management", "batch_lot_tracking");
  const trackExpiry = hasWorkspaceFeature(org, "inventory_management", "expiry_tracking");
  const trackQuality = hasWorkspaceFeature(org, "inventory_management", "quality_control");
  const trackSerials = hasWorkspaceFeature(org, "inventory_management", "serial_tracking");
  const trackUnitConversions = hasWorkspaceFeature(org, "inventory_management", "unit_conversions");
  const supabase = await createClient();
  const { data: batches } = trackBatches || trackExpiry
    ? await supabase.from("inventory_batches")
        .select("id, batch_number, expiry_date, quantity_received, remaining_quantity, received_at, products(name, sku), warehouses(name)")
        .eq("organization_id", org.orgId)
        .order("received_at", { ascending: false })
        .limit(100)
    : { data: [] };
  const { data: conversionRows } = trackUnitConversions
    ? await supabase.from("product_unit_conversions")
        .select("id, product_id, name, code, base_units_per_pack")
        .eq("organization_id", org.orgId)
        .eq("is_active", true)
        .order("name")
    : { data: [] };
  const openPOs = o.pos.filter((p) => ["draft", "pending", "overdue", "partial"].includes(p.status));
  const statCards: StatCardData[] = [
    { id: "received-today", label: "Received Today", value: o.kpis.receivedToday.toLocaleString(), description: "units", icon: <Icon name="inventory" size={18} />, tone: "positive" },
    { id: "open-pos", label: "Open POs", value: openPOs.length.toLocaleString(), icon: <Icon name="pending" size={18} />, tone: openPOs.length ? "warning" : "positive" },
    { id: "awaiting-value", label: "Awaiting Value", value: money(openPOs.reduce((s, p) => s + p.total, 0), currency), icon: <Icon name="account_balance_wallet" size={18} />, tone: "neutral" },
    { id: "receiving-events", label: "Receiving Events", value: o.receivingActivities.length.toLocaleString(), description: "recent", icon: <Icon name="local_shipping" size={18} />, tone: "neutral" },
  ];

  return (
    <main className="flex-1 p-md md:p-lg max-w-container-max mx-auto w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-md mb-lg">
        <div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Goods Receiving</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-xs">Receive stock against purchase orders — inventory updates automatically.</p>
        </div>
        <ReceiveStockDialog products={products} warehouses={warehouses} suppliers={suppliers} trackBatches={trackBatches} trackExpiry={trackExpiry} trackQuality={trackQuality} trackSerials={trackSerials} unitConversions={(conversionRows ?? []).map((conversion) => ({ id: conversion.id, productId: conversion.product_id, name: conversion.name, code: conversion.code, factor: conversion.base_units_per_pack }))} />
      </div>

      <div className="mb-lg">
        <StatCards items={statCards} orientation="horizontal" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
        {/* Open POs to receive */}
        <div className="lg:col-span-2 bg-surface border border-outline-variant rounded-xl shadow-xs overflow-hidden">
          <div className="p-md border-b border-outline-variant bg-surface-container-lowest"><h3 className="font-headline-lg text-headline-lg text-on-surface">Awaiting Receipt</h3></div>
          {openPOs.length === 0 ? (
            <div className="p-xl text-center text-on-surface-variant"><Icon name="check_circle" size={28} className="text-primary mx-auto mb-2" />Nothing awaiting receipt — all caught up.</div>
          ) : (
            <div className="divide-y divide-outline-variant/60">
              {openPOs.map((p) => (
                <div key={p.id} className="flex items-center gap-3 p-md hover:bg-surface-container-low transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-tertiary-container/20 text-tertiary flex items-center justify-center shrink-0"><Icon name="local_shipping" /></div>
                  <div className="flex-1 min-w-0">
                    <Link href={`/purchases/orders/${p.id}`} className="font-mono text-xs text-primary hover:underline">{p.poNumber}</Link>
                    <p className="font-body-sm text-body-sm text-on-surface truncate">{p.supplier} → {p.warehouse}</p>
                  </div>
                  <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${STATUS_META[p.status]?.cls ?? ""}`}>{STATUS_META[p.status]?.label ?? p.status}</span>
                  <span className="font-body-sm text-body-sm font-semibold tabular-nums shrink-0">{money(p.total, currency)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent receiving */}
        <div className="bg-surface border border-outline-variant rounded-xl shadow-xs overflow-hidden">
          <div className="p-md border-b border-outline-variant bg-surface-container-lowest"><h3 className="font-headline-lg text-headline-lg text-on-surface">Recent Receipts</h3></div>
          <div className="divide-y divide-outline-variant/60">
            {o.receivingActivities.length === 0 ? (
              <p className="p-lg text-center text-on-surface-variant font-body-sm text-body-sm">No receipts yet.</p>
            ) : (
              o.receivingActivities.map((a) => (
                <div key={a.id} className="flex items-center gap-3 p-3">
                  <div className="w-8 h-8 rounded-lg bg-primary-container/20 text-primary flex items-center justify-center shrink-0"><Icon name="login" size={16} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-body-sm text-body-sm text-on-surface truncate">{a.product}</p>
                    <p className="font-label-md text-label-md text-on-surface-variant">{a.warehouse} · {a.date}</p>
                  </div>
                  <span className="font-body-sm text-body-sm font-semibold text-primary shrink-0">+{a.qty}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {(trackBatches || trackExpiry) ? (
        <section className="mt-lg overflow-hidden rounded-xl border border-outline-variant bg-surface">
          <div className="border-b border-outline-variant p-md">
            <h2 className="font-headline-lg text-headline-lg text-on-surface">Received batches</h2>
            <p className="mt-xs font-body-sm text-body-sm text-on-surface-variant">Receipt history with supplier lot details. Quantities shown are received quantities, not remaining stock by batch.</p>
          </div>
          {!batches?.length ? (
            <p className="p-lg text-center font-body-sm text-body-sm text-on-surface-variant">No tracked receipts yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
            <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-sm">Product</th><th className="p-sm">Batch / lot</th><th className="p-sm">Warehouse</th><th className="p-sm">Qty received</th><th className="p-sm">Remaining</th><th className="p-sm">Expiry / best-before</th><th className="p-sm">Received</th></tr></thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {batches.map((batch) => {
                    const product = Array.isArray(batch.products) ? batch.products[0] : batch.products;
                    const warehouse = Array.isArray(batch.warehouses) ? batch.warehouses[0] : batch.warehouses;
                    const expired = batch.expiry_date && batch.expiry_date < new Date().toISOString().slice(0, 10);
                    return <tr key={batch.id}>
                      <td className="p-sm"><span className="font-medium">{product?.name ?? "Product"}</span><span className="ml-2 text-xs text-on-surface-variant">{product?.sku ?? ""}</span></td>
                      <td className="p-sm font-mono">{batch.batch_number}</td><td className="p-sm">{warehouse?.name ?? "Warehouse"}</td>
                      <td className="p-sm tabular-nums">{batch.quantity_received.toLocaleString()}</td><td className="p-sm tabular-nums">{batch.remaining_quantity.toLocaleString()}</td>
                      <td className={`p-sm ${expired ? "font-medium text-error" : ""}`}>{batch.expiry_date ?? "—"}{expired ? " · expired" : ""}</td>
                      <td className="p-sm">{new Date(batch.received_at).toLocaleDateString()}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </main>
  );
}
