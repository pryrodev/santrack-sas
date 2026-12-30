"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { MoreHorizontal, Pencil, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { HoldToDelete } from "@/components/HoldToDelete";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { revokePlatformAdminAccess, updatePlatformAdmin } from "@/lib/admin/actions";
import type { PlatformAdminRow, PlatformRoleDefinition } from "@/lib/admin/data";
import type { PlatformRole } from "@/lib/admin/permissions";

export function PlatformAdminActions({ admin, roleDefinitions }: { admin: PlatformAdminRow; roleDefinitions: PlatformRoleDefinition[] }) {
  const [editing, setEditing] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const router = useRouter();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={`Manage ${admin.name}`} className="hover:bg-primary/10 hover:text-primary aria-expanded:bg-primary/10 aria-expanded:text-primary" />}>
          <MoreHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem
            onClick={() => setEditing(true)}
            className="text-secondary transition-colors duration-200 hover:bg-secondary/10 hover:text-secondary data-[highlighted]:bg-secondary/10 data-[highlighted]:text-secondary active:bg-secondary/15 motion-reduce:transition-none"
          >
            <Pencil aria-hidden="true" /> Edit
          </DropdownMenuItem>
          {!admin.isSelf ? <>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setRevoking(true)}
            className="text-error transition-colors duration-200 hover:bg-error/10 hover:text-error data-[highlighted]:bg-error/10 data-[highlighted]:text-error active:bg-error/15 motion-reduce:transition-none"
          >
            <ShieldOff aria-hidden="true" /> Revoke
          </DropdownMenuItem>
          </> : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {!admin.isSelf ? <HoldToDelete
        open={revoking}
        onOpenChange={setRevoking}
        actionLabel="revoke"
        title="Revoke administrator access?"
        description={`${admin.name} will lose all SANTRACK administrator roles. Their account and any business workspace access will remain active.`}
        action={() => revokePlatformAdminAccess(admin.userId)}
        successMessage="Administrator access revoked. Their SANTRACK account remains active."
      /> : null}
      <PlatformAdminEditSheet admin={admin} roleDefinitions={roleDefinitions} open={editing} onOpenChange={setEditing} />
    </>
  );
}

function PlatformAdminEditSheet({
  admin,
  roleDefinitions,
  open,
  onOpenChange,
}: {
  admin: PlatformAdminRow;
  roleDefinitions: PlatformRoleDefinition[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [roles, setRoles] = useState<PlatformRole[]>(admin.roles);
  const router = useRouter();
  useEffect(() => {
    if (open) setRoles(admin.roles);
  }, [admin.roles, open]);
  const mutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const result = await updatePlatformAdmin(formData);
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: (result) => {
      onOpenChange(false);
      toast.success(result.message ?? "Administrator updated.");
      router.refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("user_id", admin.userId);
    formData.delete("roles");
    roles.forEach((role) => formData.append("roles", role));
    mutation.mutate(formData);
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!mutation.isPending) onOpenChange(nextOpen);
    }}>
      <DialogContent
        showCloseButton={!mutation.isPending}
        className="left-auto right-0 top-0 h-dvh max-h-dvh w-[min(32rem,100vw)] max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-none p-0 sm:rounded-none"
      >
        <DialogHeader className="border-b border-gray-200 px-5 py-5 pr-14">
          <DialogTitle>Edit administrator</DialogTitle>
          <DialogDescription>Update their name and SANTRACK roles.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="grid min-h-0 gap-5 overflow-y-auto p-5">
            <div className="grid gap-2">
              <label htmlFor={`admin-name-${admin.userId}`} className="text-sm font-medium">Full name</label>
              <Input id={`admin-name-${admin.userId}`} name="full_name" defaultValue={admin.name} maxLength={120} required />
            </div>
            <div className="grid gap-2">
              <span className="text-sm font-medium">Email address</span>
              <Input value={admin.email} readOnly aria-label="Email address" />
              <p className="text-xs text-muted-foreground">Email changes are managed by the user from their account.</p>
            </div>
            <fieldset className="grid gap-3">
              <legend className="text-sm font-medium">Roles</legend>
              <div className="grid gap-2">
                {roleDefinitions.map((role) => (
                  <label key={role.key} className="flex items-center gap-3 rounded-lg border border-outline-variant px-3 py-2.5 text-sm transition-colors hover:bg-muted/50">
                    <Checkbox
                      disabled={admin.isSelf && roles.includes(role.key)}
                      checked={roles.includes(role.key)}
                      onCheckedChange={(checked) => setRoles((current) => checked
                        ? [...new Set([...current, role.key])]
                        : current.filter((item) => item !== role.key))}
                    />
                    <span>{role.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <DialogFooter className="mt-auto">
            <DialogClose render={<Button type="button" variant="outline" disabled={mutation.isPending} />}>Cancel</DialogClose>
            <Button type="submit" disabled={mutation.isPending || roles.length === 0}>
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
