import Link from "next/link";
import { Icon } from "@/components/Icon";
import { money, getProductsWithStock } from "@/lib/data";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Inventory Valuation — SANTRACK" };

export default async function InventoryValuationPage() {
  await requireRole(["owner", "admin", "manager", "accountant"]);
  const org = await getActiveOrg();
  if (!org) return null;
  if (!hasWorkspaceFeature(org, "inventory_management", "inventory_valuation")) {
    return <main className="p-xl text-center text-on-surface-variant">Inventory valuation is not enabled for this workspace.</main>;
  }
  const [products, { data: layers }] = await Promise.all([
    getProductsWithStock(org.orgId),
    (await createClient()).from("inventory_cost_layers").select("product_id, quantity_remaining, unit_cost").eq("organization_id", org.orgId),
  ]);
  const rows = products.map((product) => {
    const productLayers = (layers ?? []).filter((layer) => layer.product_id === product.id);
    const layeredQuantity = productLayers.reduce((sum, layer) => sum + layer.quantity_remaining, 0);
    const layerValue = productLayers.reduce((sum, layer) => sum + layer.quantity_remaining * Number(layer.unit_cost), 0);
    const unlayeredQuantity = Math.max(0, product.qty - layeredQuantity);
    return { ...product, value: layerValue + unlayeredQuantity * product.costPrice };
  });
  const totalValue = rows.reduce((sum, row) => sum + row.value, 0);
  const stockedProducts = rows.filter((row) => row.qty > 0).length;

  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-lg">
      <header className="mb-lg">
        <h1 className="font-headline-xl text-headline-xl text-on-surface">Inventory Valuation</h1>
          <p className="mt-xs font-body-md text-body-md text-on-surface-variant">Remaining receipt cost layers, with current product cost for unlayered opening stock.</p>
      </header>
      <section className="mb-lg grid gap-md sm:grid-cols-2">
        <div className="rounded-xl border border-outline-variant bg-surface p-lg"><p className="text-sm text-on-surface-variant">Estimated on-hand value</p><p className="mt-xs text-3xl font-semibold tabular-nums text-on-surface">{money(totalValue, org.currency)}</p></div>
        <div className="rounded-xl border border-outline-variant bg-surface p-lg"><p className="text-sm text-on-surface-variant">Products with stock</p><p className="mt-xs text-3xl font-semibold tabular-nums text-on-surface">{stockedProducts.toLocaleString()}</p></div>
      </section>
      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        <div className="border-b border-outline-variant p-md"><h2 className="font-headline-lg text-headline-lg text-on-surface">By product</h2></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">On hand</th><th className="p-md">Current cost</th><th className="p-md">Estimated value</th></tr></thead>
          <tbody className="divide-y divide-outline-variant/60">{rows.map((row) => <tr key={row.id}>
            <td className="p-md"><Link href={`/products/${row.id}/edit`} className="font-medium text-primary hover:underline">{row.name}</Link><span className="ml-2 text-xs text-on-surface-variant">{row.sku}</span></td>
            <td className="p-md tabular-nums">{row.qty.toLocaleString()}</td><td className="p-md tabular-nums">{money(row.costPrice, org.currency)}</td><td className="p-md font-medium tabular-nums">{money(row.value, org.currency)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      <p className="mt-sm flex items-start gap-xs text-xs text-on-surface-variant"><Icon name="info" size={15} className="mt-px shrink-0" />Receipt cost layers are consumed FIFO when stock leaves. Opening stock without a receipt layer uses the product’s current cost. Finance journal entries are not posted here.</p>
    </main>
  );
}
