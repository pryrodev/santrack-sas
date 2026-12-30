"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Icon } from "./Icon";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export const fieldCls =
  "w-full bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface focus:outline-hidden focus:ring-2 focus:ring-primary focus:border-transparent font-body-sm text-body-sm";

export const labelCls =
  "block font-label-md text-label-md text-on-surface-variant mb-xs";

/**
 * Generic create dialog. Server actions remain the authorization boundary;
 * TanStack mutations manage pending/error state and optional query invalidation.
 * The action's own `revalidatePath` also refreshes server-rendered regions.
 * server-component list back to the page automatically — the new row shows
 * instantly, no client-side refresh needed. Closes the dialog on success.
 */
export function CrudDialog({
  triggerLabel,
  triggerIcon = "add",
  title,
  submitLabel = "Create",
  action,
  children,
  triggerClassName,
  triggerId,
  description,
  invalidateQueryKey,
  contentClassName,
}: {
  triggerLabel: string;
  triggerIcon?: string;
  title: string;
  submitLabel?: string;
  action: (formData: FormData) => Promise<ActionResult>;
  children: ReactNode;
  triggerClassName?: string;
  triggerId?: string;
  description?: string;
  invalidateQueryKey?: QueryKey;
  contentClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const result = await action(formData);
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: async (result) => {
      if (invalidateQueryKey) await queryClient.invalidateQueries({ queryKey: invalidateQueryKey });
      setOpen(false);
      toast.success(result.message ?? "Changes saved.");
    },
  });
  const pending = mutation.isPending;
  const error = mutation.error?.message ?? null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(new FormData(event.currentTarget));
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!pending) setOpen(nextOpen);
      }}
    >
      <DialogTrigger
        render={
          <Button
            id={triggerId}
            className={triggerClassName ?? "flex-1 md:flex-none gap-2"}
            onClick={() => mutation.reset()}
          />
        }
      >
        <Icon name={triggerIcon} size={18} /> {triggerLabel}
      </DialogTrigger>
      <DialogContent showCloseButton={!pending} className={contentClassName}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          {children}
          <DialogFooter>
            <DialogClose
              render={<Button type="button" variant="outline" disabled={pending} />}
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
