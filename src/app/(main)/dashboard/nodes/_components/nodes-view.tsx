"use client";

import { EllipsisVertical, PauseCircle, PlayCircle, RefreshCw, Search, Server, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { UsageMeter } from "@/app/(main)/dashboard/_components/resource-charts";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { USAGE_SOURCES } from "@/app/(main)/dashboard/_components/use-node-usage";
import { useResourceAction } from "@/app/(main)/dashboard/_components/use-resource-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { formatBytes, formatCores, parseBytes, parseCpu } from "@/lib/k8s-format";

export function NodesView() {
  const [search, setSearch] = useState("");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const { data, error, loading, refreshing, refresh } = useClusterData(async () => {
    const [nodes, resources] = await Promise.all([apiClient.getNodes(), apiClient.getNodeResources()]);
    return { nodes, resources };
  });
  const { pending, run } = useResourceAction(refresh);

  const nodes = data?.nodes ?? [];
  const usageByNode = new Map(data?.resources.nodes.map((usage) => [usage.name, usage]));
  const filtered = nodes.filter((n) => n.name.toLowerCase().includes(search.trim().toLowerCase()));
  const readyCount = nodes.filter((n) => n.status !== "NotReady").length;
  const totalCpu = nodes.reduce((total, n) => total + parseCpu(n.cpuCapacity), 0);
  const totalMemory = nodes.reduce((total, n) => total + parseBytes(n.memoryCapacity), 0);

  const confirmDrain = (name: string) =>
    setConfirm({
      title: `Drain ${name}?`,
      description:
        "The node stops accepting pods and its pods are evicted, so their controllers start them on other nodes. Pods without a controller are lost. DaemonSet pods stay.",
      confirmLabel: "Drain node",
      action: () => apiClient.drainNode(name),
    });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Cluster Nodes"
        description={
          data
            ? `${readyCount} of ${nodes.length} ready • ${formatCores(totalCpu)} cores • ${formatBytes(totalMemory)} memory. ${USAGE_SOURCES[data.resources.source]}.`
            : "Nodes of the cluster and how busy they are"
        }
      >
        <div className="relative">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search nodes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 w-52 pl-8 text-xs"
          />
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`mr-2 size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      <div className="grid gap-3.5 md:grid-cols-2">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-52 rounded-xl" />)
        ) : data && filtered.length === 0 ? (
          <Card className="col-span-full">
            <CardContent className="text-muted-foreground flex flex-col items-center gap-1.5 py-12 text-xs">
              <ShieldAlert className="size-6 opacity-50" />
              {search ? "No nodes match the search" : "No nodes reported"}
            </CardContent>
          </Card>
        ) : (
          filtered.map((node) => {
            const usage = usageByNode.get(node.name);
            const isCordoned = node.unschedulable || node.status === "SchedulingDisabled";
            return (
              <Card key={node.name} className="hover:border-primary/40 transition-all duration-200">
                <CardHeader>
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex size-9 items-center justify-center rounded-full ${
                        node.status !== "NotReady"
                          ? "border-transparent bg-foreground/8 text-foreground"
                          : "border-transparent bg-highlight text-highlight-foreground"
                      }`}
                    >
                      <Server className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="truncate text-sm" title={node.name}>
                        {node.name}
                      </CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-1.5 text-xs">
                        {node.roles.map((role) => (
                          <Badge key={role} variant="outline" className="px-1.5 text-[10px]">
                            {role}
                          </Badge>
                        ))}
                        {node.pressure?.map((condition) => (
                          <Badge key={condition} variant="destructive" className="px-1.5 text-[10px]">
                            {condition}
                          </Badge>
                        ))}
                      </CardDescription>
                    </div>
                  </div>
                  <CardAction className="flex items-center gap-2">
                    <ResourceStatusBadge status={node.status} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-7" aria-label="Node actions">
                          <EllipsisVertical className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {isCordoned ? (
                          <DropdownMenuItem
                            disabled={pending !== null}
                            onClick={() => run(node.name, () => apiClient.cordonNode(node.name, false))}
                          >
                            <PlayCircle /> Uncordon
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            disabled={pending !== null}
                            onClick={() => run(node.name, () => apiClient.cordonNode(node.name, true))}
                          >
                            <PauseCircle /> Cordon
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem variant="destructive" onClick={() => confirmDrain(node.name)}>
                          <ShieldAlert /> Drain
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardAction>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      ["Version", node.version],
                      ["Runtime", node.containerRuntime],
                      ["Internal IP", node.internalIP],
                      ["OS", node.osImage],
                    ].map(([label, value]) => (
                      <div key={label} className="bg-surface flex flex-col gap-0.5 rounded-xl p-2">
                        <span className="text-muted-foreground text-[10px] font-semibold">{label}</span>
                        <span className="truncate text-[11px]" title={value}>
                          {value || "-"}
                        </span>
                      </div>
                    ))}
                  </div>

                  {usage && (
                    <div className="space-y-2">
                      <UsageMeter
                        label="CPU"
                        value={usage.cpu.percentage}
                        detail={`${formatCores(usage.cpu.current)} / ${formatCores(usage.cpu.total)} cores (${usage.cpu.percentage}%)`}
                      />
                      <UsageMeter
                        label="Memory"
                        value={usage.memory.percentage}
                        detail={`${formatBytes(usage.memory.current)} / ${formatBytes(usage.memory.total)} (${usage.memory.percentage}%)`}
                      />
                      <UsageMeter
                        label="Pods"
                        value={usage.maxPods > 0 ? (usage.pods / usage.maxPods) * 100 : 0}
                        detail={`${usage.pods} / ${usage.maxPods}`}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
