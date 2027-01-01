"use client";

import { RefreshCw, Scale, Search, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { Meter } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { useNamespaces } from "@/app/(main)/dashboard/_components/use-namespaces";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type HorizontalPodAutoscalerItem } from "@/lib/api-client";
import { formatTimeAgo } from "@/lib/k8s-format";

export function AutoscalingView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getHPAs(namespaceFilter), {
    key: namespaceFilter,
  });

  const matches = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase());
  const filtered = (data ?? []).filter((h) => matches(h.name) || matches(h.targetName));

  const scalePosition = (hpa: HorizontalPodAutoscalerItem) => {
    const range = hpa.maxReplicas - hpa.minReplicas;
    if (range <= 0) return 100;
    return Math.min(100, Math.max(0, ((hpa.currentReplicas - hpa.minReplicas) / range) * 100));
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Autoscaling (HPA)"
        description="Horizontal Pod Autoscalers reacting to CPU, memory and custom metrics."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search autoscalers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </PageHeader>
      <LoadError error={error} onRetry={refresh} retrying={refreshing} />
      <Card>
        <CardContent className="flex flex-col gap-4 px-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4">
            <Select value={namespaceFilter} onValueChange={setNamespaceFilter}>
              <SelectTrigger size="sm" className="w-60">
                <span className="text-muted-foreground">Namespace:</span>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start">
                <SelectItem value="all">All namespaces</SelectItem>
                {namespaces.map((ns) => (
                  <SelectItem key={ns} value={ns} className="text-xs">
                    {ns}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">HPA</TableHead>
                <TableHead className="py-3 font-normal">Namespace</TableHead>
                <TableHead className="py-3 font-normal">Target</TableHead>
                <TableHead className="py-3 font-normal">Replica Range</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Metrics (now / target)</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Last Scale</TableHead>
                <TableHead className="py-3 font-normal">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoading columns={7} />
              ) : filtered.length === 0 ? (
                <TableEmpty
                  failed={error !== null}
                  columns={7}
                  icon={Scale}
                  message="No HorizontalPodAutoscalers found"
                />
              ) : (
                filtered.map((hpa) => {
                  // ScalingLimited only says that the minimum or maximum is reached, which the status shows already.
                  const problem = hpa.conditions.find((c) => c.status === "False" && c.type !== "ScalingLimited");
                  const scalingUp = hpa.desiredReplicas > hpa.currentReplicas;
                  return (
                    <TableRow key={`${hpa.namespace}-${hpa.name}`} className="hover:bg-muted/40">
                      <TableCell className="text-xs font-semibold">{hpa.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">
                          {hpa.namespace}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {hpa.targetKind}/{hpa.targetName}
                      </TableCell>
                      <TableCell className="min-w-[160px]">
                        <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
                          <span>{hpa.currentReplicas} pods</span>
                          <span className="text-muted-foreground">
                            {hpa.minReplicas}–{hpa.maxReplicas}
                          </span>
                        </div>
                        <Meter
                          value={scalePosition(hpa)}
                          className="h-2"
                          label={`${hpa.currentReplicas} replicas, between ${hpa.minReplicas} and ${hpa.maxReplicas}`}
                        />
                      </TableCell>
                      <TableCell className="hidden max-w-[220px] md:table-cell">
                        <div className="flex flex-col gap-0.5">
                          {hpa.metrics.slice(0, 2).map((metric, idx) => (
                            <span key={idx} className="text-muted-foreground text-[10px]">
                              {metric.type}:{" "}
                              {metric.targetUtilization !== undefined
                                ? `${metric.currentUtilization ?? "?"}% / ${metric.targetUtilization}%`
                                : `${metric.currentValue ?? "?"} / ${metric.targetValue ?? "?"}`}
                            </span>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                        {hpa.lastScaleTime ? formatTimeAgo(hpa.lastScaleTime) : "never"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <ResourceStatusBadge status={hpa.status} />
                          {hpa.desiredReplicas !== hpa.currentReplicas &&
                            (scalingUp ? (
                              <TrendingUp className="size-3.5" />
                            ) : (
                              <TrendingDown className="text-muted-foreground size-3.5" />
                            ))}
                        </div>
                        {problem && (
                          <p
                            className="text-muted-foreground mt-1 max-w-56 text-[10px] whitespace-normal"
                            title={problem.message}
                          >
                            {problem.reason ?? problem.type}
                          </p>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
