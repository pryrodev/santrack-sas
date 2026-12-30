"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Icon } from "@/components/Icon";

export function PasswordField() {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label
        className="mb-xs block font-label-md text-label-md text-on-surface-variant"
        htmlFor="password"
      >
        Password
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-sm text-outline">
          <Icon name="lock" size={20} />
        </span>
        <input
          autoComplete="current-password"
          className="block w-full rounded-lg border-outline-variant bg-surface py-sm pl-[36px] pr-11 font-body-sm text-body-sm text-on-surface shadow-xs transition-shadow hover:bg-surface-container-low focus:border-primary-container focus:ring-primary-container"
          id="password"
          name="password"
          placeholder="••••••••"
          required
          type={visible ? "text" : "password"}
        />
        <button
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-on-surface-variant hover:text-on-surface focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-container"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
        </button>
      </div>
    </div>
  );
}
