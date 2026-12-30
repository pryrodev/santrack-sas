"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { fieldCls, labelCls } from "@/components/CrudDialog";
import { createCompany } from "@/lib/admin/actions";
import { platformCompanyKeys } from "../queryKeys";

type WizardStep = 1 | 2;

export function CreateCompanyWizard() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<WizardStep>(1);
  const [companyName, setCompanyName] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [stepError, setStepError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const formData = new FormData();
      formData.set("company_name", companyName.trim());
      formData.set("currency", currency.trim().toUpperCase());
      formData.set("owner_name", ownerName.trim());
      formData.set("owner_email", ownerEmail.trim());
      formData.set("owner_password", ownerPassword);
      const result = await createCompany(formData);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: platformCompanyKeys.lists() });
      toast.success("Company created");
      reset();
    },
    onError: (error) => toast.error(error.message),
  });

  function reset() {
    setOpen(false);
    setStep(1);
    setCompanyName("");
    setCurrency("USD");
    setOwnerName("");
    setOwnerEmail("");
    setOwnerPassword("");
    setStepError(null);
    mutation.reset();
  }

  function continueToOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedCurrency = currency.trim().toUpperCase();
    if (!companyName.trim()) {
      setStepError("Enter a company name to continue.");
      return;
    }
    if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
      setStepError("Enter a valid three-letter currency code, such as USD.");
      return;
    }
    setCurrency(normalizedCurrency);
    setStepError(null);
    setStep(2);
  }

  function submitOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerName.trim()) {
      setStepError("Enter the company owner’s name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      setStepError("Enter a valid owner email address.");
      return;
    }
    if (ownerPassword.length < 6) {
      setStepError("The temporary password must be at least 6 characters.");
      return;
    }
    setStepError(null);
    mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => nextOpen ? setOpen(true) : reset()}>
      <DialogTrigger render={<Button id="create-company" className="gap-2" />}>
        <Icon name="add_business" size={18} /> Create Company
      </DialogTrigger>
      <DialogContent showCloseButton={!mutation.isPending} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{step === 1 ? "Create a Company" : "Create the Owner Account"}</DialogTitle>
          {step === 2 ? (
            <DialogDescription>This owner can manage people and business operations inside the new workspace.</DialogDescription>
          ) : null}
        </DialogHeader>

        <ol aria-label="Company setup progress" className="grid grid-cols-2 gap-2">
          <li className={`flex items-center gap-2 border-b-2 pb-2 text-xs font-medium ${step === 1 ? "border-primary text-primary" : "border-outline-variant text-on-surface-variant"}`}>
            <span className="inline-flex size-6 items-center justify-center rounded-full border border-current">1</span>
            Workspace details
          </li>
          <li className={`flex items-center gap-2 border-b-2 pb-2 text-xs font-medium ${step === 2 ? "border-primary text-primary" : "border-outline-variant text-on-surface-variant"}`}>
            <span className="inline-flex size-6 items-center justify-center rounded-full border border-current">2</span>
            Owner account
          </li>
        </ol>

        {step === 1 ? (
          <form onSubmit={continueToOwner} className="grid gap-4">
            <div>
              <label className={labelCls} htmlFor="company-name">Company name <span className="text-error">*</span></label>
              <input
                id="company-name"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                required
                autoFocus
                className={fieldCls}
                placeholder="Acme Retail Ltd"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="company-currency">Currency <span className="text-error">*</span></label>
              <input
                id="company-currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
                required
                maxLength={3}
                pattern="[A-Z]{3}"
                className={fieldCls}
                placeholder="USD"
              />
              <p className="mt-1 text-xs text-on-surface-variant">Use the three-letter currency code for this workspace.</p>
            </div>
            {stepError ? <p role="alert" className="text-sm text-destructive">{stepError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset}>Cancel</Button>
              <Button type="submit">Continue</Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={submitOwner} className="grid gap-4">
            <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2.5">
              <p className="text-xs text-on-surface-variant">Workspace</p>
              <p className="mt-0.5 text-sm font-semibold text-on-surface">{companyName.trim()} <span className="font-normal text-on-surface-variant">· {currency}</span></p>
            </div>
            <div>
              <label className={labelCls} htmlFor="owner-name">Owner name <span className="text-error">*</span></label>
              <input id="owner-name" value={ownerName} onChange={(event) => setOwnerName(event.target.value)} required autoFocus className={fieldCls} placeholder="Jane Doe" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="owner-email">Owner email <span className="text-error">*</span></label>
                <input id="owner-email" type="email" value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} required className={fieldCls} placeholder="owner@acme.com" />
              </div>
              <div>
                <label className={labelCls} htmlFor="owner-password">Temporary password <span className="text-error">*</span></label>
                <input id="owner-password" type="password" value={ownerPassword} onChange={(event) => setOwnerPassword(event.target.value)} required minLength={6} className={fieldCls} placeholder="At least 6 characters" />
              </div>
            </div>
            {stepError ? <p role="alert" className="text-sm text-destructive">{stepError}</p> : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={reset} disabled={mutation.isPending}>Cancel</Button>
              <Button type="button" variant="outline" onClick={() => { setStepError(null); setStep(1); }} disabled={mutation.isPending}>Back</Button>
              <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Creating..." : "Create Company"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
