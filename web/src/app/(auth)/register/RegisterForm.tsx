"use client";

import { useActionState } from "react";
import { Icon } from "@/components/Icon";
import { signUp, type AuthActionState } from "@/lib/auth/actions";

const initialState: AuthActionState = {};

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(signUp, initialState);

  return (
    <>
      {state.error ? (
        <div role="alert" className="mb-md rounded-lg border border-error/30 bg-error-container/40 px-md py-sm font-body-sm text-body-sm text-on-error-container">
          {state.error}
        </div>
      ) : null}
      {state.message ? (
        <div role="status" className="mb-md rounded-lg border border-primary/30 bg-primary-container/20 px-md py-sm font-body-sm text-body-sm text-on-primary-container">
          {state.message}
        </div>
      ) : null}

      <form action={formAction} className="space-y-md">
        <Field id="full_name" label="Full Name" icon="person" type="text" placeholder="Jane Doe" autoComplete="name" />
        <Field id="company_name" label="Company / Workspace Name" icon="business" type="text" placeholder="Acme Corp" />
        <Field id="email" label="Work Email" icon="mail" type="email" placeholder="admin@company.com" autoComplete="email" />
        <Field id="password" label="Password" icon="lock" type="password" placeholder="Create a password" autoComplete="new-password" />

        <div className="mt-lg">
          <button
            className="w-full rounded-lg border border-transparent bg-primary-container px-4 py-sm font-label-md text-label-md text-on-primary shadow-xs transition-colors hover:bg-primary focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-primary-container active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={pending}
          >
            {pending ? "Creating workspace…" : "Create Workspace"}
          </button>
        </div>
      </form>
    </>
  );
}

function Field({
  id,
  label,
  icon,
  type,
  placeholder,
  autoComplete,
}: {
  id: string;
  label: string;
  icon: string;
  type: string;
  placeholder: string;
  autoComplete?: string;
}) {
  return (
    <div>
      <label className="mb-xs block font-label-md text-label-md text-on-surface-variant" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-sm text-outline">
          <Icon name={icon} size={20} />
        </span>
        <input
          className="block w-full rounded-lg border border-outline-variant bg-surface py-sm pl-[36px] pr-sm font-body-sm text-body-sm text-on-surface shadow-xs transition-shadow hover:bg-surface-container-low focus:border-primary-container focus:ring-primary-container"
          id={id}
          name={id}
          placeholder={placeholder}
          required
          type={type}
          autoComplete={autoComplete}
        />
      </div>
    </div>
  );
}
