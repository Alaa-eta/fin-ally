import type { ReactNode } from "react";

interface PanelProps {
  title: string;
  area: string;
  aside?: ReactNode;
  children: ReactNode;
}

/** One tile of the workspace grid, with a slim title row. */
export function Panel({ title, area, aside, children }: PanelProps) {
  return (
    <section aria-label={title} style={{ gridArea: area }} className="flex min-h-0 min-w-0 flex-col bg-panel">
      <header className="flex h-8 shrink-0 items-center justify-between gap-3 px-3">
        <h2 className="font-medium text-ink">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="m-auto max-w-72 px-4 py-6 text-center text-dim">{children}</p>;
}
