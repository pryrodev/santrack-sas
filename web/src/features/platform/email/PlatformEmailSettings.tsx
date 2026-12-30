"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Tabs } from "@base-ui/react/tabs";
import { useRouter } from "next/navigation";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronDown, Eye, FileText, Globe2, KeyRound, Pencil, Plus, Power, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { HoldToDelete } from "@/components/HoldToDelete";
import { SharedDataTable } from "@/components/SharedDataTable";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Accordion } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import {
  addPlatformEmailDomain,
  createPlatformEmailTemplate,
  deletePlatformEmailTemplateAction,
  publishPlatformEmailTemplate,
  setPlatformEmailTemplateStatusAction,
  sendPlatformEmailTestAction,
  updatePlatformEmailSettings,
  updatePlatformEmailTemplateAction,
  verifyPlatformEmailDomain,
} from "./actions";
import type { EmailTemplateKey, PlatformEmailOverview, PlatformEmailTemplate } from "./server";

const templateLabels: { key: EmailTemplateKey; label: string }[] = [
  { key: "signup", label: "Signup confirmation" },
  { key: "invite", label: "Invitation" },
  { key: "magiclink", label: "Sign-in link" },
  { key: "recovery", label: "Password recovery" },
  { key: "reauthentication", label: "Identity verification" },
  { key: "email_change", label: "Email change" },
  { key: "email_change_current", label: "Email change: current address" },
  { key: "email_change_new", label: "Email change: new address" },
  { key: "security_notification", label: "Security notification" },
];

