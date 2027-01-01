import { cn } from "cn";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const ROUND = "bg-foreground/6 flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4";

/** The round arrow in the corner of a card that leads to the full screen. */
export function CornerLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={label}
      className={cn(
        ROUND,
        "hover:bg-primary hover:text-primary-foreground focus-visible:ring-ring/50 transition-colors outline-none focus-visible:ring-3",
      )}
    >
      <ArrowUpRight />
    </Link>
  );
}

interface StatCardProps {
  label: string;
  icon?: LucideIcon;
  /** Undefined shows a placeholder until the value is known. */
  value: ReactNode;
  unit?: string;
  note?: ReactNode;
  /** Takes the place of the icon in the top right corner. */
  corner?: ReactNode;
  /** Turns the corner into a link to the screen with the details. */
  href?: string;
  /** A small visual below the number. */
  children?: ReactNode;
  className?: string;
}

export function StatCard({ label, icon: Icon, value, unit, note, corner, href, children, className }: StatCardProps) {
  return (
    <Card className={cn("min-w-0 gap-2 px-4.5", className)}>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <p className="truncate text-base">{label}</p>
        {corner ??
          (href ? (
            <CornerLink href={href} label={`Open ${label.toLowerCase()}`} />
          ) : (
            Icon && (
              <span className={ROUND}>
                <Icon />
              </span>
            )
          ))}
      </div>
      {value === undefined ? (
        <Skeleton className="h-10 w-28" />
      ) : (
        <p className="text-4xl font-light tracking-tight">
          {value}
          {unit && <span className="text-muted-foreground ml-1.5 text-sm font-normal tracking-normal">{unit}</span>}
        </p>
      )}
      {children && <div className="mt-auto pt-2">{children}</div>}
      {note && <p className="text-muted-foreground text-xs">{note}</p>}
    </Card>
  );
}

const clamp = (value: number) => Math.min(100, Math.max(0, value));

/** Share of a whole: a solid bar for the part in use and a hatched one for the rest. */
export function Meter({
  value,
  label,
  highlight = false,
  className,
}: {
  value: number;
  label: string;
  /** Marks a value that needs attention. */
  highlight?: boolean;
  className?: string;
}) {
  const share = clamp(value);
  return (
    <div className={cn("relative flex h-2.5 w-full gap-0.5", className)}>
      {/* Browsers draw their own bar for meter, so it only serves screen readers. */}
      <meter aria-label={label} min={0} max={100} value={Math.round(share)} className="sr-only" />
      {share > 0 && (
        <div
          className={cn(
            "min-w-1.5 rounded-full transition-[width] duration-300",
            highlight ? "bg-highlight" : "bg-primary",
          )}
          style={{ width: `${share}%` }}
        />
      )}
      {share < 100 && <div className="hatch bg-foreground/5 min-w-0 flex-1 rounded-full" />}
    </div>
  );
}

const MAX_SEGMENTS = 10;

/** One segment per replica or container. Long lists become a plain meter. */
export function SegmentBar({ ready, total, label }: { ready: number; total: number; label: string }) {
  if (total === 0 || total > MAX_SEGMENTS) {
    return <Meter value={total === 0 ? 0 : (ready / total) * 100} label={label} />;
  }
  return (
    <div role="img" aria-label={label} className="flex h-2.5 gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("flex-1 rounded-full", i < ready ? "bg-primary" : "hatch bg-foreground/5")} />
      ))}
    </div>
  );
}
