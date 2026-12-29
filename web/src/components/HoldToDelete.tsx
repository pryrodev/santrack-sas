"use client";

import { useEffect, useRef, useState, type ReactElement, type PointerEvent, type KeyboardEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type DeleteActionResult = { ok: true } | { ok: false; error: string };

type HoldToDeleteProps = {
  trigger: ReactElement;
  title: string;
  description: string;
  action: () => Promise<DeleteActionResult | void>;
  buttonLabel?: string;
  successMessage?: string;
  onDeleted?: () => void;
};

const HOLD_DURATION = 1000;

/** Shared AlertDialog confirmation. Pointer and keyboard holds take one second. */
export function HoldToDelete({
  trigger,
  title,
  description,
  action,
  buttonLabel = "Hold to delete",
  successMessage = "Deleted.",
  onDeleted,
}: HoldToDeleteProps) {
  const [open, setOpen] = useState(false);
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const completedRef = useRef(false);
  const keyboardGestureRef = useRef(false);

  const mutation = useMutation({
    mutationFn: async () => {
      const result = await action();
      if (result && !result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      setOpen(false);
      setProgress(0);
      toast.success(successMessage);
      if (onDeleted) onDeleted();
      else router.refresh();
    },
    onError: (error: Error) => {
      completedRef.current = false;
      setProgress(0);
      toast.error(error.message);
    },
  });

  function clearHold(reset = true) {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    timerRef.current = null;
    progressTimerRef.current = null;
    setHolding(false);
    if (reset && !completedRef.current) setProgress(0);
  }

  function startHold() {
    if (mutation.isPending || timerRef.current) return;
    completedRef.current = false;
    startedAtRef.current = performance.now();
    setHolding(true);
    setProgress(0);
    progressTimerRef.current = setInterval(() => {
      const nextProgress = Math.min(100, ((performance.now() - startedAtRef.current) / HOLD_DURATION) * 100);
      setProgress(nextProgress);
    }, 40);
    timerRef.current = setTimeout(() => {
      clearHold(false);
      completedRef.current = true;
      setProgress(100);
      mutation.mutate();
    }, HOLD_DURATION);
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    startHold();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if ((event.key !== "Enter" && event.key !== " ") || event.repeat) return;
    event.preventDefault();
    keyboardGestureRef.current = true;
    startHold();
  }

  function onKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    clearHold();
    setTimeout(() => { keyboardGestureRef.current = false; }, 0);
  }

  function onConfirmClick(event: MouseEvent<HTMLButtonElement>) {
    // Screen readers and voice control may activate a button without pointer or
    // key events. The AlertDialog itself remains the explicit confirmation step.
    if (event.detail === 0 && !keyboardGestureRef.current && !mutation.isPending) {
      completedRef.current = true;
      mutation.mutate();
    }
  }

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressTimerRef.current) clearInterval(progressTimerRef.current);
  }, []);

  return (
    <AlertDialog.Root open={open} onOpenChange={(nextOpen) => {
      if (mutation.isPending) return;
      setOpen(nextOpen);
      if (!nextOpen) clearHold();
    }}>
      <AlertDialog.Trigger render={trigger} />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/20 backdrop-blur-xs" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 grid w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-gray-200 bg-white p-5 text-sm text-on-surface shadow-lg outline-none">
          <div className="grid gap-1">
            <AlertDialog.Title className="font-semibold tracking-tight">{title}</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-on-surface-variant">{description}</AlertDialog.Description>
          </div>
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {holding ? "Keep holding to confirm..." : "Hold the delete button for 1 second to confirm."}
          </p>
          {holding && (
            <div
              role="progressbar"
              aria-label="Delete confirmation progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.floor(progress)}
              className="h-1 overflow-hidden rounded-full bg-muted"
            >
              <span className="block h-full origin-left bg-destructive" style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <AlertDialog.Close render={<Button type="button" variant="outline" disabled={mutation.isPending} />}>Cancel</AlertDialog.Close>
            <Button
              type="button"
              variant="destructive"
              disabled={mutation.isPending}
              onPointerDown={onPointerDown}
              onPointerUp={() => clearHold()}
              onPointerCancel={() => clearHold()}
              onPointerLeave={() => clearHold()}
              onKeyDown={onKeyDown}
              onKeyUp={onKeyUp}
              onClick={onConfirmClick}
              className="touch-none select-none bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/40"
            >
              {mutation.isPending ? "Deleting..." : holding ? "Keep holding..." : buttonLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
