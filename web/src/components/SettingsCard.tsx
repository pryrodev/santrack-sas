import type { ReactNode } from "react";

export function SettingsCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface shadow-xs">
      <header className="border-b border-outline-variant/30 bg-surface-bright p-lg">
        <h2 className="font-headline-lg text-headline-lg text-on-surface">{title}</h2>
        <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant">{subtitle}</p>
      </header>
      {children}
    </section>
  );
}
