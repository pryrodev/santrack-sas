import { Activity, AlertTriangle, ShieldAlert } from "lucide-react";
import { StatCards } from "@/components/StatCards";
import { WorkspaceAuditLogTable } from "@/features/audit/components/WorkspaceAuditLogTable";
import { getAuditLogs } from "@/lib/data";
import { getActiveOrg } from "@/lib/org";
import { requireRole } from "@/lib/rbac";

export const metadata = { title: "System Logs & Audit — SANTRACK" };

export default async function LogsPage() {
  await requireRole(["owner", "admin"]);
  const org = await getActiveOrg();
  const logs = org ? await getAuditLogs(org.orgId) : [];
  const criticalCount = logs.filter((log) => log.severity === "critical").length;
  const warningCount = logs.filter((log) => log.severity === "warning").length;

  return (
    <main className="mx-auto flex w-full max-w-container-max flex-col gap-6 p-md md:p-lg">
      <header>
        <h1 className="font-headline-xl text-headline-xl text-on-surface">System Logs &amp; Audit Trail</h1>
        <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">
          Immutable record of security events and data changes.
        </p>
      </header>

      <StatCards
        items={[
          { id: "critical", label: "Critical events", value: criticalCount.toLocaleString(), description: "In the latest 100 entries", icon: <ShieldAlert />, tone: criticalCount ? "negative" : "neutral" },
          { id: "warnings", label: "Warnings", value: warningCount.toLocaleString(), description: "In the latest 100 entries", icon: <AlertTriangle />, tone: warningCount ? "warning" : "neutral" },
          { id: "total", label: "Recent entries", value: logs.length.toLocaleString(), description: "Maximum 100 entries", icon: <Activity /> },
        ]}
      />

      <WorkspaceAuditLogTable
        logs={logs}
        emptyMessage={org ? "No audit log entries yet." : "Sign in to view audit logs."}
      />
    </main>
  );
}
