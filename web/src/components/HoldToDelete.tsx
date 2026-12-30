"use client";

import { useEffect, useRef, useState, type ReactElement, type PointerEvent, type KeyboardEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type DeleteActionResult = { ok: true } | { ok: false; error: string };

type HoldToDeleteProps = {
  trigger?: ReactElement;
  title: string;
  description: string;
  action: () => Promise<DeleteActionResult | void>;
  actionLabel?: string;
  buttonLabel?: string;
  successMessage?: string;
  onDeleted?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const HOLD_DURATION = 1200;

/** Shared AlertDialog confirmation. Pointer and keyboard holds take 1.2 seconds. */
export function HoldToDelete({
  trigger,
  title,
  description,
  action,
  actionLabel = "delete",
  buttonLabel,
  successMessage = "Deleted.",
  onDeleted,
  open: controlledOpen,
  onOpenChange,
}: HoldToDeleteProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  function setOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }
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
  const confirmationLabel = mutation.isPending
    ? `${actionLabel[0].toUpperCase()}${actionLabel.slice(1)}...`
    : buttonLabel ?? `Hold to ${actionLabel}`;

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
      {trigger ? <AlertDialog.Trigger render={trigger} /> : null}
      <AlertDialog.Portal>
        {/* Base UI owns this fixed backdrop so the confirmation covers the viewport. */}
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/20 backdrop-blur-xs" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 grid w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-gray-200 bg-white p-5 text-sm text-on-surface shadow-lg outline-none">
          <div className="grid gap-1">
            <AlertDialog.Title className="font-semibold tracking-tight">{title}</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-on-surface-variant">{description}</AlertDialog.Description>
          </div>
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
              className="relative isolate overflow-hidden touch-none select-none border-error/40 bg-white text-error hover:border-error/60 hover:bg-error/5 active:bg-error/10 focus-visible:border-error/50 focus-visible:ring-error/30 motion-reduce:transition-none"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 z-0 bg-error ${holding ? "duration-75 ease-linear" : "duration-200 ease-out"} transition-[width] motion-reduce:transition-none`}
                style={{ width: holding ? `${progress}%` : "0%" }}
              />
              <span className="relative z-10">{confirmationLabel}</span>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center whitespace-nowrap text-on-error ${holding ? "duration-75 ease-linear" : "duration-200 ease-out"} transition-[clip-path] motion-reduce:transition-none`}
                style={{ clipPath: `inset(0 ${100 - (holding ? progress : 0)}% 0 0)` }}
              >
                {confirmationLabel}
              </span>
              {holding ? <span
                role="progressbar"
                aria-label={`${actionLabel[0].toUpperCase()}${actionLabel.slice(1)} confirmation progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.floor(progress)}
                className="sr-only"
              /> : null}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
