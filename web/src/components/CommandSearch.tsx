"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FileIcon, SearchIcon } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";

export type CommandSearchItem = {
  id: string;
  label: string;
  description?: string;
  badge?: string;
  group?: string;
  href?: string;
  icon?: ReactNode;
  keywords?: string[];
  onSelect?: () => void;
};

export function CommandSearch({
  items,
  placeholder = "Search workspace...",
  inputPlaceholder = "Search pages, tools, and modules...",
  emptyMessage = "No results found.",
  shortcutLabel = "⌘K",
  enableShortcut = true,
  title = "Search",
  description = "Search across your workspace",
  triggerClassName,
}: {
  items: CommandSearchItem[];
  placeholder?: string;
  inputPlaceholder?: string;
  emptyMessage?: string;
  shortcutLabel?: string;
  enableShortcut?: boolean;
  title?: string;
  description?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!enableShortcut) return;
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enableShortcut]);

  const groups = useMemo(() => {
    const map = new Map<string, CommandSearchItem[]>();
    for (const item of items) {
      const key = item.group ?? "Results";
      const existing = map.get(key);
      if (existing) {
        existing.push(item);
      } else {
        map.set(key, [item]);
      }
    }
    return Array.from(map.entries());
  }, [items]);

  function handleSelect(item: CommandSearchItem) {
    setOpen(false);
    if (item.onSelect) {
      item.onSelect();
      return;
    }
    if (item.href) {
      router.push(item.href);
    }
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        variant="outline"
        className={cn(
          "w-56 justify-start border-gray-200 bg-gray-50/80 text-sm font-normal text-gray-500 shadow-none transition-colors transition-transform duration-150 ease-out hover:-translate-y-px hover:bg-gray-100 hover:text-gray-900 active:translate-y-0 focus-visible:ring-2 focus-visible:ring-primary/40 motion-reduce:transition-none",
          triggerClassName,
        )}
      >
        <SearchIcon className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
        <span className="truncate">{placeholder}</span>
        {shortcutLabel ? (
          <Kbd className="ml-auto border border-gray-200 bg-white text-[11px] font-medium text-gray-500">
            {shortcutLabel}
          </Kbd>
        ) : null}
      </Button>

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
      >
        <Command>
          <CommandInput placeholder={inputPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            {groups.map(([heading, groupItems]) => (
              <CommandGroup key={heading} heading={heading}>
                {groupItems.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={[item.label, item.description, item.group, ...(item.keywords ?? [])]
                      .filter(Boolean)
                      .join(" ")}
                    onSelect={() => handleSelect(item)}
                  >
                    <span className="flex size-4 shrink-0 items-center justify-center text-gray-500">
                      {item.icon ?? <FileIcon className="size-4" aria-hidden="true" />}
                    </span>
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="truncate font-medium">{item.label}</span>
                      {item.description ? (
                        <span className="truncate text-xs text-gray-500">
                          {item.description}
                        </span>
                      ) : null}
                    </div>
                    {item.badge && item.badge !== item.group ? (
                      <div className="ml-auto shrink-0" data-slot="command-shortcut">
                        <Badge
                          variant="outline"
                          size="sm"
                          className="border-gray-200 bg-gray-50 text-gray-600"
                        >
                          {item.badge}
                        </Badge>
                      </div>
                    ) : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
