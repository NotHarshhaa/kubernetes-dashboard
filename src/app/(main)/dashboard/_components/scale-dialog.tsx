"use client";

import { Loader2, Minus, Plus, Scaling } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLastValue } from "@/hooks/use-last-value";
import { apiClient } from "@/lib/api-client";

import { useResourceAction } from "./use-resource-action";

const MAX_REPLICAS = 1000;

export interface ScaleTarget {
  kind: "Deployment" | "StatefulSet";
  name: string;
  namespace: string;
  replicas: number;
}

interface ScaleDialogProps {
  target: ScaleTarget | null;
  onClose: () => void;
  onDone: () => unknown;
}

export function ScaleDialog({ target, onClose, onDone }: ScaleDialogProps) {
  const shown = useLastValue(target);
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {shown && (
          <ScaleForm
            key={`${shown.kind}/${shown.namespace}/${shown.name}/${shown.replicas}`}
            target={shown}
            onClose={onClose}
            onDone={onDone}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ScaleForm({ target, onClose, onDone }: { target: ScaleTarget; onClose: () => void; onDone: () => unknown }) {
  const { kind, name, namespace } = target;
  const [value, setValue] = useState(String(target.replicas));
  const { pending, run } = useResourceAction(onDone);

  const replicas = Number(value);
  const isValid = value !== "" && Number.isInteger(replicas) && replicas >= 0 && replicas <= MAX_REPLICAS;
  const step = (by: number) =>
    setValue(String(Math.min(MAX_REPLICAS, Math.max(0, (isValid ? replicas : target.replicas) + by))));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const scale = kind === "Deployment" ? apiClient.scaleDeployment : apiClient.scaleStatefulSet;
    if (await run("scale", () => scale(name, namespace, replicas))) onClose();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader className="pr-8">
        <DialogTitle className="flex items-center gap-2 text-base">
          <Scaling className="text-primary size-4 shrink-0" />
          <span className="break-all">Scale {name}</span>
        </DialogTitle>
        <DialogDescription className="text-xs">
          {kind} in {namespace}, currently set to {target.replicas}
        </DialogDescription>
      </DialogHeader>
      <div className="flex items-center justify-center gap-3 py-2">
        <Button type="button" variant="outline" size="icon" onClick={() => step(-1)} aria-label="Decrease replicas">
          <Minus />
        </Button>
        <Input
          type="number"
          min={0}
          max={MAX_REPLICAS}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Replicas"
          aria-invalid={!isValid}
          className="h-11 w-24 text-center text-xl font-semibold"
        />
        <Button type="button" variant="outline" size="icon" onClick={() => step(1)} aria-label="Increase replicas">
          <Plus />
        </Button>
      </div>
      <p className={`text-center text-xs ${isValid ? "text-muted-foreground" : "text-destructive"}`}>
        {isValid
          ? replicas === 0
            ? "With 0 replicas the workload stops running"
            : `Up to ${MAX_REPLICAS} replicas`
          : `Enter a whole number from 0 to ${MAX_REPLICAS}`}
      </p>
      <DialogFooter>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={!isValid || replicas === target.replicas || pending !== null}>
          {pending && <Loader2 className="animate-spin" />}
          Scale
        </Button>
      </DialogFooter>
    </form>
  );
}
