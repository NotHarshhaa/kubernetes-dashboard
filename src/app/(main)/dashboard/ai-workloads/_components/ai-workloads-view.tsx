"use client";

import { BrainCircuit, Cpu, MemoryStick, RefreshCw, Zap } from "lucide-react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { UsageMeter } from "@/app/(main)/dashboard/_components/resource-charts";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { StatCard } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

export function AiWorkloadsView() {
  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getAIWorkloads());
  const workloads = data?.workloads ?? [];
  const serving = workloads.filter((w) => w.status === "Serving").length;

  const inventoryCards = data
    ? [
        {
          label: "GPUs",
          value: data.inventory.totalGpus,
          sub: `On ${data.cards.length} ${data.cards.length === 1 ? "node" : "nodes"}`,
          icon: Cpu,
        },
        {
          label: "Requested by pods",
          value: data.inventory.allocatedGpus,
          sub: `${data.inventory.allocationPct}% of all GPUs, ${data.inventory.freeGpus} free`,
          icon: Zap,
        },
        {
          label: "GPU memory",
          value: data.inventory.totalVramGb === undefined ? "Unknown" : `${data.inventory.totalVramGb} GB`,
          sub:
            data.inventory.totalVramGb === undefined
              ? "Needs the labels of GPU feature discovery"
              : "Total of all GPUs",
          icon: MemoryStick,
        },
        {
          label: "AI workloads",
          value: workloads.length,
          sub: `${serving} serving`,
          icon: BrainCircuit,
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <PageHeader title="AI & GPU Workloads" description="Inference and training workloads, and the GPUs they request">
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`mr-2 size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      {/* Inventory cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)
          : inventoryCards.map((card) => (
              <StatCard key={card.label} label={card.label} icon={card.icon} value={card.value} note={card.sub} />
            ))}
      </div>

      {/* GPU cards */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">GPU Nodes</CardTitle>
          <CardDescription>GPUs per node and how many of them pods have requested</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {loading
              ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)
              : data?.cards.map((card) => (
                  <div key={`${card.nodeName}-${card.model}`} className="min-w-0 rounded-xl p-4 bg-surface">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold" title={card.model}>
                        {card.model}
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {card.count - card.allocatedGpus} free
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mb-3 truncate text-[10px]">{card.nodeName}</p>
                    <UsageMeter
                      label="Requested"
                      value={(card.allocatedGpus / Math.max(card.count, 1)) * 100}
                      detail={`${card.allocatedGpus} / ${card.count} GPUs`}
                    />
                    <p className="text-muted-foreground mt-2 text-[11px]">
                      {card.vramPerCardGb === undefined ? "Memory unknown" : `${card.vramPerCardGb} GB memory each`}
                    </p>
                  </div>
                ))}
            {data?.cards.length === 0 && (
              <p className="text-muted-foreground col-span-full flex flex-col items-center gap-1.5 py-8 text-xs">
                <Cpu className="size-5 opacity-50" />
                No node offers GPUs
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Workloads table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">AI Workloads</CardTitle>
          <CardDescription>Workloads that request GPUs or run a known AI framework</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">Workload</TableHead>
                <TableHead className="py-3 font-normal">Namespace</TableHead>
                <TableHead className="py-3 font-normal">Framework</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Model</TableHead>
                <TableHead className="py-3 font-normal">Ready</TableHead>
                <TableHead className="py-3 font-normal">GPUs</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Age</TableHead>
                <TableHead className="py-3 font-normal">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoading columns={8} />
              ) : workloads.length === 0 ? (
                <TableEmpty failed={error !== null} columns={8} icon={BrainCircuit} message="No AI workloads found" />
              ) : (
                workloads.map((w) => (
                  <TableRow key={w.id} className="hover:bg-muted/40">
                    <TableCell>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{w.name}</p>
                        <p className="text-muted-foreground text-[10px]">{w.taskType}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {w.namespace}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{w.framework}</TableCell>
                    <TableCell className="text-muted-foreground hidden max-w-[200px] truncate text-xs md:table-cell">
                      {w.modelName ?? "-"}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {w.readyReplicas}/{w.replicas}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{w.gpusAllocated || "-"}</TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                      {formatAge(w.creationTimestamp)}
                    </TableCell>
                    <TableCell>
                      <ResourceStatusBadge status={w.status} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
