import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";

export function ErrorState({
  title,
  message,
  onRetry,
  retrying = false,
  action,
}: {
  title: string;
  message: ReactNode;
  onRetry?: () => void;
  retrying?: boolean;
  action?: ReactNode;
}) {
  return (
    <EmptyState
      icon={<CircleAlert className="text-destructive" />}
      message={(
        <span className="grid gap-1" aria-busy={retrying}>
          <span className="font-medium text-on-surface">{title}</span>
          <span>{message}</span>
        </span>
      )}
      action={action ?? (onRetry ? (
          <Button
            onClick={onRetry}
            variant="outline"
            size="sm"
            disabled={retrying}
            className="border-gray-200 transition-colors hover:border-gray-300 hover:bg-gray-100 hover:text-gray-900 focus-visible:border-gray-400 focus-visible:ring-gray-300"
          >
          {retrying ? "Retrying..." : "Retry"}
        </Button>
      ) : undefined)}
      className="min-h-40 rounded-xl border border-gray-200 bg-white px-5 py-6"
    />
  );
}
