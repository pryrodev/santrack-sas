"use client";

import { useState } from "react";
import Link from "next/link";
import { PencilIcon } from "lucide-react";
import { cn } from "cn";
import { Icon } from "./Icon";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export type AppLauncherItem = {
  id: string;
  label: string;
  href: string;
  icon: string;
  disabled?: boolean;
};

export function AppLauncher({
  favorites,
  more = [],
  title = "Your modules",
  moreTitle = "Available modules",
  manageHref = "/workspace",
  className,
}: {
  favorites: AppLauncherItem[];
  more?: AppLauncherItem[];
  title?: string;
  moreTitle?: string;
  manageHref?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Open modules launcher"
        title="Modules"
        className={cn(
          "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
          open && "bg-gray-100 text-gray-900",
          className,
        )}
      >
        <Icon name="apps" size={20} />
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={12}
        className="w-[312px] gap-1.5 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg ring-0"
      >
        {/* Inner concentric white card — enabled workspace modules */}
        <div className="rounded-[8px] border border-gray-200 bg-white p-2.5">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-gray-700">{title}</span>
            {manageHref ? (
              <Link
                href={manageHref}
                onClick={() => setOpen(false)}
                title="Manage modules"
                aria-label="Manage modules"
                className="inline-flex size-7 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900"
              >
                <PencilIcon className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          {favorites.length > 0 ? (
            <div className="grid grid-cols-3 gap-1">
              {favorites.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="group flex min-w-0 flex-col items-center gap-1.5 rounded-lg px-1.5 py-2.5 text-center transition-colors hover:bg-gray-100"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg border border-gray-200 bg-gray-50/80 text-primary transition-colors group-hover:bg-white">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <span className="w-full truncate text-xs font-medium text-gray-700 group-hover:text-gray-900">
                    {item.label}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="px-1 py-4 text-center text-xs text-gray-500">
              No modules enabled yet.
            </p>
          )}
        </div>

        {more.length > 0 ? (
          <div className="px-1.5 pt-1 pb-1.5">
            <p className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              {moreTitle}
            </p>
            <div className="grid max-h-44 grid-cols-3 gap-1 overflow-y-auto">
              {more.map((item) =>
                item.disabled ? (
                  <div
                    key={item.id}
                    title={`${item.label} — not enabled`}
                    className="flex min-w-0 cursor-not-allowed flex-col items-center gap-1.5 rounded-lg px-1.5 py-2 text-center opacity-55"
                  >
                    <span className="flex size-9 items-center justify-center rounded-lg border border-dashed border-gray-300 bg-white text-gray-400">
                      <Icon name={item.icon} size={18} />
                    </span>
                    <span className="w-full truncate text-xs font-medium text-gray-500">
                      {item.label}
                    </span>
                  </div>
                ) : (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="group flex min-w-0 flex-col items-center gap-1.5 rounded-lg px-1.5 py-2 text-center transition-colors hover:bg-white"
                  >
                    <span className="flex size-9 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition-colors group-hover:text-primary">
                      <Icon name={item.icon} size={18} />
                    </span>
                    <span className="w-full truncate text-xs font-medium text-gray-600 group-hover:text-gray-900">
                      {item.label}
                    </span>
                  </Link>
                ),
              )}
            </div>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
