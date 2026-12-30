import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/reui/badge";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { PlatformSupportTicketView } from "@/features/platform/support/PlatformSupport";
import { getPlatformContext, getPlatformSupportTicket } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

export const metadata = { title: "Support Case â€” Platform Console" };

export default async function PlatformSupportTicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const context = await getPlatformContext();
  if (!hasPlatformPermission(context.roles, "support.read", context.permissions)) {
    return (
      <main className="mx-auto w-full max-w-5xl p-md md:p-lg">
        <div className="rounded-xl border bg-card p-8 text-center">
          <h1 className="text-xl font-semibold">Support access required</h1>
        </div>
      </main>
    );
  }
  const { ticketId } = await params;
  const ticket = await getPlatformSupportTicket(ticketId);
  if (!ticket) notFound();
  const canManage = hasPlatformPermission(context.roles, "support.manage", context.permissions);
  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-5 p-md md:p-lg">
      <Button nativeButton={false} render={<Link href="/platform/support" />} variant="ghost" className="w-fit px-0">
        â† Support queue
      </Button>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline">{ticket.company}</Badge>
            <StatusBadge tone={ticket.status === "closed" ? "neutral" : ticket.status === "waiting" ? "warning" : "info"} className="capitalize">
              {ticket.status.replaceAll("_", " ")}
            </StatusBadge>
            <StatusBadge tone={ticket.priority === "urgent" ? "danger" : ticket.priority === "high" ? "warning" : "neutral"} className="capitalize">
              {ticket.priority}
            </StatusBadge>
          </div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">{ticket.subject}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {ticket.requesterName}{ticket.requesterEmail ? ` Â· ${ticket.requesterEmail}` : ""} Â· {ticket.category}
          </p>
        </div>
        <div className="text-sm text-muted-foreground sm:text-right">
          <p>Assigned to {ticket.assigneeName ?? "nobody"}</p>
          <p>Opened {new Date(ticket.createdAt).toLocaleString()}</p>
        </div>
      </div>
      <PlatformSupportTicketView ticket={ticket} canManage={canManage} />
    </main>
  );
}
