"use client";

import { Activity, Boxes, Cpu, Download, MemoryStick, PauseCircle, PlayCircle, RefreshCw, Server } from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { UsageMeter } from "@/app/(main)/dashboard/_components/resource-charts";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { Meter, StatCard } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { UsageChart } from "@/app/(main)/dashboard/_components/usage-chart";
import { getClusterUsage, USAGE_SOURCES, useNodeUsage } from "@/app/(main)/dashboard/_components/use-node-usage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { downloadText } from "@/lib/browser";
import { CHART_COLORS } from "@/lib/chart-colors";
import { formatBytes, formatCores } from "@/lib/k8s-format";

const podsConfig = { pods: { label: "Pods", color: CHART_COLORS.first } } satisfies ChartConfig;

export function MonitoringView() {
  const [isLive, setIsLive] = useState(true);
  const usage = useNodeUsage(isLive);
  const podData = useClusterData(() => apiClient.getPods(), { auto: isLive });
  const { data, history } = usage;
  const pods = podData.data;

  const nodes = data?.nodes ?? [];
  const totals = data && getClusterUsage(data);
  const runningPods = pods?.filter((p) => p.phase === "Running" && p.status === "Running").length ?? 0;
  // Completed pods have done their job, so they do not count against health.
  const expectedPods = pods?.filter((p) => p.phase !== "Succeeded").length ?? 0;
  const podHealth = expectedPods > 0 ? Math.round((runningPods / expectedPods) * 100) : 100;

  const exportData = () => {
    const rows = history.map(({ time, cpu, memory }) => `${time},${cpu},${memory}`);
    downloadText(
      `cluster-usage-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Time,CPU (%),Memory (%)", ...rows].join("\n"),
      "text/csv",
    );
  };

  const refreshAll = () => Promise.all([usage.refresh(), podData.refresh()]);

  const cards = [
    { label: data?.source === "requests" ? "CPU reserved" : "CPU usage", value: totals?.cpu, unit: "%", icon: Cpu },
    {
      label: data?.source === "requests" ? "Memory reserved" : "Memory usage",
      value: totals?.memory,
      unit: "%",
      icon: MemoryStick,
    },
    {
      label: "Pod capacity used",
      value: totals && (totals.maxPods > 0 ? Math.round((totals.pods / totals.maxPods) * 100) : 0),
      unit: "%",
      note: totals && `${totals.pods} of ${totals.maxPods} pods`,
      icon: Boxes,
    },
    {
      label: "Healthy pods",
      value: pods && podHealth,
      unit: "%",
      note: pods && `${runningPods} of ${expectedPods} running`,
      icon: Activity,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Cluster Monitoring"
        description={
          data
            ? `${nodes.filter((n) => n.status !== "NotReady").length} of ${nodes.length} nodes ready. ${USAGE_SOURCES[data.source]}.`
            : "Loading node usage..."
        }
      >
        <Button variant="outline" size="sm" onClick={() => setIsLive(!isLive)} aria-pressed={!isLive}>
          {isLive ? <PauseCircle /> : <PlayCircle />}
          {isLive ? "Pause" : "Resume"}
        </Button>
        <Button variant="outline" size="sm" onClick={refreshAll} disabled={usage.refreshing}>
          <RefreshCw className={usage.refreshing ? "animate-spin" : ""} />
          Refresh
        </Button>
        <Button variant="outline" size="sm" onClick={exportData} disabled={history.length === 0}>
          <Download />
          Export CSV
        </Button>
      </PageHeader>

      <LoadError error={usage.error ?? podData.error} onRetry={refreshAll} retrying={usage.refreshing} />

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {cards.map(({ label, value, unit, note, icon: Icon }) => (
          <StatCard key={label} label={label} icon={Icon} value={value} unit={unit} note={note}>
            <Meter value={value ?? 0} label={label} highlight={label !== "Healthy pods" && (value ?? 0) >= 90} />
          </StatCard>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Utilization Trend</CardTitle>
            <CardDescription>Samples collected since you opened this page</CardDescription>
          </CardHeader>
          <CardContent>
            <UsageChart history={history} className="h-56 w-full" />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">Pods per Node</CardTitle>
            <CardDescription>How workloads are spread over the nodes</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={podsConfig} className="h-56 w-full">
              <BarChart data={nodes} margin={{ left: -12, right: 12, top: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tickFormatter={(name: string) => (name.length > 14 ? `…${name.slice(-13)}` : name)}
                />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} />
                <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                <Bar dataKey="pods" fill="var(--color-pods)" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Server className="text-muted-foreground size-4" />
            Node Health
          </CardTitle>
          <CardDescription>Conditions and usage of every node</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">Node</TableHead>
                <TableHead className="py-3 font-normal">Status</TableHead>
                <TableHead className="py-3 font-normal">Pressure</TableHead>
                <TableHead className="min-w-44 py-3 font-normal">CPU</TableHead>
                <TableHead className="min-w-44 py-3 font-normal">Memory</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Disk capacity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usage.loading ? (
                <TableLoading columns={6} rows={3} />
              ) : nodes.length === 0 ? (
                <TableEmpty failed={usage.error !== null} columns={6} icon={Server} message="No nodes reported" />
              ) : (
                nodes.map((node) => (
                  <TableRow key={node.name}>
                    <TableCell className="text-xs font-semibold">{node.name}</TableCell>
                    <TableCell>
                      <ResourceStatusBadge status={node.status} />
                    </TableCell>
                    <TableCell>
                      {node.pressure.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {node.pressure.map((condition) => (
                            <Badge key={condition} variant="destructive" className="text-[10px]">
                              {condition}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">None</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <UsageMeter
                        label={`${node.cpu.percentage}%`}
                        value={node.cpu.percentage}
                        detail={`${formatCores(node.cpu.current)} / ${formatCores(node.cpu.total)}`}
                      />
                    </TableCell>
                    <TableCell>
                      <UsageMeter
                        label={`${node.memory.percentage}%`}
                        value={node.memory.percentage}
                        detail={`${formatBytes(node.memory.current)} / ${formatBytes(node.memory.total)}`}
                      />
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                      {node.storageCapacity > 0 ? formatBytes(node.storageCapacity) : "-"}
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
