import { cn } from "cn";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Job, Pod } from "@/lib/api-client";
import { formatAge, formatDateTime } from "@/lib/k8s-format";

const DAYS = 7;
const MAX_ROWS = 6;
const DAY_MS = 86_400_000;

interface TimelineRow {
  id: string;
  name: string;
  href: string;
  state: "running" | "attention" | "finished";
  start: number;
  end: number;
  detail: string;
}

/** Groups pods by the workload that owns them. A bar starts with the newest pod, so it shows the last change. */
export function buildTimeline(pods: Pod[], jobs: Job[], isHealthy: (pod: Pod) => boolean, now: number): TimelineRow[] {
  const groups = Map.groupBy(
    pods.filter((pod) => pod.owner?.kind !== "Job" && pod.phase !== "Succeeded"),
    (pod) => `${pod.namespace}/${pod.owner ? `${pod.owner.kind}/${pod.owner.name}` : `Pod/${pod.name}`}`,
  );
  const workloads = [...groups].map(([id, group]): TimelineRow => {
    const healthy = group.filter(isHealthy).length;
    return {
      id,
      name: group[0].owner?.name ?? group[0].name,
      href: "/dashboard/workloads",
      state: healthy === group.length ? "running" : "attention",
      start: Math.max(...group.map((pod) => Date.parse(pod.createdAt))),
      end: now,
      detail: `${healthy}/${group.length} ready`,
    };
  });
  const jobRows = jobs
    .filter((job) => job.startTime)
    .map((job): TimelineRow => {
      const state = job.status === "Failed" ? "attention" : job.status === "Complete" ? "finished" : "running";
      return {
        id: `${job.namespace}/Job/${job.name}`,
        name: job.name,
        href: "/dashboard/workloads",
        state,
        start: Date.parse(job.startTime),
        end: job.completionTime ? Date.parse(job.completionTime) : now,
        detail: job.duration ?? job.status,
      };
    });
  return [...workloads, ...jobRows].sort(
    (a, b) => Number(b.state === "attention") - Number(a.state === "attention") || b.start - a.start,
  );
}

const BAR: Record<TimelineRow["state"], string> = {
  running: "bg-primary text-primary-foreground",
  attention: "bg-highlight text-highlight-foreground",
  finished: "hatch bg-foreground/5 text-foreground",
};

const LEGEND: [TimelineRow["state"], string][] = [
  ["running", "Running"],
  ["attention", "Needs attention"],
  ["finished", "Finished"],
];

export function WorkloadTimeline({ rows, now }: { rows: TimelineRow[]; now: number }) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const windowStart = today - (DAYS - 1) * DAY_MS;
  const windowLength = DAYS * DAY_MS;
  const position = (time: number) => Math.min(100, Math.max(0, ((time - windowStart) / windowLength) * 100));
  // Jobs that ended before the first day have no place on the chart.
  const visible = rows.filter((row) => row.end >= windowStart);
  const shown = visible.slice(0, MAX_ROWS);
  const attention = visible.filter((row) => row.state === "attention").length;

  return (
    <Card className="gap-3 px-4.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="text-lg">Workload rhythm</h2>
          <p className="text-muted-foreground text-xs">Since each workload last changed, over the past 7 days</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {LEGEND.map(([state, label]) => (
            <span key={state} className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span className={cn("h-2 w-4 rounded-full", BAR[state])} />
              {label}
            </span>
          ))}
          <Badge className="bg-highlight/50 text-foreground h-7 px-3 font-normal">
            {attention > 0 ? `${attention} to look at` : "All healthy"}
          </Badge>
        </div>
      </div>

      <div className="relative">
        <div className="grid grid-cols-7" aria-hidden="true">
          {Array.from({ length: DAYS }, (_, i) => {
            const day = new Date(windowStart + i * DAY_MS);
            const isToday = i === DAYS - 1;
            return (
              <div
                key={day.getTime()}
                className={cn("py-2 text-center text-xs", isToday ? "font-medium" : "text-muted-foreground")}
              >
                <span className="max-sm:hidden">{day.toLocaleDateString([], { weekday: "short" })} </span>
                {day.getDate()}
              </div>
            );
          })}
        </div>
        <div className="absolute inset-0 grid grid-cols-7" aria-hidden="true">
          {Array.from({ length: DAYS }, (_, i) => (
            <div
              key={i}
              className={
                i === DAYS - 1 ? "bg-surface rounded-2xl" : "border-foreground/10 mt-9 border-r nth-[6]:border-r-0"
              }
            />
          ))}
        </div>
        <div
          aria-hidden="true"
          className="bg-foreground absolute top-9 bottom-4 w-px"
          style={{ left: `${position(now)}%` }}
        />

        <ul className="relative flex min-h-52 flex-col gap-1.5 pt-1">
          {shown.length === 0 && (
            <li className="text-muted-foreground flex h-52 items-center justify-center text-sm">
              No workloads are running
            </li>
          )}
          {shown.map((row) => {
            const left = position(row.start);
            const width = position(row.end) - left;
            // A short bar has no room for its name, which then stands in front of it.
            const isShort = width < 30;
            const label = (
              <>
                {row.state === "attention" && <TriangleAlert className="size-3.5 shrink-0" />}
                <span className="truncate">{row.name}</span>
                <span className="ml-auto shrink-0 pl-2 tabular-nums opacity-80">{row.detail}</span>
              </>
            );
            return (
              <li key={row.id}>
                <Link
                  href={row.href}
                  prefetch={false}
                  title={`${row.name}: since ${formatDateTime(new Date(row.start).toISOString())}`}
                  aria-label={`${row.name}, ${row.detail}, changed ${formatAge(new Date(row.start).toISOString())} ago`}
                  className="group/row focus-visible:ring-ring/50 relative block h-8 rounded-full text-xs outline-none focus-visible:ring-3"
                >
                  {isShort && (
                    <span
                      className="bg-card absolute inset-y-0 flex max-w-1/2 items-center gap-1.5 rounded-full px-2 group-hover/row:underline"
                      style={{ right: `calc(max(${100 - left}%, ${100 - position(row.end)}% + 1rem) + 4px)` }}
                    >
                      {label}
                    </span>
                  )}
                  <span
                    className={cn(
                      "absolute inset-y-0 flex min-w-4 items-center gap-1.5 overflow-hidden rounded-full transition-[filter] group-hover/row:brightness-110",
                      BAR[row.state],
                      !isShort && "px-3",
                    )}
                    style={{ left: `min(${left}%, calc(${position(row.end)}% - 1rem))`, width: `${width}%` }}
                  >
                    {!isShort && label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="relative h-7 whitespace-nowrap">
          <span
            className="bg-primary text-primary-foreground absolute bottom-0 -translate-x-1/2 rounded-full px-2 py-0.5 text-[11px] tabular-nums whitespace-nowrap"
            style={{ left: `clamp(1.5rem, ${position(now)}%, 100% - 1.5rem)` }}
          >
            {new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      </div>
    </Card>
  );
}
