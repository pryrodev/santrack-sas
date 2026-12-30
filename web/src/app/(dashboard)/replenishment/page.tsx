import Link from "next/link";
import { Icon } from "@/components/Icon";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { requireRole } from "@/lib/rbac";
import { getProductsWithStock } from "@/lib/data";

export const metadata = { title: "Replenishment Planning — SANTRACK" };

export default async function ReplenishmentPage() {
  await requireRole(["owner", "admin", "manager"]);
  const org = await getActiveOrg();
  if (!org) return <div className="p-xl text-center text-on-surface-variant">Sign in to view replenishment recommendations.</div>;
  if (!hasWorkspaceFeature(org, "inventory_management", "replenishment_planning")) {
    return <div className="p-xl text-center text-on-surface-variant">Replenishment planning is not enabled for this workspace.</div>;
  }

  const products = await getProductsWithStock(org.orgId);
  const recommendations = products
    .filter((product) => product.reorderPoint > 0 && product.qty <= product.reorderPoint)
    .map((product) => ({
      ...product,
      target: Math.max(product.reorderPoint * 2, product.minStock * 3, product.reorderPoint + 1),
      suggested: Math.max(0, Math.max(product.reorderPoint * 2, product.minStock * 3, product.reorderPoint + 1) - product.qty),
    }))
    .sort((a, b) => a.qty - b.qty);

  return (
    <main className="mx-auto w-full max-w-container-max p-md md:p-gutter">
      <header className="mb-lg flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Replenishment Planning</h1>
          <p className="mt-xs font-body-md text-body-md text-on-surface-variant">Products at or below their reorder point, with a suggested quantity to restore the configured target.</p>
        </div>
        <Link href="/products" className="inline-flex items-center justify-center gap-xs rounded-lg border border-outline-variant px-md py-sm font-label-md text-label-md text-on-surface hover:bg-surface-container">
          <Icon name="inventory_2" size={18} /> Edit reorder points
        </Link>
      </header>

      <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
        {!recommendations.length ? (
          <div className="p-xl text-center">
            <Icon name="check_circle" size={32} className="mx-auto mb-sm text-primary" />
            <h2 className="font-headline-lg text-headline-lg text-on-surface">No products need replenishment</h2>
            <p className="mt-xs font-body-sm text-body-sm text-on-surface-variant">Set a reorder point on a product to include it in this list.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-container-low text-on-surface-variant"><tr><th className="p-md">Product</th><th className="p-md">On hand</th><th className="p-md">Reorder point</th><th className="p-md">Suggested target</th><th className="p-md">Suggested order</th><th className="p-md">Action</th></tr></thead>
              <tbody className="divide-y divide-outline-variant/60">
                {recommendations.map((product) => (
                  <tr key={product.id}>
                    <td className="p-md"><Link href={`/products/${product.id}/edit`} className="font-medium text-primary hover:underline">{product.name}</Link><span className="ml-2 text-xs text-on-surface-variant">{product.sku}</span></td>
                    <td className="p-md tabular-nums">{product.qty.toLocaleString()}</td>
                    <td className="p-md tabular-nums">{product.reorderPoint.toLocaleString()}</td>
                    <td className="p-md tabular-nums">{product.target.toLocaleString()}</td>
                    <td className="p-md font-semibold tabular-nums">{product.suggested.toLocaleString()}</td>
                    <td className="p-md"><Link href={`/products/${product.id}/edit`} className="font-medium text-primary hover:underline">Review product</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="mt-sm text-xs text-on-surface-variant">Recommendations use current total stock and the product reorder point. Supplier lead times and demand forecasting are not included yet.</p>
    </main>
  );
}
