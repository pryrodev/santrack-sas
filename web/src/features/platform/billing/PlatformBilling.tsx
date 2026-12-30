"use client";

import { useMemo, useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
import Link from "next/link";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { CreditCard, ReceiptText } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Badge } from "@/components/reui/badge";
import { StatusBadge } from "@/components/StatusBadge";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import { createBillingPlan, updateBillingPlan, updatePlatformSubscription } from "@/lib/admin/actions";
import type { PlatformBillingPlan, PlatformSubscriptionRow } from "@/lib/admin/data";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function formatAmount(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function CreateBillingPlanDialog() {
  return (
    <CrudDialog
      triggerLabel="Create plan"
      triggerIcon="add"
      title="Create billing plan"
      description="Prices and limits are stored for manual subscription tracking. No payment is collected here."
      submitLabel="Save plan"
      action={createBillingPlan}
      triggerClassName="gap-2"
    >
      <div>
        <label className={labelCls}>Plan name <span className="text-error">*</span></label>
        <input name="name" required minLength={2} className={fieldCls} placeholder="Business" />
      </div>
      <div>
        <label className={labelCls}>Description</label>
        <textarea name="description" rows={2} className={fieldCls} placeholder="What this plan includes" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Currency</label>
          <input name="currency" required maxLength={3} defaultValue="USD" className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Monthly price</label>
          <input name="monthly_price" type="number" min="0" step="0.01" defaultValue="0" className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Annual price</label>
          <input name="annual_price" type="number" min="0" step="0.01" defaultValue="0" className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Included users</label>
          <input name="included_users" type="number" min="1" step="1" className={fieldCls} placeholder="No limit" />
        </div>
        <div>
          <label className={labelCls}>Included products</label>
          <input name="included_products" type="number" min="1" step="1" className={fieldCls} placeholder="No limit" />
        </div>
      </div>
    </CrudDialog>
  );
}

function EditBillingPlanDialog({ plan }: { plan: PlatformBillingPlan }) {
  return (
    <CrudDialog
      triggerLabel="Edit"
      triggerIcon="edit"
      title={`Edit ${plan.name} plan`}
      submitLabel="Save plan"
      action={updateBillingPlan}
      triggerClassName="h-8 px-2"
    >
      <input type="hidden" name="plan_id" value={plan.id} />
      <div>
        <label className={labelCls}>Plan name <span className="text-error">*</span></label>
        <input name="name" required minLength={2} defaultValue={plan.name} className={fieldCls} />
      </div>
      <div>
        <label className={labelCls}>Description</label>
        <textarea name="description" rows={2} defaultValue={plan.description} className={fieldCls} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Currency</label>
          <input name="currency" required maxLength={3} defaultValue={plan.currency} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Monthly price</label>
          <input name="monthly_price" type="number" min="0" step="0.01" defaultValue={plan.monthlyPrice} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Annual price</label>
          <input name="annual_price" type="number" min="0" step="0.01" defaultValue={plan.annualPrice} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Included users</label>
          <input name="included_users" type="number" min="1" step="1" defaultValue={plan.includedUsers ?? ""} className={fieldCls} placeholder="No limit" />
        </div>
        <div>
          <label className={labelCls}>Included products</label>
          <input name="included_products" type="number" min="1" step="1" defaultValue={plan.includedProducts ?? ""} className={fieldCls} placeholder="No limit" />
        </div>
        <div>
          <label className={labelCls}>Availability</label>
          <Select name="active" defaultValue={String(plan.active)}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="true">Active</SelectItem>
              <SelectItem value="false">Archived</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </CrudDialog>
  );
}

function ManageSubscriptionDialog({ row, plans }: { row: PlatformSubscriptionRow; plans: PlatformBillingPlan[] }) {
  return (
    <CrudDialog
      triggerLabel="Manage"
      triggerIcon="edit"
      title={`Manage ${row.company} billing`}
      description="This updates the platform record only. It does not charge the company or change product access limits."
      submitLabel="Save subscription"
      action={updatePlatformSubscription}
      triggerClassName="h-8 px-3"
    >
      <input type="hidden" name="organization_id" value={row.organizationId} />
      <div>
        <label className={labelCls}>Plan</label>
        <Select name="plan_id" defaultValue={row.planId ?? "none"}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No plan assigned</SelectItem>
            {plans.filter((plan) => plan.active || plan.id === row.planId).map((plan) => (
              <SelectItem key={plan.id} value={plan.id}>{plan.name}{plan.active ? "" : " Â· Archived"} Â· {plan.currency}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Status</label>
          <Select name="status" defaultValue={row.status} required>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="unconfigured">Unconfigured</SelectItem>
              <SelectItem value="trialing">Trialing</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="past_due">Past due</SelectItem>
              <SelectItem value="canceled">Canceled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className={labelCls}>Billing interval</label>
          <Select name="billing_interval" defaultValue={row.billingInterval} required>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="annual">Annual</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className={labelCls}>Current period ends</label>
          <input name="current_period_end" type="date" defaultValue={row.periodEnd?.slice(0, 10) ?? ""} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Trial ends</label>
          <input name="trial_ends_at" type="date" defaultValue={row.trialEndsAt?.slice(0, 10) ?? ""} className={fieldCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Internal billing notes</label>
        <textarea name="internal_notes" rows={3} defaultValue={row.internalNotes} className={fieldCls} />
      </div>
    </CrudDialog>
  );
}

export function PlatformBilling({
  plans,
  subscriptions,
  canManage,
}: {
  plans: PlatformBillingPlan[];
  subscriptions: PlatformSubscriptionRow[];
  canManage: boolean;
}) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformSubscriptionRow>[]>(() => [
    {
      accessorKey: "company",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Company" />,
      cell: ({ row }) => (
        <Button nativeButton={false} render={<Link href={`/platform/companies?companyId=${encodeURIComponent(row.original.organizationId)}`} />} variant="link" className="h-auto p-0 font-medium">
          {row.original.company}
        </Button>
      ),
    },
    {
      accessorKey: "planName",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Plan" />,
      cell: ({ row }) => row.original.planName ?? "No plan assigned",
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Status" />,
      cell: ({ row }) => {
        const tones = {
          unconfigured: "neutral",
          trialing: "info",
          active: "success",
          past_due: "warning",
          canceled: "danger",
        } as const;
        return <StatusBadge tone={tones[row.original.status]} className="capitalize">{row.original.status.replaceAll("_", " ")}</StatusBadge>;
      },
    },
    {
      accessorKey: "billingInterval",
      header: "Interval",
      cell: ({ row }) => row.original.billingInterval,
    },
    {
      id: "recurringPrice",
      accessorFn: (subscription) => subscription.planPrice,
      header: "Listed price",
      cell: ({ row }) => row.original.planPrice === null || !row.original.planCurrency
        ? "â€”"
        : `${formatAmount(row.original.planPrice, row.original.planCurrency)} / ${row.original.billingInterval === "annual" ? "year" : "month"}`,
    },
    {
      accessorKey: "trialEndsAt",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Trial ends" />,
      cell: ({ row }) => row.original.trialEndsAt ? new Date(row.original.trialEndsAt).toLocaleDateString() : "â€”",
    },
    {
      accessorKey: "periodEnd",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Period ends" />,
      cell: ({ row }) => row.original.periodEnd ? new Date(row.original.periodEnd).toLocaleDateString() : "â€”",
    },
    ...(canManage ? [{
      id: "manage",
      header: "",
      enableSorting: false,
      cell: ({ row }: { row: { original: PlatformSubscriptionRow } }) => <ManageSubscriptionDialog row={row.original} plans={plans} />,
    } satisfies ColumnDef<DataGridFeatures, PlatformSubscriptionRow>] : []),
  ], [canManage, plans]);

  const table = useTable({
    features: dataGridFeatures,
    data: subscriptions,
    columns,
    state: { pagination },
    onPaginationChange: setPagination,
    getRowId: (subscription) => subscription.organizationId,
  });
  const activePlans = plans.filter((plan) => plan.active);

  return (
    <Tabs.Root defaultValue="plans" className="flex flex-col gap-5">
      <Tabs.List aria-label="Billing sections" className="flex w-fit items-center gap-1 rounded-lg bg-surface-container-low p-1">
        <Tabs.Tab value="plans" className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-white hover:text-on-surface data-active:bg-white data-active:text-primary data-active:shadow-xs">
          Plans <Badge variant="outline">{plans.length}</Badge>
        </Tabs.Tab>
        <Tabs.Tab value="subscriptions" className="inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-white hover:text-on-surface data-active:bg-white data-active:text-primary data-active:shadow-xs">
          Subscriptions <Badge variant="outline">{subscriptions.length}</Badge>
        </Tabs.Tab>
      </Tabs.List>

      <Tabs.Panel value="plans" className="min-w-0 outline-none">
        <Frame variant="ghost" spacing="sm">
          <FramePanel>
            <FrameHeader className="flex-row items-center justify-between gap-3">
              <div>
                <FrameTitle>Plan catalog</FrameTitle>
                <FrameDescription>Reusable pricing and limits for company subscriptions.</FrameDescription>
              </div>
              {canManage ? <CreateBillingPlanDialog /> : null}
            </FrameHeader>
            {plans.length ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {plans.map((plan) => (
                  <Card key={plan.id} size="sm">
                    <CardHeader>
                      <CardTitle>{plan.name}</CardTitle>
                      <CardAction className="flex items-center gap-2">
                        <StatusBadge tone={plan.active ? "success" : "neutral"}>{plan.active ? "Active" : "Archived"}</StatusBadge>
                        {canManage ? <EditBillingPlanDialog plan={plan} /> : null}
                      </CardAction>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      {plan.description ? <p className="text-muted-foreground">{plan.description}</p> : null}
                      <p className="font-medium">{formatAmount(plan.monthlyPrice, plan.currency)} / month</p>
                      <p className="text-muted-foreground">{formatAmount(plan.annualPrice, plan.currency)} / year</p>
                      <p className="text-xs text-muted-foreground">
                        {plan.includedUsers ?? "Unlimited"} users · {plan.includedProducts ?? "Unlimited"} products
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<CreditCard />}
                message="No plans yet. Create a plan to define the pricing and limits available to companies."
                action={canManage ? <CreateBillingPlanDialog /> : undefined}
              />
            )}
          </FramePanel>
        </Frame>
      </Tabs.Panel>

      <Tabs.Panel value="subscriptions" className="min-w-0 outline-none">
        <div className="flex flex-col gap-4">
          <SharedDataTable
            table={table}
            title="Company subscriptions"
            description="Plan assignments and subscription status by company."
            recordCount={subscriptions.length}
            emptyMessage={<EmptyState icon={<ReceiptText />} message="No company subscriptions have been configured yet." />}
            minTableWidth="min-w-[760px]"
          />
          {canManage && !activePlans.length ? <p className="text-sm text-muted-foreground">Create an active plan before assigning a company subscription.</p> : null}
        </div>
      </Tabs.Panel>
    </Tabs.Root>
  );}
