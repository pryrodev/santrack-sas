"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { completeBusinessOnboarding } from "./actions";
import { recommendModules } from "./recommendModules";
import type { BusinessProfileAnswers, BusinessType, OnboardingModule, TeamSizeRange } from "./types";

const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  retail: "Retail",
  wholesale: "Wholesale",
  ecommerce: "Online business",
  services: "Services",
  food_hospitality: "Food and hospitality",
  other: "Other",
};

const TEAM_SIZE_LABELS: Record<TeamSizeRange, string> = {
  solo: "Just me",
  "2_10": "2–10 people",
  "11_50": "11–50 people",
  "51_plus": "More than 50 people",
};

export function BusinessOnboarding({
  workspaceName,
  modules,
}: {
  workspaceName: string;
  modules: OnboardingModule[];
}) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [answers, setAnswers] = useState<BusinessProfileAnswers>({
    businessType: "retail",
    tracksInventory: false,
    usesSuppliers: false,
    managesFinances: true,
    teamSizeRange: "solo",
    wantsLoyalty: false,
  });
  const [selectedModuleKeys, setSelectedModuleKeys] = useState<string[]>([]);
  const recommendedModuleKeys = useMemo(() => recommendModules(answers, modules), [answers, modules]);
  const coreModuleAvailable = modules.some((module) => module.key === "sales_management");

  const mutation = useMutation({
    mutationFn: async () => {
      const result = await completeBusinessOnboarding(answers, selectedModuleKeys);
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: () => {
      toast.success("Workspace setup complete.");
      router.replace("/dashboard");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function continueToModules() {
    setSelectedModuleKeys(recommendedModuleKeys);
    setStep(2);
  }

  function toggleModule(moduleKey: string, checked: boolean) {
    setSelectedModuleKeys((current) => checked
      ? [...new Set([...current, moduleKey])]
      : current.filter((key) => key !== moduleKey));
  }

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-52px)] w-full max-w-3xl items-start justify-center p-md md:p-lg">
      <div className="grid w-full gap-5">
        <header className="grid gap-1">
          <p className="text-sm font-medium text-primary">Workspace setup</p>
          <h1 className="font-headline-xl text-headline-xl text-on-surface">Set up {workspaceName}</h1>
          <p className="text-sm text-on-surface-variant">Tell SANTRACK how your business works so we can suggest the right modules.</p>
        </header>

        <Card size="sm">
          <CardHeader className="grid gap-4">
            <ol aria-label="Workspace setup progress" className="grid grid-cols-2 gap-3">
              <li aria-current={step === 1 ? "step" : undefined} className={`border-b-2 pb-2 text-xs font-medium ${step === 1 ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>
                1. Business profile
              </li>
              <li aria-current={step === 2 ? "step" : undefined} className={`border-b-2 pb-2 text-xs font-medium ${step === 2 ? "border-primary text-primary" : "border-border text-muted-foreground"}`}>
                2. Module selection
              </li>
            </ol>
            <div className="grid gap-1">
              <CardTitle>{step === 1 ? "About your business" : "Review your modules"}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {step === 1
                  ? "A few details help us recommend useful tools. You can review the suggestions before they’re saved."
                  : "These suggestions come from your answers. You can change any optional module before finishing."}
              </p>
            </div>
          </CardHeader>

          {step === 1 ? (
            <CardContent className="grid gap-5">
              <Field label="Business type">
                <Select
                  value={answers.businessType}
                  onValueChange={(value) => {
                    if (value && value in BUSINESS_TYPE_LABELS) {
                      setAnswers((current) => ({ ...current, businessType: value as BusinessType }));
                    }
                  }}
                >
                  <SelectTrigger className="w-full" aria-label="Business type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(BUSINESS_TYPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <div className="grid gap-2">
                <p className="text-sm font-medium text-on-surface">How do you operate?</p>
                <AnswerCheckbox
                  checked={answers.tracksInventory}
                  onCheckedChange={(checked) => setAnswers((current) => ({ ...current, tracksInventory: checked }))}
                  title="Track products or stock"
                  description="Include products, stock levels, and warehouses."
                />
                <AnswerCheckbox
                  checked={answers.usesSuppliers}
                  onCheckedChange={(checked) => setAnswers((current) => ({ ...current, usesSuppliers: checked }))}
                  title="Buy goods or supplies from vendors"
                  description="Include suppliers, purchase orders, and receiving."
                />
                <AnswerCheckbox
                  checked={answers.managesFinances}
                  onCheckedChange={(checked) => setAnswers((current) => ({ ...current, managesFinances: checked }))}
                  title="Manage income and expenses in SANTRACK"
                  description="Include accounts, transactions, and financial records."
                />
                <AnswerCheckbox
                  checked={answers.wantsLoyalty}
                  onCheckedChange={(checked) => setAnswers((current) => ({ ...current, wantsLoyalty: checked }))}
                  title="Offer customer loyalty rewards"
                  description="Include points, rewards, and loyalty programs."
                />
              </div>

              <Field label="Team size">
                <Select
                  value={answers.teamSizeRange}
                  onValueChange={(value) => {
                    if (value && value in TEAM_SIZE_LABELS) {
                      setAnswers((current) => ({ ...current, teamSizeRange: value as TeamSizeRange }));
                    }
                  }}
                >
                  <SelectTrigger className="w-full" aria-label="Team size">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TEAM_SIZE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">This helps us decide whether to suggest workforce tools.</p>
              </Field>
            </CardContent>
          ) : (
            <CardContent className="grid gap-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted-foreground sm:grid-cols-3">
                <SummaryItem label="Business" value={BUSINESS_TYPE_LABELS[answers.businessType]} />
                <SummaryItem label="Stock tracking" value={answers.tracksInventory ? "Yes" : "No"} />
                <SummaryItem label="Suppliers" value={answers.usesSuppliers ? "Yes" : "No"} />
                <SummaryItem label="Finance" value={answers.managesFinances ? "Yes" : "No"} />
                <SummaryItem label="Team" value={TEAM_SIZE_LABELS[answers.teamSizeRange]} />
                <SummaryItem label="Loyalty" value={answers.wantsLoyalty ? "Yes" : "No"} />
              </dl>

              {modules.length ? (
                <div className="grid gap-2">
                  {modules.map((module) => {
                    const recommended = recommendedModuleKeys.includes(module.key);
                    const required = module.key === "sales_management";
                    const checked = selectedModuleKeys.includes(module.key);
                    return (
                      <div key={module.key} className="flex items-start gap-3 rounded-lg border border-border px-3 py-3 transition-colors hover:bg-muted/50">
                        <Checkbox
                          id={`module-${module.key}`}
                          checked={checked}
                          disabled={required || mutation.isPending}
                          onCheckedChange={(value) => toggleModule(module.key, value === true)}
                          className="mt-0.5"
                        />
                        <label htmlFor={`module-${module.key}`} className="grid min-w-0 flex-1 cursor-pointer gap-1">
                          <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-on-surface">
                            {module.name}
                            {required ? <StatusBadge tone="info">Core</StatusBadge> : recommended ? <StatusBadge tone="success">Recommended</StatusBadge> : null}
                          </span>
                          <span className="text-xs text-muted-foreground">{module.description}</span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No business modules are currently available. You can finish setup and ask your SANTRACK administrator about module access.</p>
              )}
              {coreModuleAvailable ? (
                <p className="text-xs text-muted-foreground">Sales Management is included as a core module. Other selections can be changed later by your platform administrator.</p>
              ) : null}
            </CardContent>
          )}

          <CardFooter className="justify-between gap-2">
            {step === 1 ? (
              <span className="text-xs text-muted-foreground">Step 1 of 2</span>
            ) : (
              <Button type="button" variant="outline" onClick={() => setStep(1)} disabled={mutation.isPending}>Back</Button>
            )}
            {step === 1 ? (
              <Button type="button" onClick={continueToModules}>Continue</Button>
            ) : (
              <Button
                type="button"
                disabled={mutation.isPending || (coreModuleAvailable && !selectedModuleKeys.includes("sales_management"))}
                onClick={() => mutation.mutate()}
              >
                {mutation.isPending ? "Saving setup…" : "Finish setup"}
              </Button>
            )}
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium text-on-surface">{label}</p>
      {children}
    </div>
  );
}

function AnswerCheckbox({
  checked,
  onCheckedChange,
  title,
  description,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  title: string;
  description: string;
}) {
  const checkboxId = `answer-${title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border px-3 py-3 transition-colors hover:bg-muted/50">
      <Checkbox id={checkboxId} checked={checked} onCheckedChange={(value) => onCheckedChange(value === true)} className="mt-0.5" />
      <label htmlFor={checkboxId} className="grid cursor-pointer gap-1">
        <span className="text-sm font-medium text-on-surface">{title}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </label>
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt>{label}</dt>
      <dd className="text-sm font-medium text-on-surface">{value}</dd>
    </div>
  );
}
