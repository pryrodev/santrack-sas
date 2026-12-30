import Link from "next/link";
import { Building2, Boxes, CircleDollarSign, LifeBuoy, ShieldCheck } from "lucide-react";
import { StatCards, type StatCardData } from "@/components/StatCards";
import { EmptyState } from "@/components/EmptyState";
import { StatusBadge } from "@/components/StatusBadge";
import { getCompanySummary, getPlatformBillingData, getPlatformContext, getPlatformModuleData, getPlatformSupportQueue } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Overview â€” SANTRACK" };

export default async function PlatformPage() {
  const context = await getPlatformContext();
  const canReadCompanies = hasPlatformPermission(context.roles, "companies.read", context.permissions);
  const canReadBilling = hasPlatformPermission(context.roles, "billing.read", context.permissions);
  const canReadModules = hasPlatformPermission(context.roles, "modules.read", context.permissions);
  const canReadSupport = hasPlatformPermission(context.roles, "support.read", context.permissions);
  const [companies, billing, modules, tickets] = await Promise.all([
    canReadCompanies ? getCompanySummary() : Promise.resolve({ total: 0, active: 0, totalUsers: 0 }),
    canReadBilling ? getPlatformBillingData() : Promise.resolve({ plans: [], subscriptions: [] }),
    canReadModules ? getPlatformModuleData() : Promise.resolve({ modules: [], companies: [] }),
    canReadSupport ? getPlatformSupportQueue() : Promise.resolve([]),
  ]);

  const activeSubscriptions = billing.subscriptions.filter((sub) => ["active", "trialing"].includes(sub.status)).length;
  const openTickets = tickets.filter((ticket) => ticket.status !== "closed").length;
  const stats: StatCardData[] = [];
  if (canReadCompanies) stats.push({ id: "companies", label: "Companies", value: companies.total.toLocaleString(), description: `${companies.active} active workspaces Â· ${companies.totalUsers} users`, icon: <Building2 aria-hidden="true" className="size-5" /> });
  if (canReadBilling) stats.push({ id: "subscriptions", label: "Subscriptions", value: activeSubscriptions.toLocaleString(), description: `${billing.subscriptions.length} configured records`, icon: <CircleDollarSign aria-hidden="true" className="size-5" />, tone: "positive" });
  if (canReadModules) stats.push({ id: "modules", label: "Business modules", value: modules.modules.filter((module) => module.available).length.toLocaleString(), description: `Available across ${modules.companies.length} workspaces`, icon: <Boxes aria-hidden="true" className="size-5" /> });
  if (canReadSupport) stats.push({ id: "support", label: "Open support", value: openTickets.toLocaleString(), description: `${tickets.length} tickets in queue`, icon: <LifeBuoy aria-hidden="true" className="size-5" />, tone: openTickets ? "warning" : "positive" });

  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-6 bg-card p-md md:p-lg">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Overview</h1>
          <p className="text-sm text-muted-foreground">Monitor companies, subscriptions, modules, and support across SANTRACK.</p>
        </div>
      </header>

      <StatCards items={stats} orientation="horizontal" />

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        {canReadModules ? (
          <section className="min-w-0 rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold tracking-tight">Module adoption</h2>
              <Link href="/platform/modules" className="text-sm font-medium text-primary hover:underline">View modules</Link>
            </div>
            <ul className="flex flex-col gap-2">
              {modules.modules.filter((module) => module.available).slice(0, 6).map((module) => {
                const assigned = modules.companies.filter((company) => company.enabledModules.includes(module.key)).length;
                return <li key={module.key} className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0"><span className="truncate text-sm">{module.name}</span><span className="shrink-0 text-sm tabular-nums text-muted-foreground">{assigned} / {modules.companies.length}</span></li>;
              })}
            </ul>
          </section>
        ) : null}
        {canReadSupport ? (
          <section className="min-w-0 rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold tracking-tight">Support queue</h2>
              <Link href="/platform/support" className="text-sm font-medium text-primary hover:underline">Open queue</Link>
            </div>
            {openTickets ? (
              <ul className="flex flex-col gap-2">{tickets.filter((ticket) => ticket.status !== "closed").slice(0, 5).map((ticket) => <li key={ticket.id} className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0"><div className="min-w-0"><p className="truncate text-sm font-medium">{ticket.subject}</p><p className="truncate text-xs text-muted-foreground">{ticket.company}</p></div><StatusBadge tone={ticket.priority === "urgent" || ticket.priority === "high" ? "warning" : "neutral"}>{ticket.priority}</StatusBadge></li>)}</ul>
            ) : (
              <EmptyState
                icon={<LifeBuoy />}
                message="No open tickets. New requests will appear here."
                className="min-h-48 border-0 p-4"
              />
            )}
          </section>
        ) : null}
        {!canReadModules && !canReadSupport ? (
          <section className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
            <div className="flex items-center gap-3"><ShieldCheck aria-hidden="true" className="size-5 text-primary" /><p className="text-sm text-muted-foreground">Your platform role can view the overview metrics assigned to it.</p></div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
