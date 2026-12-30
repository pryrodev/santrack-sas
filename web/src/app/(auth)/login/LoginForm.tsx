"use client";

import { useActionState } from "react";
import { Icon } from "@/components/Icon";
import { signIn, type AuthActionState } from "@/lib/auth/actions";

const initialState: AuthActionState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, initialState);

  return (
    <>
      {state.error ? (
        <div role="alert" className="mb-md rounded-lg border border-error/30 bg-error-container/40 px-md py-sm font-body-sm text-body-sm text-on-error-container">
          {state.error}
        </div>
      ) : null}

      <form action={formAction} className="space-y-md">
        <Field id="email" label="Work Email" icon="mail" type="email" placeholder="admin@company.com" />
        <Field id="password" label="Password" icon="lock" type="password" placeholder="Enter your password" />

        <div className="mt-sm flex items-center justify-between">
          <div className="flex items-center">
            <input
              className="h-4 w-4 rounded-sm border-outline-variant bg-surface text-primary-container focus:ring-primary-container"
              id="remember-me"
              name="remember-me"
              type="checkbox"
            />
            <label className="ml-2 block font-body-sm text-body-sm text-on-surface-variant" htmlFor="remember-me">
              Remember me
            </label>
          </div>
          <a className="font-label-md text-label-md text-primary transition-colors hover:text-on-primary-container" href="#">
            Forgot password?
          </a>
        </div>

        <div className="mt-lg">
          <button
            className="w-full rounded-lg border border-transparent bg-primary-container px-4 py-sm font-label-md text-label-md text-on-primary shadow-xs transition-colors hover:bg-primary focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-primary-container active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={pending}
          >
            {pending ? "Signing in…" : "Sign in to Workspace"}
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
}: {
  id: string;
  label: string;
  icon: string;
  type: string;
  placeholder: string;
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
          autoComplete={id === "email" ? "email" : "current-password"}
        />
      </div>
    </div>
  );
}
