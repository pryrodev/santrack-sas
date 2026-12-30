"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef, PaginationState } from "@tanstack/react-table";
import { LifeBuoy, MessageSquareText } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";
import { dataGridFeatures, type DataGridFeatures } from "@/components/reui/data-grid/data-grid";
import { DataGridColumnHeader } from "@/components/reui/data-grid/data-grid-column-header";
import { SharedDataTable } from "@/components/SharedDataTable";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CrudDialog, fieldCls, labelCls } from "@/components/CrudDialog";
import {
  addPlatformSupportNote,
  createPlatformSupportTicket,
  updatePlatformSupportTicket,
} from "@/lib/admin/actions";
import type {
  PlatformSupportCompanyOption,
  PlatformSupportPriority,
  PlatformSupportTicketDetail,
  PlatformSupportTicketRow,
  PlatformSupportStatus,
} from "@/lib/admin/data";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const statusTone = (status: PlatformSupportStatus): StatusTone => {
  if (status === "closed") return "neutral";
  if (status === "waiting") return "warning";
  if (status === "in_progress") return "info";
  return "success";
};
const priorityTone = (priority: PlatformSupportPriority): StatusTone => {
  if (priority === "urgent") return "danger";
  if (priority === "high") return "warning";
  return "neutral";
};

