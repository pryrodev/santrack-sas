import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/reui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export type StatTone = "neutral" | "positive" | "negative" | "warning";

export type StatCardData = {
  id: string;
  label: string;
  value: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  tone?: StatTone;
  trend?: {
    label: string;
    direction?: "up" | "down" | "flat";
    tone?: StatTone;
  };
  /** Optional baseline comparison shown below the metric, e.g. { label: "Last month", value: "$806K" }. */
  comparison?: {
    label: string;
    value: ReactNode;
  };
  /** Optional custom footer node rendered below the metric when `comparison` is not used. */
  footer?: ReactNode;
};

type StatCardProps = Omit<StatCardData, "id"> & { className?: string };

const trendBadgeStyles: Record<StatTone, string> = {
  neutral:
    "border-outline-variant bg-surface-container-low text-on-surface-variant",
  positive:
    "border-primary/30 bg-primary/10 text-primary",
  negative:
    "border-destructive/30 bg-destructive/10 text-destructive",
  warning:
    "border-warning/30 bg-warning/10 text-warning-foreground",
};

const iconStyles: Record<StatTone, string> = {
  neutral: "border-outline-variant bg-surface-container-low text-on-surface-variant",
  positive: "border-primary/30 bg-primary/10 text-primary",
  negative: "border-destructive/30 bg-destructive/10 text-destructive",
  warning: "border-warning/30 bg-warning/10 text-warning-foreground",
};

export function StatCard({
  label,
  value,
  description,
  icon,
  tone = "neutral",
  trend,
  comparison,
  footer,
  className,
}: StatCardProps) {
  const trendTone = trend?.tone ?? "neutral";
  const TrendIcon =
    trend?.direction === "up"
      ? ArrowUp
      : trend?.direction === "down"
        ? ArrowDown
        : Minus;

  return (
    <div className={cn("flex min-w-0 flex-col gap-2.5 px-4 py-3.5", className)}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-semibold text-on-surface">
            {label}
          </p>
        {description ? (
          <p className="min-w-0 break-words text-xs text-on-surface-variant">
            {description}
          </p>
        ) : null}
        </div>
        {icon ? <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-lg border [&_svg]:size-4", iconStyles[tone])} aria-hidden="true">{icon}</span> : null}
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2.5 pt-1">
        <div className="min-w-0 break-words text-[28px] leading-none font-bold tracking-tight tabular-nums text-on-surface">
          {value}
        </div>
        {trend ? (
          <Badge
            variant="outline"
            size="lg"
            radius="full"
            className={cn(
              "px-2 py-0.5 text-xs font-semibold tabular-nums",
              trendBadgeStyles[trendTone],
            )}
          >
            <TrendIcon aria-hidden="true" className="size-3 stroke-[2.25]" />
            {trend.label}
          </Badge>
        ) : null}
      </div>

      {comparison ? (
        <p className="text-xs text-on-surface-variant dark:text-zinc-400">
          {comparison.label}:{" "}
          <span className="font-semibold tabular-nums text-on-surface">
            {comparison.value}
          </span>
        </p>
      ) : footer ? (
        <div className="text-xs text-on-surface-variant">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

export function StatCards({
  items,
  title,
  description,
  action,
  orientation = "horizontal",
  isLoading = false,
  loadingCount,
  emptyMessage = "No metrics to display.",
  className,
}: {
  items: StatCardData[];
  title?: string;
  description?: string;
  action?: ReactNode;
  orientation?: "horizontal" | "vertical";
  isLoading?: boolean;
  loadingCount?: number;
  emptyMessage?: string;
  className?: string;
}) {
  const skeletonCount = Math.max(1, loadingCount ?? (items.length || 4));
  const visibleCount = isLoading ? skeletonCount : items.length;
  const columnCount = Math.min(4, Math.max(1, visibleCount));
  const horizontalLayouts = [
    "grid-cols-1 sm:grid-cols-1 xl:grid-cols-1",
    "grid-cols-1 sm:grid-cols-2 xl:grid-cols-2",
    "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
    "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4",
  ] as const;
  const metricLayout =
    orientation === "horizontal"
      ? cn("grid gap-px", horizontalLayouts[columnCount - 1])
      : "flex flex-col gap-px";

  return (
    <section
      className={cn(
        "min-w-0 rounded-xl border border-gray-200 bg-gray-50/80 p-1.5 shadow-2xs",
        className,
      )}
    >
      {title || description || action ? (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-3 pt-2 pb-2.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title ? (
              <h2 className="text-base font-semibold tracking-tight text-on-surface dark:text-zinc-50">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="text-xs text-on-surface-variant dark:text-zinc-400">
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}

      {isLoading ? (
        <div
          className={cn(
            "grid gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200",
            metricLayout,
          )}
          aria-label="Loading statistics"
          role="status"
        >
          {Array.from({ length: skeletonCount }, (_, index) => (
            <div
              key={index}
              className="flex min-w-0 flex-col gap-2.5 bg-white px-4 py-3.5"
            >
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-24 bg-surface-container-high" />
                <Skeleton className="h-3 w-28 bg-surface-container-high" />
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <Skeleton className="h-7 w-20 bg-surface-container-high" />
                <Skeleton className="h-5 w-14 rounded-full bg-surface-container-high" />
              </div>
              <Skeleton className="h-3 w-28 bg-surface-container-high" />
            </div>
          ))}
        </div>
      ) : items.length > 0 ? (
        <div
          className={cn(
            "grid gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200",
            metricLayout,
          )}
        >
          {items.map((item) => (
            <StatCard
              key={item.id}
              {...item}
              className="bg-white"
            />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white px-4 py-3.5">
          <p className="text-sm text-on-surface-variant">
            {emptyMessage}
          </p>
        </div>
      )}
    </section>
  );
}
