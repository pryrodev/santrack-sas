import Link from "next/link";
import { Icon } from "@/components/Icon";
import { getActiveOrg, hasWorkspaceFeature } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { getProductsWithStock, getCustomers } from "@/lib/data";
import { getActiveAccounts } from "@/lib/accounts/data";
import { canSettlePayments } from "@/lib/rbac";
import { PosTerminal, type CatalogItem } from "./PosTerminal";
import { getPlatformContext } from "@/lib/admin/data";

export const metadata = { title: "Point of Sale — SANTRACK" };

export default async function PosPage() {
  const [org, platformContext] = await Promise.all([getActiveOrg(), getPlatformContext()]);

  if (org && !org.active && !platformContext.isPlatformSuperAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-md">
        <div className="max-w-md w-full text-center bg-surface border border-outline-variant rounded-xl p-xl shadow-xs">
          <div className="w-16 h-16 rounded-full bg-error-container/30 text-error flex items-center justify-center mx-auto mb-lg">
            <Icon name="block" size={32} />
          </div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface mb-sm">Workspace suspended</h1>
          <p className="font-body-md text-body-md text-on-surface-variant">
            Sales are paused for <span className="font-semibold text-on-surface">{org.orgName}</span>. Contact your
            platform administrator to restore access.
          </p>
        </div>
      </div>
    );
  }

  const [products, accounts, customers] = org
    ? await Promise.all([getProductsWithStock(org.orgId), getActiveAccounts(org.orgId), getCustomers(org.orgId)])
    : [[], [], []];
  const conversionEnabled = org ? hasWorkspaceFeature(org, "inventory_management", "unit_conversions") : false;
  const supabase = org && conversionEnabled ? await createClient() : null;
  const { data: conversions } = supabase
    ? await supabase.from("product_unit_conversions").select("id, product_id, name, code, base_units_per_pack").eq("organization_id", org!.orgId).eq("is_active", true)
    : { data: [] };
  const baseCatalog: CatalogItem[] = products.map((p) => ({
    id: p.id,
    productId: p.id,
    baseUnitsPerSale: 1,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    category: p.category,
    price: p.price,
    status: p.status,
    imageUrl: p.imageUrl,
    available: p.qty,
  }));
  const productById = new Map(products.map((product) => [product.id, product]));
  const packCatalog: CatalogItem[] = (conversions ?? []).flatMap((conversion) => {
    const product = productById.get(conversion.product_id);
    if (!product) return [];
    const factor = conversion.base_units_per_pack;
    return [{
      id: `${product.id}::${conversion.id}`,
      productId: product.id,
      baseUnitsPerSale: factor,
      name: `${product.name} · ${conversion.name}`,
      sku: `${product.sku}-${conversion.code}`,
      barcode: null,
      category: product.category,
      price: product.price * factor,
      status: Math.floor(product.qty / factor) <= 0 ? "out" as const : Math.floor(product.qty / factor) <= 3 ? "low" as const : "in" as const,
      imageUrl: product.imageUrl,
      available: Math.floor(product.qty / factor),
    }];
  });
  const catalog = [...baseCatalog, ...packCatalog];
  const canPay = org ? canSettlePayments(org.role) : false;

  return (
    <div className="bg-background text-on-background h-[100dvh] flex flex-col overflow-hidden">
      {/* Top nav */}
      <nav className="sticky top-0 z-40 w-full bg-surface/90 backdrop-blur-md border-b border-outline-variant shadow-xs flex justify-between items-center h-16 px-gutter shrink-0">
        <div className="flex items-center gap-gutter">
          <Link href="/dashboard" className="text-headline-lg font-headline-lg font-bold text-primary">
            SANTRACK
          </Link>
          <div className="hidden md:flex gap-md font-label-md text-label-md text-on-surface-variant">
            <Link href="/dashboard" className="hover:text-primary transition-colors">Workspace</Link>
            <span className="text-primary font-semibold">Sales</span>
          </div>
        </div>
        <div className="flex items-center gap-sm">
          <Link href="/orders" className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant px-md py-xs font-label-md text-label-md text-on-surface transition-colors hover:bg-surface-container-low">
            <Icon name="receipt_long" size={16} /> Orders
          </Link>
          <Link href="/dashboard" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-md py-xs font-label-md text-label-md text-on-primary transition-opacity hover:opacity-90">
            Exit POS
          </Link>
        </div>
      </nav>

      <PosTerminal
        catalog={catalog}
        currency={org?.currency ?? "USD"}
        taxRate={org?.taxRate ?? 0}
        accounts={accounts}
        customers={customers.map((c) => ({ id: c.id, name: c.name }))}
        canPay={canPay}
      />
    </div>
  );
}
