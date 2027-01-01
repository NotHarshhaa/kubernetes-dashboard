import { cn } from "cn";
import { TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";

type StatusTone = "running" | "pending" | "failed" | "unknown" | "succeeded";

const toneClasses: Record<StatusTone, string> = {
  running: "bg-foreground/8 text-foreground",
  succeeded: "bg-foreground/8 text-foreground",
  pending: "border-muted-foreground/60 border-dashed bg-transparent text-foreground",
  failed: "bg-highlight text-highlight-foreground",
  unknown: "bg-muted text-muted-foreground",
};

const STATUS_ALIASES: Record<string, StatusTone> = {
  running: "running",
  ready: "running",
  active: "running",
  available: "running",
  unavailable: "failed",
  programmed: "running",
  accepted: "running",
  succeeded: "succeeded",
  complete: "succeeded",
  completed: "succeeded",
  bound: "succeeded",
  deployed: "succeeded",
  superseded: "unknown",
  synced: "running",
  healthy: "running",
  serving: "running",
  training: "running",
  uninstalled: "unknown",
  pending: "pending",
  reconciling: "pending",
  containercreating: "pending",
  podinitializing: "pending",
  progressing: "pending",
  scaling: "pending",
  terminating: "pending",
  schedulingdisabled: "pending",
  released: "pending",
  suspended: "pending",
  warning: "pending",
  normal: "unknown",
  partial: "pending",
  terminated: "unknown",
  failed: "failed",
  error: "failed",
  crashloopbackoff: "failed",
  imagepullbackoff: "failed",
  errimagepull: "failed",
  invalidimagename: "failed",
  createcontainerconfigerror: "failed",
  createcontainererror: "failed",
  runcontainererror: "failed",
  oomkilled: "failed",
  lost: "failed",
  notready: "failed",
  outofsync: "failed",
  degraded: "failed",
  evicted: "failed",
  unknown: "unknown",
  sync: "unknown",
};

export function ResourceStatusBadge({ status, className }: { status: string; className?: string }) {
  // Init containers report states such as "Init:CrashLoopBackOff" and "Init:0/1".
  const key = status.toLowerCase().replace(/^init:/, "");
  const tone = STATUS_ALIASES[key] ?? (key === status.toLowerCase() ? "unknown" : "pending");

  return (
    <Badge className={cn("font-medium", toneClasses[tone], className)}>
      {tone === "failed" && <TriangleAlert />}
      {status}
    </Badge>
  );
}
