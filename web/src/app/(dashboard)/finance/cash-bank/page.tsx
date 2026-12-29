import { Icon } from "@/components/Icon";
import { StatCards, type StatCardData } from "@/components/StatCards";
import { getActiveOrg } from "@/lib/org";
import { money, compactMoney } from "@/lib/data";
import { loadFinance } from "@/lib/finance/data";
import { getAccountsWithBalance } from "@/lib/accounts/data";
import { AccountsPanel } from "./AccountsPanel";

export const metadata = { title: "Cash & Bank — SANTRACK" };

const CAN_MANAGE = ["owner", "admin", "manager", "accountant"];

export default async function CashBankPage() {
  const org = await getActiveOrg();
  const currency = org?.currency ?? "USD";
  if (!org) return <div className="p-xl text-center text-on-surface-variant">Sign in to view cash &amp; bank.</div>;

  const [accounts, raw] = await Promise.all([getAccountsWithBalance(org.orgId), loadFinance(org.orgId)]);
  const canManage = CAN_MANAGE.includes(org.role);

  const totalBalance = accounts.reduce((s, a) => s + a.balance, 0);
  const totalIn = accounts.reduce((s, a) => s + a.inflow, 0);
  const totalOut = accounts.reduce((s, a) => s + a.outflow, 0);
  const activeCount = accounts.filter((a) => a.isActive).length;
  const movements = raw ? raw.transactions.slice(0, 12) : [];
  const statCards: StatCardData[] = [
    { id: "total-balance", label: "Total Balance", value: compactMoney(totalBalance, currency), icon: <Icon name="account_balance_wallet" size={18} />, tone: totalBalance >= 0 ? "positive" : "negative" },
    { id: "accounts", label: "Accounts", value: accounts.length.toLocaleString(), description: `${activeCount} active`, icon: <Icon name="account_balance" size={18} />, tone: "neutral" },
    { id: "money-in", label: "Money In", value: compactMoney(totalIn, currency), icon: <Icon name="south_west" size={18} />, tone: "positive" },
    { id: "money-out", label: "Money Out", value: compactMoney(totalOut, currency), icon: <Icon name="north_east" size={18} />, tone: "warning" },
  ];

  return (
    <main className="flex-1 p-md md:p-lg max-w-container-max mx-auto w-full">
      <div className="mb-lg">
        <h1 className="font-headline-xl text-headline-xl text-on-surface">Cash &amp; Bank</h1>
        <p className="font-body-md text-body-md text-on-surface-variant mt-xs">
          Your bank and mobile-money accounts, with a live balance for each.
        </p>
      </div>

      <div className="mb-lg">
        <StatCards items={statCards} orientation="horizontal" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
        {/* Accounts */}
        <div className="lg:col-span-2">
          <AccountsPanel accounts={accounts} currency={currency} canManage={canManage} />
        </div>

        {/* Movements */}
        <div className="lg:col-span-1 bg-surface border border-outline-variant rounded-xl shadow-xs overflow-hidden h-fit">
          <div className="p-md border-b border-outline-variant bg-surface-container-lowest">
            <h3 className="font-headline-lg text-headline-lg text-on-surface">Recent Movements</h3>
          </div>
          <div className="divide-y divide-outline-variant/60">
            {movements.length === 0 ? (
              <p className="p-lg text-center text-on-surface-variant font-body-sm text-body-sm">No movements yet.</p>
            ) : (
              movements.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-sm p-md">
                  <div className="min-w-0">
                    <p className="font-body-sm text-body-sm text-on-surface truncate">{t.description ?? t.category ?? "—"}</p>
                    <p className="font-label-md text-label-md text-on-surface-variant">
                      {new Date(t.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </p>
                  </div>
                  <span className={`font-body-sm text-body-sm font-semibold tabular-nums whitespace-nowrap ${t.type === "income" ? "text-primary" : "text-error"}`}>
                    {t.type === "income" ? "+" : "−"}{money(t.amount, currency)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
