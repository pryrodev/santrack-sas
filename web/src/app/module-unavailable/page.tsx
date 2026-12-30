import Link from "next/link";
import { getPlatformContext } from "@/lib/admin/data";
import { hasPlatformPermission } from "@/lib/admin/permissions";

const MODULE_NAMES: Record<string, string> = {
  sales_management: "Sales Management",
  inventory_management: "Inventory Management",
  customer_management: "Customer Management",
  purchasing: "Purchasing",
  finance: "Finance",
  workforce: "Workforce",
  loyalty: "Loyalty",
  ai_intelligence: "AI Intelligence",
  business_reporting: "Business Reporting",
};
const FEATURE_NAMES: Record<string, string> = {
  stocktakes: "Stocktakes",
  stock_transfers: "Stock transfers",
  stock_history: "Stock movement history",
  bulk_import: "Bulk product import",
};

const linkStyle = {
  boxSizing: "border-box" as const,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 42,
  maxWidth: "100%",
  padding: "10px 16px",
  borderRadius: 8,
  background: "#006c49",
  color: "white",
  fontSize: 14,
  fontWeight: 600,
  lineHeight: 1.4,
  textDecoration: "none",
  whiteSpace: "normal" as const,
  overflowWrap: "anywhere" as const,
};

export default async function ModuleUnavailablePage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string; feature?: string }>;
}) {
  const { module, feature } = await searchParams;
  const moduleName = module ? MODULE_NAMES[module] ?? "Module" : "Module";
  const featureName = feature ? FEATURE_NAMES[feature] : undefined;
  const context = await getPlatformContext();
  const canManageModules = hasPlatformPermission(context.roles, "modules.manage", context.permissions);

  return (
    <main
      style={{
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        minHeight: "100vh",
        padding: 24,
        overflowX: "hidden",
        background: "#f4fbf4",
        color: "#161d19",
        fontFamily: "Inter, system-ui, sans-serif",
      }}
    >
      <section
        aria-labelledby="module-unavailable-title"
        style={{
          boxSizing: "border-box",
          width: "100%",
          maxWidth: 480,
          minWidth: 0,
          padding: 28,
          border: "1px solid #d7e1d9",
          borderRadius: 16,
          background: "#ffffff",
          boxShadow: "0 8px 28px rgba(22, 29, 25, 0.08)",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            maxWidth: "100%",
            marginBottom: 20,
            padding: "6px 10px",
            borderRadius: 999,
            background: "#fff2d9",
            color: "#704800",
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {featureName ? "Feature not enabled" : "Module not enabled"}
        </div>
        <h1
          id="module-unavailable-title"
          style={{
            margin: "0 0 12px",
            fontSize: "clamp(24px, 6vw, 32px)",
            lineHeight: 1.2,
            letterSpacing: "-0.02em",
            overflowWrap: "anywhere",
          }}
        >
          {featureName ? `${featureName} isn’t enabled` : `${moduleName} isn’t enabled`}
        </h1>
        <p style={{ margin: 0, color: "#3c4a42", fontSize: 16, lineHeight: 1.6, overflowWrap: "anywhere" }}>
          This workspace doesn’t currently have access to {featureName ?? (moduleName === "Module" ? "this module" : moduleName)}. Contact the SANTRACK team to add it.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 24 }}>
          <Link href="/dashboard" style={linkStyle}>
            Back to workspace
          </Link>
          {canManageModules ? (
            <Link
              href="/platform/modules"
              style={{ ...linkStyle, border: "1px solid #cbd8ce", background: "#ffffff", color: "#1b2b22" }}
            >
              Manage modules
            </Link>
          ) : null}
        </div>
      </section>
    </main>
  );
}
