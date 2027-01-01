"use client";

import { RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBytes, formatCores } from "@/lib/k8s-format";

import { LoadError } from "./load-error";
import { Meter } from "./stat-card";
import { UsageChart } from "./usage-chart";
import { USAGE_SOURCES, type useNodeUsage } from "./use-node-usage";

export function UsageMeter({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div>
      <div className="text-muted-foreground mb-1 flex justify-between gap-2 text-[11px]">
        <span>{label}</span>
        <span className="truncate">{detail}</span>
      </div>
      <Meter value={value} label={`${label}: ${detail}`} className="h-2" />
    </div>
  );
}

export function ResourceCharts({ usage }: { usage: ReturnType<typeof useNodeUsage> }) {
  const { data, error, loading, refreshing, refresh, history } = usage;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Node Resources</CardTitle>
        <CardDescription>{data ? USAGE_SOURCES[data.source] : "CPU, memory and pods per node"}</CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            onClick={refresh}
            disabled={refreshing}
            className="size-8"
            aria-label="Refresh node resources"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <LoadError error={error} onRetry={refresh} retrying={refreshing} />
        {loading && (
          <>
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-24 w-full" />
          </>
        )}
        {data && (
          <>
            <UsageChart history={history} className="h-44 w-full" />
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {data.nodes.map((node) => (
                <div key={node.name} className="bg-surface min-w-0 rounded-2xl p-3.5">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <p className="truncate text-xs font-semibold" title={node.name}>
                      {node.name}
                    </p>
                    {(node.status !== "Ready" || node.pressure.length > 0) && (
                      <Badge variant="destructive" className="h-4.5 shrink-0 px-1.5 text-[10px]">
                        {node.status === "Ready" ? node.pressure[0] : node.status}
                      </Badge>
                    )}
                  </div>
                  <div className="space-y-2">
                    <UsageMeter
                      label="CPU"
                      value={node.cpu.percentage}
                      detail={`${formatCores(node.cpu.current)} / ${formatCores(node.cpu.total)} cores`}
                    />
                    <UsageMeter
                      label="Memory"
                      value={node.memory.percentage}
                      detail={`${formatBytes(node.memory.current)} / ${formatBytes(node.memory.total)}`}
                    />
                    <UsageMeter
                      label="Pods"
                      value={node.maxPods > 0 ? (node.pods / node.maxPods) * 100 : 0}
                      detail={`${node.pods} / ${node.maxPods}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
