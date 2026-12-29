"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, Building2, Boxes, CircleHelp, CreditCard, UserRound } from "lucide-react";
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Icon } from "@/components/Icon";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { StatusBadge, type StatusTone } from "@/components/StatusBadge";
import { Frame, FramePanel, FrameTitle } from "@/components/reui/frame";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getCompanyDetail } from "../api/getCompanyDetail";
import { platformCompanyKeys } from "../queryKeys";
import { setCompanyActive } from "@/lib/admin/actions";

export function CompanyDetailSheet({
  companyId,
  canChangeStatus,
  onOpenChange,
}: {
  companyId: string | null;
  canChangeStatus: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const companyQuery = useQuery({
    queryKey: platformCompanyKeys.detail(companyId ?? ""),
    queryFn: () => getCompanyDetail(companyId!),
    enabled: Boolean(companyId),
  });
  const statusMutation = useMutation({
    mutationFn: async (active: boolean) => {
      const formData = new FormData();
      formData.set("org_id", companyId ?? "");
      formData.set("active", String(active));
      const result = await setCompanyActive(formData);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: platformCompanyKeys.detail(companyId ?? "") }),
        queryClient.invalidateQueries({ queryKey: platformCompanyKeys.lists() }),
      ]);
      toast.success("Company status updated");
    },
    onError: (error) => toast.error(error.message),
  });
  const company = companyQuery.data;

  return (
    <Dialog open={Boolean(companyId)} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        className="left-auto right-0 top-0 h-dvh max-h-dvh w-[min(48rem,100vw)] max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-none p-0 sm:rounded-none"
      >
        {companyQuery.isPending ? (
          <div className="flex min-h-0 flex-col overflow-y-auto" role="status" aria-label="Loading company details">
            <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-6 py-5 pr-14">
              <div className="grid min-w-0 flex-1 gap-2">
                <div className="flex items-center gap-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-5 w-16 rounded-full" /></div>
                <Skeleton className="h-4 w-64 max-w-full" />
              </div>
              <div className="flex gap-2"><Skeleton className="h-8 w-24" /><Skeleton className="h-8 w-20" /></div>
            </div>
            <div className="p-6">
              <Frame spacing="sm" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FramePanel>
                  <Skeleton className="h-4 w-28" />
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-9 w-full" />)}
                  </div>
                </FramePanel>
                <FramePanel>
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="mt-4 h-5 w-36" />
                  <Skeleton className="mt-2 h-4 w-48 max-w-full" />
                </FramePanel>
                <FramePanel>
                  <Skeleton className="h-4 w-24" />
                  <div className="mt-4 grid grid-cols-2 gap-4"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
                </FramePanel>
                <FramePanel>
                  <Skeleton className="h-4 w-28" />
                  <div className="mt-4 flex flex-wrap gap-2"><Skeleton className="h-6 w-20" /><Skeleton className="h-6 w-24" /><Skeleton className="h-6 w-16" /></div>
                </FramePanel>
                <FramePanel>
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="mt-4 h-4 w-44 max-w-full" />
                </FramePanel>
              </Frame>
            </div>
          </div>
        ) : companyQuery.isError ? (
          <div className="p-6">
            <DialogHeader className="mb-5">
              <DialogTitle>Company details</DialogTitle>
            </DialogHeader>
            <ErrorState
              title="Company details could not load"
              message={companyQuery.error.message}
              onRetry={() => void companyQuery.refetch()}
              retrying={companyQuery.isFetching}
            />
          </div>
        ) : !company ? (
          <div className="p-6"><EmptyState icon={<Building2 />} message="This company could not be found." /></div>
        ) : (
          <div className="flex min-h-0 flex-col">
            <header className="border-b border-border px-6 py-5 pr-14">
              <div className="flex min-w-0 items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="truncate text-lg font-semibold tracking-tight">{company.name}</DialogTitle>
                    <StatusBadge tone={company.active ? "success" : "danger"}>
                      {company.active ? "Active" : "Suspended"}
                    </StatusBadge>
                  </div>
                  <DialogDescription className="mt-1">
                    {company.currency} · Tax {company.taxRate}% · {company.timezone} · Created {company.createdAt}
                  </DialogDescription>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {canChangeStatus ? (
                    company.active ? (
                      <AlertDialogPrimitive.Root>
                        <AlertDialogPrimitive.Trigger
                          render={<Button size="sm" variant="destructive" disabled={statusMutation.isPending} />}
                        >
                          <Icon name="block" size={16} />
                          Suspend company
                        </AlertDialogPrimitive.Trigger>
                        <AlertDialogPrimitive.Portal>
                          <AlertDialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/20 backdrop-blur-xs" />
                          <AlertDialogPrimitive.Popup className="fixed top-1/2 left-1/2 z-50 grid w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-gray-200 bg-white p-5 text-sm text-on-surface shadow-lg outline-none">
                            <div className="grid gap-1">
                              <AlertDialogPrimitive.Title className="font-semibold tracking-tight">Suspend {company.name}?</AlertDialogPrimitive.Title>
                              <AlertDialogPrimitive.Description className="text-sm text-on-surface-variant">
                                This suspends the company workspace and blocks its users. Your SANTRACK system admin access will remain active.
                              </AlertDialogPrimitive.Description>
                            </div>
                            <div className="flex justify-end gap-2">
                              <AlertDialogPrimitive.Close render={<Button variant="outline" />}>Cancel</AlertDialogPrimitive.Close>
                              <AlertDialogPrimitive.Close
                                render={<Button variant="destructive" disabled={statusMutation.isPending} />}
                                onClick={() => statusMutation.mutate(false)}
                              >
                                Suspend company
                              </AlertDialogPrimitive.Close>
                            </div>
                          </AlertDialogPrimitive.Popup>
                        </AlertDialogPrimitive.Portal>
                      </AlertDialogPrimitive.Root>
                    ) : (
                      <Button size="sm" variant="default" disabled={statusMutation.isPending} onClick={() => statusMutation.mutate(true)}>
                        <Icon name="check_circle" size={16} />
                        {statusMutation.isPending ? "Saving..." : "Reactivate company"}
                      </Button>
                    )
                  ) : null}
                </div>
              </div>
            </header>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
              {!company.active ? (
                <Alert variant="destructive">
                  <Ban aria-hidden="true" />
                  <AlertTitle>Company suspended</AlertTitle>
                  <AlertDescription>Its users are locked out until the workspace is reactivated.</AlertDescription>
                </Alert>
              ) : null}
              <Frame spacing="sm" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FramePanel>
                  <SectionTitle icon={Building2} tone="neutral">Company profile</SectionTitle>
                  <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div><dt className="text-xs text-muted-foreground">Workspace ID</dt><dd className="mt-1 truncate font-mono text-xs" title={company.id}>{company.id}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Currency</dt><dd className="mt-1 text-sm font-medium">{company.currency}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Tax rate</dt><dd className="mt-1 text-sm font-medium">{company.taxRate}%</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Timezone</dt><dd className="mt-1 text-sm font-medium">{company.timezone}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Created</dt><dd className="mt-1 text-sm font-medium">{company.createdAt}</dd></div>
                  </dl>
                </FramePanel>
                {company.owners ? (
                  <FramePanel>
                    <SectionTitle icon={UserRound}>{company.owners.length === 1 ? "Company owner" : "Company owners"}</SectionTitle>
                    {company.owners.length ? (
                      <div className="mt-3 grid gap-3">
                        {company.owners.map((owner) => (
                          <div key={owner.userId}>
                            <p className="text-sm font-semibold text-primary">{owner.name}</p>
                            <p className="mt-1 text-sm text-muted-foreground">{owner.email}</p>
                          </div>
                        ))}
                      </div>
                    ) : <p className="mt-3 text-sm text-muted-foreground">No owner account is assigned.</p>}
                  </FramePanel>
                ) : null}
                {company.subscription ? (
                  <FramePanel>
                    <SectionTitle icon={CreditCard} tone="info">Subscription</SectionTitle>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <StatusBadge tone={subscriptionTone(company.subscription.status)} className="capitalize">
                          {company.subscription.status.replaceAll("_", " ")}
                        </StatusBadge>
                        <Button nativeButton={false} render={<Link href="/platform/billing" />} variant="link" size="sm">Manage billing</Button>
                    </div>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div><dt className="text-xs text-muted-foreground">Plan</dt><dd className="mt-1 text-sm font-medium">{company.subscription.planName ?? "No plan assigned"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Billing interval</dt><dd className="mt-1 text-sm font-medium capitalize">{company.subscription.interval}</dd></div>
                      {company.subscription.periodEnd ? <div><dt className="text-xs text-muted-foreground">Current period ends</dt><dd className="mt-1 text-sm font-medium">{company.subscription.periodEnd}</dd></div> : null}
                      {company.subscription.trialEndsAt ? <div><dt className="text-xs text-muted-foreground">Trial ends</dt><dd className="mt-1 text-sm font-medium">{company.subscription.trialEndsAt}</dd></div> : null}
                    </dl>
                  </FramePanel>
                ) : null}
                {company.enabledModules ? (
                  <FramePanel>
                    <SectionTitle icon={Boxes}>Business modules</SectionTitle>
                    <div className="mt-2"><Button nativeButton={false} render={<Link href="/platform/modules" />} variant="link" size="sm">Manage modules</Button></div>
                    {company.enabledModules.length ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {company.enabledModules.map((module) => <Badge key={module.key} variant="primary-outline">{module.name}</Badge>)}
                      </div>
                    ) : <p className="mt-3 text-sm text-muted-foreground">No modules are enabled for this company.</p>}
                  </FramePanel>
                ) : null}
                {company.openSupportCases !== null ? (
                  <FramePanel>
                    <SectionTitle icon={CircleHelp} tone={company.openSupportCases > 0 ? "warning" : "neutral"}>Support</SectionTitle>
                    <p className="mt-3 text-sm text-muted-foreground">
                      {company.openSupportCases === 0 ? "No open support cases." : `${company.openSupportCases} open support ${company.openSupportCases === 1 ? "case" : "cases"}.`}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <StatusBadge tone={company.openSupportCases > 0 ? "warning" : "success"}>
                        {company.openSupportCases === 0 ? "Clear" : `${company.openSupportCases} open`}
                      </StatusBadge>
                      <Button nativeButton={false} render={<Link href="/platform/support" />} variant="link" size="sm">Open support</Button>
                    </div>
                  </FramePanel>
                ) : null}
              </Frame>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SectionTitle({
  icon: IconComponent,
  tone = "primary",
  children,
}: {
  icon: typeof Building2;
  tone?: "primary" | "info" | "warning" | "neutral";
  children: React.ReactNode;
}) {
  const tones = {
    primary: "border-primary/15 bg-primary/10 text-primary",
    info: "border-info/15 bg-info/10 text-info",
    warning: "border-warning/15 bg-warning/10 text-warning-foreground",
    neutral: "border-outline-variant bg-surface-container-low text-on-surface-variant",
  };
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg border ${tones[tone]}`} aria-hidden="true">
        <IconComponent className="size-4" />
      </span>
      <FrameTitle>{children}</FrameTitle>
    </div>
  );
}

function subscriptionTone(status: string): StatusTone {
  switch (status) {
    case "active": return "success";
    case "trialing": return "info";
    case "past_due": return "danger";
    case "unconfigured": return "warning";
    default: return "neutral";
  }
}
