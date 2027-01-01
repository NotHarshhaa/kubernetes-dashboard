import { Bell, CircleCheck } from "lucide-react";

import { CornerLink } from "@/app/(main)/dashboard/_components/stat-card";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ResourceEvent } from "@/lib/api-client";
import { formatTimeAgo } from "@/lib/k8s-format";

export function WarningsCard({ events, error }: { events: ResourceEvent[] | undefined; error: string | null }) {
  const warnings = events?.filter((event) => event.type === "Warning").slice(0, 2);

  return (
    <Card className="min-w-0 gap-3 px-4.5">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-base">Latest warnings</h2>
        <CornerLink href="/dashboard/monitoring" label="Open monitoring" />
      </div>
      {!warnings && error ? (
        <p className="text-muted-foreground flex flex-1 items-center justify-center text-center text-xs">{error}</p>
      ) : !warnings ? (
        <>
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </>
      ) : warnings.length === 0 ? (
        <p className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 py-6 text-xs">
          <CircleCheck className="size-5" />
          No warnings reported
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {warnings.map((event) => (
            <li key={event.id} className="bg-surface flex items-center gap-3 rounded-2xl p-3">
              <span className="bg-highlight text-highlight-foreground flex size-9 shrink-0 items-center justify-center rounded-full">
                <Bell className="size-4" />
              </span>
              <div className="min-w-0 flex-1" title={event.message}>
                <p className="truncate text-sm">{event.involvedObject.name}</p>
                <p className="text-muted-foreground truncate text-xs">
                  {event.reason}, {formatTimeAgo(event.timestamp)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