export function CreateSupportTicketDialog({ companies }: { companies: PlatformSupportCompanyOption[] }) {
  return (
    <CrudDialog
      triggerLabel="Record support case"
      triggerIcon="add"
      title="Record a support case"
      description="This creates an internal support record. It does not send email to the requester."
      submitLabel="Create case"
      action={createPlatformSupportTicket}
      triggerClassName="gap-2"
    >
      <div>
        <label className={labelCls}>Company <span className="text-error">*</span></label>
        <Select name="organization_id" required>
          <SelectTrigger className="w-full"><SelectValue placeholder="Choose a company" /></SelectTrigger>
          <SelectContent>
            {companies.map((company) => <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className={labelCls}>Subject <span className="text-error">*</span></label>
        <input name="subject" required minLength={4} maxLength={160} className={fieldCls} placeholder="Unable to complete stock count" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Requester <span className="text-error">*</span></label>
          <input name="requester_name" required className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Requester email</label>
          <input name="requester_email" type="email" className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Category</label>
          <Select name="category" defaultValue="general">
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="general">General</SelectItem>
              <SelectItem value="billing">Billing</SelectItem>
              <SelectItem value="technical">Technical</SelectItem>
              <SelectItem value="account">Account</SelectItem>
              <SelectItem value="security">Security</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className={labelCls}>Priority</label>
          <Select name="priority" defaultValue="normal">
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div>
        <label className={labelCls}>Initial internal note <span className="text-error">*</span></label>
        <textarea name="initial_note" required minLength={10} maxLength={5000} rows={4} className={fieldCls} />
      </div>
    </CrudDialog>
  );
}

export function PlatformSupportQueue({ tickets }: { tickets: PlatformSupportTicketRow[] }) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const columns = useMemo<ColumnDef<DataGridFeatures, PlatformSupportTicketRow>[]>(() => [
    {
      accessorKey: "subject",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Case" />,
      cell: ({ row }) => (
        <Button nativeButton={false} render={<Link href={`/platform/support/${row.original.id}`} />} variant="link" className="h-auto max-w-[280px] justify-start p-0 text-left font-medium">
          <span className="truncate">{row.original.subject}</span>
        </Button>
      ),
    },
    { accessorKey: "company", header: ({ column }) => <DataGridColumnHeader column={column} title="Company" /> },
    {
      accessorKey: "priority",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Priority" />,
      cell: ({ row }) => <StatusBadge tone={priorityTone(row.original.priority)} className="capitalize">{row.original.priority}</StatusBadge>,
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Status" />,
      cell: ({ row }) => <StatusBadge tone={statusTone(row.original.status)} className="capitalize">{row.original.status.replaceAll("_", " ")}</StatusBadge>,
    },
    { accessorKey: "assigneeName", header: "Assigned to", cell: ({ row }) => row.original.assigneeName ?? "Unassigned" },
    {
      accessorKey: "updatedAt",
      header: ({ column }) => <DataGridColumnHeader column={column} title="Updated" />,
      cell: ({ row }) => new Date(row.original.updatedAt).toLocaleString(),
    },
  ], []);
  const table = useTable({
    features: dataGridFeatures,
    data: tickets,
    columns,
    state: { pagination },
    onPaginationChange: setPagination,
    getRowId: (ticket) => ticket.id,
  });
  return (
    <SharedDataTable
      table={table}
      title="Support queue"
      description={`${tickets.length} recorded cases`}
      recordCount={tickets.length}
      emptyMessage={<EmptyState icon={<LifeBuoy />} message="No support cases. Record a case when a workspace contacts the platform team." />}
    />
  );
}

export function PlatformSupportTicketView({ ticket, canManage }: { ticket: PlatformSupportTicketDetail; canManage: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      {canManage ? <TicketActions ticket={ticket} /> : null}
      <Alert>
        <AlertTitle>Internal support record</AlertTitle>
        <AlertDescription>Notes are visible to platform agents only. No email or customer message is sent from this screen.</AlertDescription>
      </Alert>
      <Frame spacing="sm">
        <FramePanel>
          <FrameHeader>
            <div>
              <FrameTitle>Case notes</FrameTitle>
              <FrameDescription>{ticket.messages.length} internal notes</FrameDescription>
            </div>
            {canManage ? <AddSupportNoteDialog ticketId={ticket.id} /> : null}
          </FrameHeader>
          {ticket.messages.length ? (
            <div className="flex flex-col gap-3">
              {ticket.messages.map((message) => (
                <Card key={message.id} size="sm">
                  <CardHeader>
                    <CardTitle className="text-sm">{message.author}</CardTitle>
                    <CardDescription>{new Date(message.createdAt).toLocaleString()}</CardDescription>
                  </CardHeader>
                  <CardContent className="whitespace-pre-wrap text-sm">{message.body}</CardContent>
                </Card>
              ))}
            </div>
          ) : <EmptyState icon={<MessageSquareText />} message="No notes yet. Add an internal note to document this case." />}
        </FramePanel>
      </Frame>
    </div>
  );
}

function TicketActions({ ticket }: { ticket: PlatformSupportTicketDetail }) {
  return (
    <CrudDialog
      triggerLabel="Update case"
      triggerIcon="edit"
      title="Update support case"
      submitLabel="Save changes"
      action={updatePlatformSupportTicket}
      triggerClassName="self-end"
    >
      <input type="hidden" name="ticket_id" value={ticket.id} />
      <div>
        <label className={labelCls}>Status</label>
        <Select name="status" defaultValue={ticket.status} required>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="waiting">Waiting</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className={labelCls}>Priority</label>
        <Select name="priority" defaultValue={ticket.priority} required>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="low">Low</SelectItem>
            <SelectItem value="normal">Normal</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="urgent">Urgent</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className={labelCls}>Assignment</label>
        <Select name="assignment" defaultValue="keep">
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="keep">Keep current assignment</SelectItem>
            <SelectItem value="self">Assign to me</SelectItem>
            <SelectItem value="none">Unassign</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </CrudDialog>
  );
}

function AddSupportNoteDialog({ ticketId }: { ticketId: string }) {
  return (
    <CrudDialog
      triggerLabel="Add internal note"
      triggerIcon="add_comment"
      title="Add internal note"
      description="Only platform agents can see this note."
      submitLabel="Save note"
      action={addPlatformSupportNote}
      triggerClassName="gap-2"
    >
      <input type="hidden" name="ticket_id" value={ticketId} />
      <div>
        <label className={labelCls}>Note <span className="text-error">*</span></label>
        <textarea name="body" required minLength={3} maxLength={5000} rows={5} className={fieldCls} />
      </div>
    </CrudDialog>
  );
}
