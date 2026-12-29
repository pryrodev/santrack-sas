import { Icon } from "@/components/Icon";
import { StatCard } from "@/components/StatCards";

/** Compatibility wrapper for existing KPI call sites. */
export function Kpi({
  label,
  value,
  icon,
  sub,
  tone = "neutral",
  trend,
}: {
  label: string;
  value: string;
  icon: string;
  sub?: string;
  tone?: "neutral" | "positive" | "negative" | "warning";
  trend?: { dir: "up" | "down"; label: string };
}) {
  return (
    <StatCard
      label={label}
      value={value}
      icon={<Icon name={icon} size={20} />}
      description={sub}
      tone={tone}
      trend={trend ? {
        label: trend.label,
        direction: trend.dir,
        tone: trend.dir === "up" ? "positive" : "negative",
      } : undefined}
    />
  );
}
