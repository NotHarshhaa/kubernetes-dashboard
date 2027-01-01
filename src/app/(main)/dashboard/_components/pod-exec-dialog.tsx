"use client";

import { SquareTerminal } from "lucide-react";
import { useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLastValue } from "@/hooks/use-last-value";
import type { Pod } from "@/lib/api-client";

import { ContainerSelect } from "./container-select";
import { LazyTerminal } from "./lazy-terminal";

interface PodExecDialogProps {
  pod: Pod | null;
  onClose: () => void;
}

export function PodExecDialog({ pod, onClose }: PodExecDialogProps) {
  const shown = useLastValue(pod);
  return (
    <Dialog open={pod !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {shown && <PodExec key={`${shown.namespace}/${shown.name}`} pod={shown} />}
      </DialogContent>
    </Dialog>
  );
}

function PodExec({ pod }: { pod: Pod }) {
  const containers = pod.containers ?? [];
  const [container, setContainer] = useState(containers[0]?.name ?? "");

  return (
    <>
      <DialogHeader className="bg-muted/20 border-b p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
          <div className="min-w-0">
            <DialogTitle className="flex items-center gap-2 text-base font-semibold">
              <SquareTerminal className="text-primary size-4.5 shrink-0" />
              <span className="break-all">{pod.name}</span>
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs">Run commands in {pod.namespace}</DialogDescription>
          </div>
          <ContainerSelect containers={containers} value={container} onValueChange={setContainer} />
        </div>
      </DialogHeader>
      <div className="min-w-0 p-4">
        <LazyTerminal
          key={container}
          podName={pod.name}
          namespace={pod.namespace}
          container={container}
          height="420px"
        />
      </div>
    </>
  );
}
