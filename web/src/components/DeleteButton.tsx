"use client";

import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui/button";
import { HoldToDelete } from "@/components/HoldToDelete";

export type ActionResult = { ok: true } | { ok: false; error: string };

export function DeleteButton({
  id,
  action,
  confirmLabel = "This cannot be undone.",
  title = "Delete",
  size = 18,
}: {
  id: string;
  action: (id: string) => Promise<ActionResult>;
  confirmLabel?: string;
  title?: string;
  size?: number;
}) {
  return (
    <HoldToDelete
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={title}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Icon name="delete" size={size} />
        </Button>
      }
      title={`${title} this item?`}
      description={confirmLabel}
      action={() => action(id)}
    />
  );
}
