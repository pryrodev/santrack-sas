import type { ReactNode } from "react";
import { cn } from "cn";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";

export function EmptyState({
  icon,
  message,
  action,
  className,
}: {
  icon: ReactNode;
  message: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <Empty className={cn("min-h-48 w-full", className)}>
      <EmptyHeader className="w-full max-w-none">
        <EmptyMedia variant="default" aria-hidden="true" className="text-on-surface-variant [&_svg]:size-12">
          {icon}
        </EmptyMedia>
        <EmptyDescription className="w-full max-w-none text-on-surface-variant">
          {message}
        </EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
