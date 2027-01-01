"use client";

import { Database, Loader2, RefreshCw, Shield, Terminal, Trash2, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiClient } from "@/lib/api-client";
import { downloadText } from "@/lib/browser";

import { ConfirmDialog, type ConfirmRequest } from "./confirm-dialog";
import { useResourceAction } from "./use-resource-action";

interface QuickAction {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  onSelect: () => void;
}

export function QuickActions({ onChange }: { onChange: () => unknown }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const { pending, run } = useResourceAction(() => undefined);

  const exportManifests = async () => {
    const manifests = await apiClient.exportManifests();
    downloadText(`cluster-manifests-${new Date().toISOString().slice(0, 10)}.yaml`, manifests, "text/yaml");
    return { message: "Manifests downloaded. Secret values are left out." };
  };

  const actions: QuickAction[] = [
    {
      id: "restart",
      title: "Restart Deployment",
      description: "Pick a deployment for a rolling restart",
      icon: RefreshCw,
      onSelect: () => router.push("/dashboard/deployments"),
    },
    {
      id: "scale",
      title: "Scale Workloads",
      description: "Change Deployment and StatefulSet replicas",
      icon: Zap,
      onSelect: () => router.push("/dashboard/workloads"),
    },
    {
      id: "logs",
      title: "View Logs",
      description: "Follow the output of any container",
      icon: Terminal,
      onSelect: () => router.push("/dashboard/pods"),
    },
    {
      id: "export",
      title: "Export Manifests",
      description: "Download workloads and configuration as YAML",
      icon: Database,
      onSelect: () => run("export", exportManifests),
    },
    {
      id: "security",
      title: "Security Audit",
      description: "Check RBAC and container policies",
      icon: Shield,
      onSelect: () => router.push("/dashboard/security"),
    },
    {
      id: "cleanup",
      title: "Clean Up Pods",
      description: "Delete completed and evicted pods",
      icon: Trash2,
      onSelect: () =>
        setConfirm({
          title: "Delete finished pods?",
          description:
            "Deletes every pod in the cluster that has completed or failed, in all namespaces. Their logs are lost. Running pods are not touched.",
          confirmLabel: "Delete pods",
          action: apiClient.cleanupPods,
        }),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">Quick Actions</CardTitle>
        <CardDescription>Common cluster tasks</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2">
          {actions.map(({ id, title, description, icon: Icon, onSelect }) => {
            const isLoading = pending === id;
            return (
              <button
                key={id}
                type="button"
                onClick={onSelect}
                disabled={isLoading}
                className="group bg-surface hover:bg-primary hover:text-primary-foreground focus-visible:ring-ring/50 flex min-h-28 flex-col justify-between gap-3 rounded-2xl p-3 text-left transition-colors outline-none focus-visible:ring-3 disabled:opacity-70"
              >
                <div className="bg-foreground/6 group-hover:bg-highlight group-hover:text-highlight-foreground w-fit shrink-0 rounded-full p-2.5 transition-colors">
                  {isLoading ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm">{title}</h3>
                  <p className="text-muted-foreground group-hover:text-primary-foreground/70 mt-0.5 line-clamp-2 text-xs leading-tight">
                    {description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </CardContent>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={onChange} />
    </Card>
  );
}
