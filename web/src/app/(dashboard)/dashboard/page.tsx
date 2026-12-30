import Link from "next/link";
import { redirect } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Icon } from "@/components/Icon";
import { StatCards } from "@/components/StatCards";
import { Button } from "@/components/ui/button";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { InventoryDonut } from "@/components/charts/InventoryDonut";
import { getActiveOrg } from "@/lib/org";
import { getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";
import {
  getDashboardMetrics,
  getTodaySales,
  getDashboardCharts,
  getProductsWithStock,
  money,
  compactMoney,
  type ChartData,
} from "@/lib/data";

export const metadata = { title: "Executive Dashboard — SANTRACK" };

const EMPTY_CHARTS: ChartData = {
  revenue: { labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], values: [0, 0, 0, 0, 0, 0, 0] },
  inventory: [],
  totalUnits: 0,
};

export default async function DashboardPage() {
  const [platformContext, org] = await Promise.all([getPlatformContext(), getActiveOrg()]);
  if (hasPlatformPermission(platformContext.roles, "overview.read", platformContext.permissions)) redirect("/platform");
  const products = org ? getProductsWithStock(org.orgId) : Promise.resolve([]);
  const [metrics, todaySales, charts] = org
    ? await Promise.all([
        getDashboardMetrics(org.orgId, products),
        getTodaySales(org.orgId),
        getDashboardCharts(org.orgId, products),
      ])
    : [
        {
        productCount: 0,
        customerCount: 0,
        lowStockCount: 0,
        inventoryValue: 0,
        netProfit: 0,
        lowStockItems: [],
        topProducts: [],
        },
        { total: 0, count: 0 },
        EMPTY_CHARTS,
      ];
  const currency = org?.currency ?? "USD";
  const today = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <main className="flex-1 bg-card p-md md:p-gutter max-w-container-max mx-auto w-full">
      {/* Page header */}
      <div className="flex justify-between items-end mb-lg">
        <div>
          <h2 className="font-headline-xl text-headline-xl text-on-background">
            Executive Overview
          </h2>
          <p className="font-body-md text-body-md text-on-surface-variant mt-xs">
            {org ? `${org.orgName} · ` : ""}Live metrics for {today}
          </p>
        </div>
        <div className="hidden sm:flex gap-sm">
          <button className="flex items-center gap-sm px-md py-sm border border-outline-variant rounded-md font-label-md text-label-md hover:bg-surface-container-low transition-colors">
            <Icon name="calendar_today" size={16} />
            Today
          </button>
          <button className="flex items-center gap-sm px-md py-sm bg-primary text-on-primary rounded-md font-label-md text-label-md hover:bg-on-primary-fixed-variant transition-colors shadow-xs">
            <Icon name="download" size={16} />
            Export
          </button>
        </div>
      </div>

      {/* KPI grid — live */}
      <StatCards
        className="mb-lg"
        title="Inventory Snapshot"
        description={`Generated ${today}${org ? ` from ${org.orgName}` : ""}.`}
        action={
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/reports" />}
          >
            <RefreshCw />
            Generate report
          </Button>
        }
        items={[
          {
            id: "today-sales",
            label: "Today’s Sales",
            value: compactMoney(todaySales.total, currency),
            description: `${todaySales.count} ${todaySales.count === 1 ? "order" : "orders"} today`,
            tone: "positive",
          },
          {
            id: "active-customers",
            label: "Active Customers",
            value: metrics.customerCount.toLocaleString(),
            description: "In your workspace",
            tone: "neutral",
          },
          {
            id: "low-stock",
            label: "Low Stock",
            value: metrics.lowStockCount.toLocaleString(),
            description: metrics.lowStockCount > 0 ? "Need reorder soon" : "All stock healthy",
            tone: metrics.lowStockCount > 0 ? "negative" : "positive",
          },
          {
            id: "inventory-value",
            label: "Inventory Value",
            value: compactMoney(metrics.inventoryValue, currency),
            description: "On hand at retail",
            tone: "positive",
          },
        ]}
      />

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-md mb-lg">
        <div className="glass-card rounded-xl p-md lg:col-span-2 flex flex-col">
          <div className="flex justify-between items-center mb-md">
            <h3 className="font-headline-lg text-headline-lg text-on-background">
              Revenue Trend
            </h3>
            <div className="flex gap-sm">
              <span className="font-label-md text-label-md px-sm py-xs bg-surface-container-low rounded-md text-on-surface-variant cursor-pointer hover:bg-surface-container-high">1W</span>
              <span className="font-label-md text-label-md px-sm py-xs bg-primary text-on-primary rounded-md cursor-pointer shadow-xs">1M</span>
              <span className="font-label-md text-label-md px-sm py-xs bg-surface-container-low rounded-md text-on-surface-variant cursor-pointer hover:bg-surface-container-high">1Y</span>
            </div>
          </div>
          <div className="flex-1 w-full min-h-[300px] relative">
            <RevenueChart labels={charts.revenue.labels} values={charts.revenue.values} />
          </div>
        </div>

        <div className="glass-card rounded-xl p-md flex flex-col">
          <div className="flex justify-between items-center mb-md">
            <h3 className="font-headline-lg text-headline-lg text-on-background">
              Inventory Distribution
            </h3>
            <button className="text-on-surface-variant">
              <Icon name="more_vert" />
            </button>
          </div>
          <div className="flex-1 w-full min-h-[250px] relative flex justify-center items-center">
            {charts.inventory.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-on-surface-variant gap-xs py-lg">
                <Icon name="donut_large" size={40} className="text-outline-variant" />
                <span className="font-body-sm text-body-sm">No stock to chart yet.</span>
              </div>
            ) : (
              <>
                <InventoryDonut
                  labels={charts.inventory.map((s) => s.label)}
                  values={charts.inventory.map((s) => s.units)}
                  colors={charts.inventory.map((s) => s.color)}
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none mt-4">
                  <span className="font-display-lg text-display-lg text-on-background text-gradient">
                    {compactUnits(charts.totalUnits)}
                  </span>
                  <span className="font-label-md text-label-md text-on-surface-variant">
                    Total Units
                  </span>
                </div>
              </>
            )}
          </div>
          {charts.inventory.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-sm font-label-md text-label-md">
              {charts.inventory.map((s) => (
                <LegendDot key={s.label} color={s.color} label={s.label} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lower bento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-md">
        {/* Low stock alerts — live */}
        <div className="glass-card rounded-xl p-md flex flex-col">
          <div className="flex justify-between items-center mb-md pb-sm border-b border-outline-variant">
            <h3 className="font-headline-lg text-headline-lg text-on-background flex items-center gap-sm">
              <Icon name="warning" className="text-error" />
              Low Stock Alerts
            </h3>
            <span className="bg-error-container text-on-error-container px-sm py-xs rounded-full font-label-md text-label-md">
              {metrics.lowStockCount} Critical
            </span>
          </div>
          <ul className="space-y-sm flex-1">
            {metrics.lowStockItems.length === 0 ? (
              <li className="flex flex-col items-center justify-center py-lg text-on-surface-variant gap-xs">
                <Icon name="check_circle" size={32} className="text-primary" />
                <span className="font-body-sm text-body-sm">All stock at healthy levels.</span>
              </li>
            ) : (
              metrics.lowStockItems.map((p) => (
                <LowStockRow
                  key={p.id}
                  name={p.name}
                  sku={`SKU: ${p.sku}`}
                  left={`${p.qty} left`}
                  leftClass={p.status === "out" ? "text-error" : "text-tertiary-container"}
                />
              ))
            )}
          </ul>
          <Link
            href="/products"
            className="w-full mt-md py-sm border border-outline-variant rounded-md font-label-md text-label-md text-on-surface-variant hover:bg-surface-container-low transition-colors text-center"
          >
            View All Inventory
          </Link>
        </div>

        {/* Top products — live */}
        <div className="glass-card rounded-xl p-md lg:col-span-2 flex flex-col">
          <div className="flex justify-between items-center mb-md pb-sm border-b border-outline-variant">
            <h3 className="font-headline-lg text-headline-lg text-on-background flex items-center gap-sm">
              <Icon name="emoji_events" className="text-primary" />
              Top Products by Stock Value
            </h3>
            <Link
              href="/products"
              className="text-on-surface-variant text-label-md font-label-md hover:text-primary flex items-center"
            >
              See Full Report
              <Icon name="chevron_right" size={16} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="font-label-md text-label-md text-on-surface-variant border-b border-outline-variant">
                  <th className="pb-sm font-medium">Product</th>
                  <th className="pb-sm font-medium">Category</th>
                  <th className="pb-sm font-medium text-right">Stock Value</th>
                  <th className="pb-sm font-medium text-right">On Hand</th>
                </tr>
              </thead>
              <tbody className="font-body-sm text-body-sm">
                {metrics.topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-lg text-center text-on-surface-variant">
                      No products yet.{" "}
                      <Link href="/products/new" className="text-primary hover:underline">
                        Add one →
                      </Link>
                    </td>
                  </tr>
                ) : (
                  metrics.topProducts.map((p, i) => (
                    <TopRow
                      key={p.id}
                      name={p.name}
                      category={p.category}
                      value={money(p.value, currency)}
                      qty={`${p.qty.toLocaleString()} units`}
                      last={i === metrics.topProducts.length - 1}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}

function compactUnits(n: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-xs">
      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </div>
  );
}

function LowStockRow({
  name,
  sku,
  left,
  leftClass,
}: {
  name: string;
  sku: string;
  left: string;
  leftClass: string;
}) {
  return (
    <li className="flex justify-between items-center p-sm hover:bg-surface-container-low rounded-md transition-colors cursor-pointer group">
      <div className="flex items-center gap-md">
        <div className="w-10 h-10 rounded-md bg-surface-container-high flex items-center justify-center text-on-surface-variant border border-outline-variant">
          <Icon name="inventory_2" />
        </div>
        <div>
          <div className="font-body-md text-body-md text-on-background font-semibold">{name}</div>
          <div className="font-label-md text-label-md text-on-surface-variant">{sku}</div>
        </div>
      </div>
      <div className="text-right">
        <div className={`font-body-md text-body-md font-bold ${leftClass}`}>{left}</div>
        <button className="opacity-0 group-hover:opacity-100 font-label-md text-label-md text-primary transition-opacity">
          Reorder
        </button>
      </div>
    </li>
  );
}

function TopRow({
  name,
  category,
  value,
  qty,
  last,
}: {
  name: string;
  category: string;
  value: string;
  qty: string;
  last?: boolean;
}) {
  return (
    <tr className={`${last ? "" : "border-b border-surface-container-highest"} hover:bg-surface-container-low transition-colors`}>
      <td className="py-3 font-semibold text-on-background flex items-center gap-sm">
        <div className="w-8 h-8 rounded-sm bg-surface-container-high border border-outline-variant flex items-center justify-center">
          <Icon name="inventory_2" size={18} />
        </div>
        {name}
      </td>
      <td className="py-3 text-on-surface-variant">{category}</td>
      <td className="py-3 text-right font-medium">{value}</td>
      <td className="py-3 text-right text-on-surface-variant flex items-center justify-end gap-xs">
        <Icon name="package_2" size={16} /> {qty}
      </td>
    </tr>
  );
}
