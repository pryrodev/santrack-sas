import type { ReactNode } from "react";
import { Badge } from "@/components/reui/badge";

export type StatusTone = "success" | "info" | "warning" | "danger" | "neutral";

const styles: Record<StatusTone, { variant: "success-light" | "info-light" | "warning-light" | "destructive-light" | "outline"; dot: string }> = {
  success: { variant: "success-light", dot: "bg-success" },
  info: { variant: "info-light", dot: "bg-info" },
  warning: { variant: "warning-light", dot: "bg-warning" },
  danger: { variant: "destructive-light", dot: "bg-destructive" },
  neutral: { variant: "outline", dot: "bg-gray-400" },
};

export function StatusBadge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: StatusTone;
  className?: string;
}) {
  const style = styles[tone];

  return (
    <Badge variant={style.variant} size="status" radius="status" className={className}>
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${style.dot}`} />
      {children}
    </Badge>
  );
}
