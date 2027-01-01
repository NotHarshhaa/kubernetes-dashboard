"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useLastValue } from "@/hooks/use-last-value";
import { apiClient } from "@/lib/api-client";

import { useResourceAction } from "./use-resource-action";

export interface ConfirmRequest {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  /** Styles the confirm button as a warning. Defaults to true. */
  destructive?: boolean;
  action: () => Promise<{ message: string }>;
}

interface ConfirmDialogProps {
  request: ConfirmRequest | null;
  onClose: () => void;
  /** Called after the action, whether or not it succeeded. */
  onDone: () => unknown;
}

export function ConfirmDialog({ request, onClose, onDone }: ConfirmDialogProps) {
  const shown = useLastValue(request);
  const { pending, run } = useResourceAction(onDone);

  return (
    <AlertDialog open={request !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{shown?.title}</AlertDialogTitle>
          <AlertDialogDescription className="break-words">{shown?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending !== null}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={shown?.destructive === false ? "default" : "destructive"}
            disabled={pending !== null}
            onClick={async (event) => {
              // Stay open until the cluster has answered.
              event.preventDefault();
              if (!request) return;
              await run("confirm", request.action);
              onClose();
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {shown?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const DELETE_EFFECTS: Record<string, string> = {
  Deployment: "Its pods are deleted too.",
  StatefulSet: "Its pods are deleted too. Persistent volume claims are kept.",
  DaemonSet: "Its pods are deleted on every node.",
  Job: "Its pods and their logs are deleted too.",
  CronJob: "Its jobs are deleted too and no new ones are started.",
  Pod: "If a controller owns the pod, it starts a replacement.",
  Service: "Clients can no longer reach the pods through this service.",
  Ingress: "Traffic for its hosts is no longer routed.",
  Gateway: "Traffic through this gateway stops.",
  HTTPRoute: "Traffic for its hostnames is no longer routed.",
  Namespace: "Everything inside the namespace is deleted with it.",
  ConfigMap: "Pods that use it cannot start again without it.",
  Secret: "Pods that use it cannot start again without it.",
  PersistentVolumeClaim: "Depending on the reclaim policy, the stored data is deleted too.",
  PersistentVolume: "Workloads can lose access to the stored data.",
};

export function deleteRequest(kind: string, name: string, namespace = ""): ConfirmRequest {
  const place = namespace && kind !== "Namespace" ? ` from ${namespace}` : "";
  return {
    title: `Delete ${kind} ${name}?`,
    description: `This removes ${name}${place} and cannot be undone. ${DELETE_EFFECTS[kind] ?? ""}`.trim(),
    confirmLabel: "Delete",
    action: () => apiClient.deleteResource(kind, name, namespace),
  };
}