export function PlatformEmailSettings({ initialOverview }: { initialOverview: PlatformEmailOverview }) {
  const [overview, setOverview] = useState(initialOverview);
  const [apiKey, setApiKey] = useState("");
  const [senderDomain, setSenderDomain] = useState(initialOverview.settings.senderDomain);
  const [fromName, setFromName] = useState(initialOverview.settings.fromName);
  const [fromEmail, setFromEmail] = useState(initialOverview.settings.fromEmail);
  const [templateIds, setTemplateIds] = useState(initialOverview.settings.templateIds);
  const [testRecipient, setTestRecipient] = useState("");
  const [testTemplateId, setTestTemplateId] = useState(initialOverview.settings.templateIds.signup);
  const [newDomain, setNewDomain] = useState(initialOverview.settings.senderDomain);
  const router = useRouter();

  useEffect(() => {
    setOverview(initialOverview);
    setSenderDomain(initialOverview.settings.senderDomain);
    setFromName(initialOverview.settings.fromName);
    setFromEmail(initialOverview.settings.fromEmail);
    setTemplateIds(initialOverview.settings.templateIds);
    setTestTemplateId(initialOverview.settings.templateIds.signup);
    setNewDomain(initialOverview.settings.senderDomain);
  }, [initialOverview]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("api_key", apiKey);
      formData.set("sender_domain", senderDomain);
      formData.set("from_name", fromName);
      formData.set("from_email", fromEmail);
      for (const template of templateLabels) formData.set(`template_${template.key}`, templateIds[template.key]);
      const result = await updatePlatformEmailSettings(formData);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      setApiKey("");
      toast.success("Email settings saved.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const addDomainMutation = useMutation({
    mutationFn: async () => {
      const result = await addPlatformEmailDomain(newDomain);
      if (!result.ok) throw new Error(result.error);
      return result.value;
    },
    onSuccess: () => {
      toast.success("Domain added to Resend.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const verifyMutation = useMutation({
    mutationFn: async (domainId: string) => {
      const result = await verifyPlatformEmailDomain(domainId);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      toast.success("Domain verification requested.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      const result = await sendPlatformEmailTestAction(testRecipient, testTemplateId);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => toast.success("Test email sent."),
    onError: (error: Error) => toast.error(error.message),
  });

  function updateTemplate(key: EmailTemplateKey, value: string) {
    setTemplateIds((current) => ({ ...current, [key]: value }));
  }

  const publishedTemplates = overview.templates.filter((template) => template.status === "published");
  const selectedTestTemplate = overview.templates.find((template) => template.id === testTemplateId || template.alias === testTemplateId);
  const testTemplateValue = selectedTestTemplate?.status === "published" ? selectedTestTemplate.alias ?? selectedTestTemplate.id : testTemplateId;
  const testTemplateIsPublished = publishedTemplates.some((template) => (template.alias ?? template.id) === testTemplateValue);
  const selectedDomain = overview.domains.find((domain) => domain.name.toLowerCase() === senderDomain.toLowerCase());

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {overview.storageError ? (
        <div className="grid gap-2 border border-outline-variant p-md" role="alert">
          <p className="font-body-md text-body-md font-medium text-on-surface">Email settings are unavailable</p>
          <p className="font-body-sm text-body-sm text-on-surface-variant">{overview.storageError}</p>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Apply the pending SANTRACK migration, then reload this page.</p>
        </div>
      ) : null}
      <div className="rounded-xl border border-gray-200 bg-gray-50/80 p-1.5 shadow-2xs">
      <Accordion.Root defaultValue={["connection"]} className="overflow-hidden rounded-[8px] border border-gray-200 bg-white">
      <AccordionSection value="connection" icon={<KeyRound aria-hidden="true" />} title="Resend connection" description="Provider credentials and sender identity." status={overview.settings.configured ? "Connected" : "Setup needed"} statusTone={overview.settings.configured ? "success" : "neutral"}>
        <form onSubmit={(event) => { event.preventDefault(); saveMutation.mutate(); }} className="grid gap-4">
          <p className="font-body-sm text-body-sm text-on-surface-variant" role="status">
            {overview.settings.configured
              ? overview.providerError ? "Resend is configured, but the connection needs attention." : "Resend is connected."
              : "Resend is not connected yet."}
          </p>
          <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
            Resend API key
            <Input
              type="password"
              autoComplete="new-password"
              disabled={!!overview.storageError}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={overview.settings.configured ? "Saved securely — enter a new key to replace it" : "re_…"}
            />
            <span className="font-body-sm text-body-sm font-normal text-on-surface-variant">The key is encrypted on the server and never shown after saving.</span>
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
              Sender domain
              <Input disabled={!!overview.storageError} value={senderDomain} onChange={(event) => { setSenderDomain(event.target.value); setNewDomain(event.target.value); }} placeholder="notification.santechconnect.com" />
            </label>
            <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
              Sender name
              <Input disabled={!!overview.storageError} value={fromName} onChange={(event) => setFromName(event.target.value)} placeholder="SANTRACK" maxLength={80} />
            </label>
          </div>
          <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
            From address
            <Input disabled={!!overview.storageError} type="email" value={fromEmail} onChange={(event) => setFromEmail(event.target.value)} placeholder="no-reply@notification.santechconnect.com" />
            <span className="font-body-sm text-body-sm font-normal text-on-surface-variant">The address must use the configured sender domain.</span>
          </label>

          <div className="flex justify-end">
            <Button type="submit" disabled={!!overview.storageError || saveMutation.isPending} aria-busy={saveMutation.isPending}>
              {saveMutation.isPending ? "Saving…" : overview.settings.configured ? "Save changes" : "Connect Resend"}
            </Button>
          </div>
        </form>
      </AccordionSection>

      <AccordionSection value="domain" icon={<Globe2 aria-hidden="true" />} title="Sender domain" description="Manage SANTRACK’s sending domain and DNS status." status={selectedDomain?.status.replaceAll("_", " ") ?? "Not added"} statusTone={selectedDomain?.status === "verified" ? "success" : "neutral"}>
        <div className="grid gap-4">
          {!overview.settings.configured ? (
            <p className="font-body-md text-body-md text-on-surface-variant" role="status">Connect Resend above to manage sender domains.</p>
          ) : overview.providerError ? (
            <div className="flex flex-wrap items-center justify-between gap-3" role="alert">
              <p className="font-body-md text-body-md text-on-surface">{overview.providerError}</p>
              <Button type="button" variant="outline" onClick={() => router.refresh()}>Retry</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid min-w-0 flex-1 gap-2 font-body-md text-body-md font-medium text-on-surface">
                  Domain to add
                  <Input value={newDomain} onChange={(event) => setNewDomain(event.target.value)} placeholder="notification.santechconnect.com" />
                </label>
                <Button type="button" variant="outline" disabled={addDomainMutation.isPending} onClick={() => addDomainMutation.mutate()}>
                  {addDomainMutation.isPending ? "Adding…" : "Add domain"}
                </Button>
              </div>

              {overview.domains.length === 0 ? (
                <div className="border border-outline-variant p-md" role="status">
                  <p className="font-body-md text-body-md font-medium text-on-surface">No sender domain connected</p>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">Add {senderDomain}, then copy the DNS records into your domain provider.</p>
                </div>
              ) : overview.domains.map((domain) => (
                <div key={domain.id} className="grid gap-3 border border-outline-variant p-md">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-body-md text-body-md font-medium text-on-surface">{domain.name}</p>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">Status: {domain.status.replaceAll("_", " ")}</p>
                    </div>
                    <Button type="button" variant="outline" disabled={verifyMutation.isPending} onClick={() => verifyMutation.mutate(domain.id)}>
                      {verifyMutation.isPending && verifyMutation.variables === domain.id ? "Checking…" : "Check DNS"}
                    </Button>
                  </div>
                  {domain.name.toLowerCase() === senderDomain.toLowerCase() && domain.records.length > 0 ? (
                    <div className="grid gap-2">
                      <p className="font-body-sm text-body-sm font-medium text-on-surface">DNS records</p>
                      {domain.records.map((record, index) => (
                        <div key={`${record.type}-${record.name}-${index}`} className="grid min-w-0 gap-1 border-t border-outline-variant pt-2 sm:grid-cols-[5rem_minmax(0,1fr)_auto] sm:items-start">
                          <span className="font-label-sm text-label-sm text-on-surface-variant">{record.type}</span>
                          <div className="min-w-0">
                            <p className="break-all font-body-sm text-body-sm text-on-surface">{record.name}</p>
                            <p className="break-all font-body-sm text-body-sm text-on-surface-variant">{record.value}</p>
                          </div>
                          <span className="font-body-sm text-body-sm text-on-surface-variant">{record.status.replaceAll("_", " ")}</span>
                        </div>
                      ))}
                      <p className="font-body-sm text-body-sm text-on-surface-variant">Add these records in the DNS manager for the domain, then check verification again.</p>
                    </div>
                  ) : null}
                </div>
              ))}
            </>
          )}
        </div>
      </AccordionSection>

      <AccordionSection value="templates" icon={<FileText aria-hidden="true" />} title="Email templates" description="Manage SANTRACK templates and their email workflows." status={String(overview.templates.length)} statusTone="neutral">
        <Tabs.Root defaultValue="templates" className="flex min-w-0 flex-col gap-4">
          <Tabs.List aria-label="Email settings sections" className="flex w-fit items-center gap-1 rounded-lg bg-surface-container-low p-1">
            <Tabs.Tab value="templates" className="rounded-md px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-white hover:text-on-surface data-active:bg-white data-active:text-primary data-active:shadow-xs">
              Templates
            </Tabs.Tab>
            <Tabs.Tab value="workflows" className="rounded-md px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-white hover:text-on-surface data-active:bg-white data-active:text-primary data-active:shadow-xs">
              Workflows
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="templates" className="min-w-0 outline-none">
            <SantrackEmailTemplateTable templates={overview.templates} templateIds={templateIds} disabled={!!overview.storageError} />
          </Tabs.Panel>
          <Tabs.Panel value="workflows" className="min-w-0 outline-none">
            <WorkflowMappingTable
              workflows={templateLabels}
              templates={overview.templates}
              templateIds={templateIds}
              onTemplateChange={updateTemplate}
              onSave={() => saveMutation.mutate()}
              savePending={saveMutation.isPending}
            />
          </Tabs.Panel>
        </Tabs.Root>
      </AccordionSection>

      <AccordionSection value="test" icon={<Send aria-hidden="true" />} title="Test delivery" description="Preview a published SANTRACK email template.">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <label className="grid min-w-0 gap-2 font-body-md text-body-md font-medium text-on-surface">
            Recipient
            <Input type="email" value={testRecipient} onChange={(event) => setTestRecipient(event.target.value)} placeholder="you@example.com" />
          </label>
          <label className="grid min-w-0 gap-2 font-body-md text-body-md font-medium text-on-surface">
            Published template
            <Select value={testTemplateValue} onValueChange={(value) => { if (value) setTestTemplateId(value); }}>
              <SelectTrigger className="w-full" aria-label="Test email template">
                <SelectValue placeholder="Choose a published template" />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {!testTemplateIsPublished && testTemplateValue ? (
                  <SelectItem value={testTemplateValue} disabled>
                    {selectedTestTemplate ? `${selectedTestTemplate.name} · ${selectedTestTemplate.status}` : `Unavailable template · ${testTemplateValue}`}
                  </SelectItem>
                ) : null}
                {publishedTemplates.map((template) => (
                  <SelectItem key={template.id} value={template.alias ?? template.id}>
                    {template.name} · {template.alias ?? template.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <Button type="button" variant="outline" disabled={!overview.settings.configured || !testTemplateIsPublished || testMutation.isPending} onClick={() => testMutation.mutate()}>
            {testMutation.isPending ? "Sending…" : "Send test"}
          </Button>
        </div>
      </AccordionSection>
      </Accordion.Root>
      </div>
    </div>
  );
}

function AccordionSection({
  value,
  icon,
  title,
  description,
  status,
  statusTone = "neutral",
  children,
}: {
  value: string;
  icon: ReactNode;
  title: string;
  description: string;
  status?: string;
  statusTone?: "success" | "neutral";
  children: ReactNode;
}) {
  return (
    <Accordion.Item value={value} className="border-b border-outline-variant last:border-b-0">
      <Accordion.Header>
        <Accordion.Trigger className="group flex w-full items-center gap-3 p-lg text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <span className="flex shrink-0 items-center justify-center text-on-surface-variant [&_svg]:size-5">{icon}</span>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className="flex min-w-0 flex-wrap items-center gap-2 font-body-md text-body-md font-semibold text-on-surface">
              {title}
              {status ? <StatusBadge tone={statusTone}>{status}</StatusBadge> : null}
            </span>
            <span className="font-body-sm text-body-sm text-on-surface-variant">{description}</span>
          </span>
          <ChevronDown aria-hidden="true" className="shrink-0 text-on-surface-variant group-data-[open]:rotate-180" />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className="px-lg pb-lg">
        {children}
      </Accordion.Panel>
    </Accordion.Item>
  );
}

function SantrackEmailTemplateTable({ templates, templateIds, disabled }: {
  templates: PlatformEmailTemplate[];
  templateIds: Record<EmailTemplateKey, string>;
  disabled: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<PlatformEmailTemplate | null>(null);
  const [templateDialogMode, setTemplateDialogMode] = useState<"view" | "edit">("view");
  const router = useRouter();
  const statusMutation = useMutation({
    mutationFn: async ({ templateId, status }: { templateId: string; status: "draft" | "published" }) => {
      const result = status === "published"
        ? await publishPlatformEmailTemplate(templateId)
        : await setPlatformEmailTemplateStatusAction(templateId, status);
      if (!result.ok) throw new Error(result.error);
      return status;
    },
    onSuccess: (status) => {
      toast.success(status === "published" ? "Template published." : "Template disabled.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function openTemplate(template: PlatformEmailTemplate, mode: "view" | "edit") {
    setSelectedTemplate(template);
    setTemplateDialogMode(mode);
  }

  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformEmailTemplate>[]>(() => [
    {
      accessorKey: "name",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Template" />,
    },
    {
      accessorKey: "alias",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Alias" />,
      cell: ({ row }) => <code className="font-body-sm text-body-sm text-on-surface-variant">{row.original.alias ?? row.original.id}</code>,
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Status" />,
      cell: ({ row }) => <StatusBadge tone={row.original.status === "published" ? "success" : "neutral"}>{row.original.status}</StatusBadge>,
    },
    {
      accessorKey: "updatedAt",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Updated" />,
      cell: ({ row }) => new Date(row.original.updatedAt).toLocaleDateString(),
    },
    {
      id: "manage",
      header: "Manage",
      enableSorting: false,
      cell: ({ row }) => {
        const template = row.original;
        const nextStatus = template.status === "published" ? "draft" : "published";
        const isMapped = Object.values(templateIds).includes(template.alias);
        const statusLabel = template.status === "published"
          ? isMapped ? "Unassign this template before disabling" : "Disable template"
          : "Publish template";
        return (
          <div className="flex items-center justify-end gap-1">
            <TooltipIconButton label="View template" icon={Eye} tone="secondary" disabled={disabled} onClick={() => openTemplate(template, "view")} />
            <TooltipIconButton label="Edit template" icon={Pencil} tone="secondary" disabled={disabled} onClick={() => openTemplate(template, "edit")} />
            <TooltipIconButton
              label={statusLabel}
              icon={template.status === "published" ? Power : Send}
              tone={template.status === "published" ? "warning" : "primary"}
              disabled={disabled || statusMutation.isPending}
              onClick={() => {
                if (template.status === "published" && isMapped) {
                  toast.info("Reassign the workflow before disabling this template.");
                  return;
                }
                statusMutation.mutate({ templateId: template.id, status: nextStatus });
              }}
            />
            <TemplateDeleteAction template={template} disabled={disabled} />
          </div>
        );
      },
    },
  ], [disabled, router, statusMutation, templateIds]);

  const table = useTable({
    features: dataGridFeatures,
    data: templates,
    columns,
    getRowId: (template) => template.id,
  });
  const openCreateDialog = () => setDialogOpen(true);
  const emptyMessage = (
    <EmptyState
      icon={<FileText />}
      message={disabled ? "Email templates are unavailable until the SANTRACK templates migration is applied." : "No SANTRACK templates yet."}
      action={!disabled ? <Button type="button" variant="outline" onClick={openCreateDialog}>Create template</Button> : undefined}
    />
  );

  return (
    <>
      <SharedDataTable
        table={table}
        title="Email templates"
        description="Create and publish templates used by SANTRACK email workflows."
        recordCount={templates.length}
        emptyMessage={emptyMessage}
        minTableWidth="min-w-[640px]"
        toolbar={
          <Button type="button" size="sm" disabled={disabled} onClick={openCreateDialog}>
            <Plus aria-hidden="true" />
            Create template
          </Button>
        }
      />
      <CreateEmailTemplateDialog open={dialogOpen} onOpenChange={setDialogOpen} />
      <EmailTemplateDetailsDialog
        template={selectedTemplate}
        mode={templateDialogMode}
        onOpenChange={(open) => { if (!open) setSelectedTemplate(null); }}
      />
    </>
  );
}

function TemplateDeleteAction({ template, disabled }: { template: PlatformEmailTemplate; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <TooltipProvider delay={0}>
      <Tooltip>
        <TooltipTrigger render={<Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={disabled}
          aria-label="Delete template"
          onClick={() => setOpen(true)}
          className="border-gray-200 bg-white text-error transition-[background-color,border-color,color,transform] duration-150 hover:scale-105 hover:border-error/40 hover:bg-error/5 hover:text-error active:scale-95 focus-visible:border-error/40 focus-visible:ring-error/30 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100"
        />}>
          <Trash2 aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>Delete template</TooltipContent>
      </Tooltip>
    </TooltipProvider>
    <HoldToDelete
      open={open}
      onOpenChange={setOpen}
      title="Delete this email template?"
      description={`“${template.name}” will be removed from SANTRACK. Templates assigned to workflows cannot be deleted.`}
      action={() => deletePlatformEmailTemplateAction(template.id)}
      successMessage="Email template deleted."
    />
  </>;
}

function TooltipIconButton({ label, icon: Icon, tone, disabled, onClick }: {
  label: string;
  icon: typeof Eye;
  tone: "secondary" | "primary" | "warning";
  disabled?: boolean;
  onClick: () => void;
}) {
  const toneClass = {
    secondary: "text-secondary hover:border-secondary/40 hover:bg-secondary/5 hover:text-secondary focus-visible:border-secondary/40 focus-visible:ring-secondary/30",
    primary: "text-primary hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:border-primary/40 focus-visible:ring-primary/30",
    warning: "text-warning hover:border-warning/40 hover:bg-warning/10 hover:text-warning focus-visible:border-warning/40 focus-visible:ring-warning/30",
  }[tone];
  return (
    <TooltipProvider delay={0}>
      <Tooltip>
        <TooltipTrigger render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
            className={`border-gray-200 bg-white transition-[background-color,border-color,color,transform] duration-150 hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 ${toneClass}`}
          />
        }>
          <Icon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

type WorkflowTemplateMapping = { key: EmailTemplateKey; label: string };

function WorkflowMappingTable({
  workflows,
  templates,
  templateIds,
  onTemplateChange,
  onSave,
  savePending,
}: {
  workflows: WorkflowTemplateMapping[];
  templates: PlatformEmailTemplate[];
  templateIds: Record<EmailTemplateKey, string>;
  onTemplateChange: (key: EmailTemplateKey, value: string) => void;
  onSave: () => void;
  savePending: boolean;
}) {
  const publishedTemplates = useMemo(() => templates.filter((template) => template.status === "published"), [templates]);
  const templatesById = useMemo(() => new Map(templates.flatMap((template) => [
    [template.id, template] as const,
    ...(template.alias ? [[template.alias, template] as const] : []),
  ])), [templates]);
  const columns = useMemo<ColumnDef<DataGridFeatures, WorkflowTemplateMapping>[]>(() => [
    {
      accessorKey: "label",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Email workflow" />,
      cell: ({ row }) => <span className="font-medium text-on-surface">{row.original.label}</span>,
    },
    {
      id: "template",
      header: "Published template",
      enableSorting: false,
      cell: ({ row }) => {
        const key = row.original.key;
        const currentTemplate = templatesById.get(templateIds[key]);
        const selectedValue = currentTemplate?.status === "published" ? currentTemplate.alias ?? currentTemplate.id : templateIds[key];
        const isPublished = publishedTemplates.some((template) => (template.alias ?? template.id) === selectedValue);
        return (
          <Select value={selectedValue} onValueChange={(value) => { if (value) onTemplateChange(key, value); }}>
            <SelectTrigger className="w-full min-w-56" aria-label={`${row.original.label} email template`}>
              <SelectValue placeholder="Choose a published template" />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {!isPublished && selectedValue ? (
                <SelectItem value={selectedValue} disabled>
                  {currentTemplate ? `${currentTemplate.name} · ${currentTemplate.status}` : `Unavailable template · ${selectedValue}`}
                </SelectItem>
              ) : null}
              {publishedTemplates.map((template) => (
                <SelectItem key={template.id} value={template.alias ?? template.id}>
                  {template.name} · {template.alias ?? template.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      },
    },
  ], [onTemplateChange, publishedTemplates, templateIds, templatesById]);
  const table = useTable({
    features: dataGridFeatures,
    data: workflows,
    columns,
    getRowId: (workflow) => workflow.key,
  });
  const allWorkflowsMapped = workflows.every((workflow) => templatesById.get(templateIds[workflow.key])?.status === "published");

  return (
    <SharedDataTable
      table={table}
      title="Workflow mapping"
      description="Choose the published template each SANTRACK email workflow sends."
      recordCount={workflows.length}
      minTableWidth="min-w-[640px]"
      emptyMessage={<EmptyState icon={<FileText />} message="No email workflows are configured." />}
      toolbar={
        <Button type="button" disabled={savePending || !allWorkflowsMapped} onClick={onSave}>
          {savePending ? "Saving…" : "Save changes"}
        </Button>
      }
    />
  );
}

function EmailTemplateDetailsDialog({
  template,
  mode,
  onOpenChange,
}: {
  template: PlatformEmailTemplate | null;
  mode: "view" | "edit";
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [plainText, setPlainText] = useState("");
  const open = template !== null;

  useEffect(() => {
    if (!template) return;
    setName(template.name);
    setSubject(template.subject);
    setHtml(template.html);
    setPlainText(template.text);
  }, [template]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!template) throw new Error("Choose an email template to edit.");
      const formData = new FormData();
      formData.set("name", name);
      formData.set("subject", subject);
      formData.set("html", html);
      formData.set("text", plainText);
      const result = await updatePlatformEmailTemplateAction(template.id, formData);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      toast.success("Email template updated.");
      onOpenChange(false);
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!mutation.isPending) onOpenChange(nextOpen); }}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "Edit email template" : "Email template"}</DialogTitle>
          <DialogDescription>
            {template ? <>{template.alias} · {template.status}</> : "View or update a SANTRACK email template."}
          </DialogDescription>
        </DialogHeader>
        {template && mode === "edit" ? (
          <form
            id={`santrack-email-template-edit-${template.id}`}
            onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}
            className="grid max-h-[min(70vh,42rem)] gap-4 overflow-y-auto"
          >
            <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
              Name
              <Input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
              Subject
              <Input required maxLength={200} value={subject} onChange={(event) => setSubject(event.target.value)} />
            </label>
            <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
              HTML content
              <Textarea required rows={12} className="min-h-56 font-mono text-xs" value={html} onChange={(event) => setHtml(event.target.value)} />
            </label>
            <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
              Plain text fallback
              <Textarea rows={6} className="min-h-32 font-mono text-xs" value={plainText} onChange={(event) => setPlainText(event.target.value)} />
            </label>
            <p className="font-body-sm text-body-sm text-on-surface-variant">Use variables like <code>{"{{{NAME}}}"}</code> and <code>{"{{{CONFIRMATION_URL}}}"}</code>.</p>
          </form>
        ) : template ? (
          <div className="grid max-h-[min(70vh,42rem)] gap-4 overflow-y-auto">
            <TemplatePreviewField label="Subject" value={template.subject} />
            <TemplatePreviewField label="HTML content" value={template.html} />
            <TemplatePreviewField label="Plain text fallback" value={template.text || "No plain text fallback."} />
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>Close</Button>
          {mode === "edit" ? (
            <Button form={template ? `santrack-email-template-edit-${template.id}` : undefined} type="submit" disabled={!template || mutation.isPending} aria-busy={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplatePreviewField({ label, value }: { label: string; value: string }) {
  return (
    <section className="grid gap-2">
      <h3 className="font-body-md text-body-md font-medium text-on-surface">{label}</h3>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border border-outline-variant bg-surface-container-low p-md font-mono text-body-sm text-on-surface">{value}</pre>
    </section>
  );
}

function CreateEmailTemplateDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const result = await createPlatformEmailTemplate(formData);
      if (!result.ok) throw new Error(result.error);
      return result.value;
    },
    onSuccess: ({ alias }) => {
      toast.success(`Template created as a draft · ${alias}`);
      onOpenChange(false);
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!mutation.isPending) onOpenChange(nextOpen); }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Create email template</DialogTitle>
          <DialogDescription>Create a SANTRACK template draft. Its alias is generated from the name.</DialogDescription>
        </DialogHeader>
        <form id="santrack-email-template-create" onSubmit={(event) => { event.preventDefault(); mutation.mutate(new FormData(event.currentTarget)); }} className="grid max-h-[min(70vh,42rem)] gap-4 overflow-y-auto">
          <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
            Name
            <Input name="name" required minLength={2} maxLength={100} placeholder="Account confirmation" />
          </label>
          <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
            Subject
            <Input name="subject" required maxLength={200} placeholder="Confirm your SANTRACK account" />
          </label>
          <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
            HTML content
          <Textarea name="html" required rows={9} className="min-h-48 font-mono text-xs" placeholder={'<h1>Confirm your account</h1>\n<p>Hello {{{NAME}}},</p>\n<p><a href="{{{CONFIRMATION_URL}}}">Confirm email</a></p>'} />
          </label>
          <label className="grid gap-2 font-body-md text-body-md font-medium text-on-surface">
            Plain text fallback
            <Textarea name="text" rows={4} className="min-h-24 font-mono text-xs" placeholder="Hello {{{NAME}}}, confirm your email: {{{CONFIRMATION_URL}}}" />
          </label>
          <p className="font-body-sm text-body-sm text-on-surface-variant">Use template variable syntax, for example <code>{"{{{NAME}}}"}</code> or <code>{"{{{CONFIRMATION_URL}}}"}</code>. Available variables: NAME, EMAIL, NEW_EMAIL, SITE_URL, ACTION_TYPE, TOKEN, CONFIRMATION_URL.</p>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button form="santrack-email-template-create" type="submit" disabled={mutation.isPending} aria-busy={mutation.isPending}>
            {mutation.isPending ? "Creating…" : "Create draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
