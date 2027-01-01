"use client";

import { Container, Sparkles } from "lucide-react";

import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLastValue } from "@/hooks/use-last-value";
import type { Pod } from "@/lib/api-client";
import { formatDateTime } from "@/lib/k8s-format";

interface PodDetailsDialogProps {
  pod: Pod | null;
  onClose: () => void;
  onDiagnose: (pod: Pod) => void;
}

export function PodDetailsDialog({ pod, onClose, onDiagnose }: PodDetailsDialogProps) {
  const shown = useLastValue(pod);
  const details = shown && [
    ["Node", shown.node],
    ["Pod IP", shown.ip],
    ["Phase", shown.phase],
    ["Created", formatDateTime(shown.createdAt)],
    ["Controlled by", shown.owner && `${shown.owner.kind}/${shown.owner.name}`],
    ["Volume claims", shown.claims?.join(", ")],
  ];

  return (
    <Dialog open={pod !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {shown && details && (
          <>
            <DialogHeader className="pr-8">
              <DialogTitle className="flex items-center gap-2 text-base">
                <Container className="text-primary size-4 shrink-0" />
                <span className="break-all">{shown.name}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">{shown.namespace}</DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between gap-3">
              <ResourceStatusBadge status={shown.status} />
              <Button variant="outline" size="sm" onClick={() => onDiagnose(shown)}>
                <Sparkles />
                Diagnose
              </Button>
            </div>
            {shown.message && <p className="text-muted-foreground text-xs break-words">{shown.message}</p>}
            <dl className="grid grid-cols-2 gap-3 rounded-xl p-3 text-xs bg-foreground/5">
              {details.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-muted-foreground text-[11px]">{label}</dt>
                  <dd className="break-words">{value || "-"}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold">Containers</h3>
              {shown.containers?.map((container) => {
                const { resources } = container;
                const reason = [container.reason, container.exitCode !== undefined && `exit code ${container.exitCode}`]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div key={container.name} className="rounded-xl p-2.5 text-xs bg-foreground/5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold">{container.name}</p>
                      <Badge variant={container.ready ? "outline" : "destructive"} className="text-[10px]">
                        {container.ready ? "Ready" : "Not ready"}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-[11px] break-all">{container.image}</p>
                    <p className="text-muted-foreground mt-1.5 text-[11px]">
                      CPU {resources?.cpuRequest ?? "no request"} / {resources?.cpuLimit ?? "no limit"}, memory{" "}
                      {resources?.memoryRequest ?? "no request"} / {resources?.memoryLimit ?? "no limit"}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-[11px]">
                      {container.restartCount} {container.restartCount === 1 ? "restart" : "restarts"}
                      {reason && `, last reason: ${reason}`}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
