import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Key figures of the page, shown in large numerals. Undefined values are still loading. */
  stats?: { value: number | string | undefined; label: string }[];
  /** Search, filters and buttons that act on the whole page. */
  children?: ReactNode;
}

const padded = (value: number | string | undefined) =>
  value === undefined ? "--" : String(value).padStart(typeof value === "number" ? 2 : 0, "0");

export function PageHeader({ title, description, stats, children }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-1">
      <div className="flex min-w-0 flex-wrap items-center gap-x-10 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-4xl font-light tracking-tight break-words lg:text-5xl">{title}</h1>
          {description && <p className="text-muted-foreground mt-1.5 max-w-2xl text-sm">{description}</p>}
        </div>
        {stats && (
          <dl className="flex flex-wrap gap-x-7 gap-y-2">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-row-reverse items-center gap-2.5">
                <dt className="text-muted-foreground w-min text-xs leading-tight">{stat.label}</dt>
                <dd className="text-4xl font-light tracking-tight tabular-nums">{padded(stat.value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {children && (
        <div className="**:data-[slot=input]:bg-card **:data-[slot=select-trigger]:bg-card **:data-[variant=outline]:bg-card **:data-[slot=button]:hover:bg-surface **:data-[variant=default]:hover:bg-primary/85 flex flex-wrap items-center gap-2 **:data-[slot=button]:h-9 **:data-[slot=button]:rounded-full **:data-[slot=button]:px-4 **:data-[slot=button]:text-sm **:data-[slot=input]:h-9 **:data-[slot=input]:rounded-full **:data-[slot=input]:border-transparent **:data-[slot=select-trigger]:h-9 **:data-[slot=select-trigger]:rounded-full **:data-[slot=select-trigger]:border-transparent **:data-[slot=select-trigger]:px-4 **:data-[variant=outline]:border-transparent">
          {children}
        </div>
      )}
    </div>
  );
}
