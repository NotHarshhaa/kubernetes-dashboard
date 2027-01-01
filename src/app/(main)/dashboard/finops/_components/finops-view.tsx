"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  BrainCircuit,
  Check,
  CircleDollarSign,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Layers,
  RefreshCw,
  Server,
  TrendingDown,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ConfirmDialog, type ConfirmRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { SectionTabsList, SectionTabsTrigger } from "@/app/(main)/dashboard/_components/section-tabs";
import { Meter, StatCard } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { copyText, downloadText } from "@/lib/browser";
import { CHART_COLORS } from "@/lib/chart-colors";
import type { CloudProvider, CostRecommendation, RecommendationType } from "@/lib/finops";

const RECOMMENDATION_TYPES: [RecommendationType | "ALL", string][] = [
  ["ALL", "All"],
  ["RIGHTSIZE_WORKLOAD", "Right-sizing"],
  ["ORPHANED_STORAGE", "Storage"],
  ["NODE_CONSOLIDATION", "Nodes"],
  ["IDLE_GPU", "GPU"],
];

const forecastConfig = {
  spend: { label: "As is ($)", color: CHART_COLORS.first },
  optimizedSpend: { label: "Optimized ($)", color: CHART_COLORS.second },
} satisfies ChartConfig;

/** Cents only matter for small amounts. */
const formatMoney = (amount: number) =>
  amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: amount < 100 ? 2 : 0 });

export function FinOpsView() {
  const [provider, setProvider] = useState<CloudProvider>("aws");
  const [selectedType, setSelectedType] = useState<RecommendationType | "ALL">("ALL");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getFinOpsData(provider), {
    key: provider,
  });

  const handleCopyCommand = async (cmd: string, id: string) => {
    if (!(await copyText(cmd, "Command copied to clipboard"))) return;
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const confirmApply = (rec: CostRecommendation) =>
    setConfirm({
      title: `${rec.title}?`,
      description:
        rec.type === "ORPHANED_STORAGE"
          ? `This deletes ${rec.resourceKind} ${rec.resourceName}. Depending on the reclaim policy, its data is deleted too. This cannot be undone.`
          : `This changes ${rec.resourceKind} ${rec.resourceName} from ${rec.currentSpec} to ${rec.recommendedSpec}. Its pods are replaced one after the other.`,
      confirmLabel: rec.type === "ORPHANED_STORAGE" ? "Delete" : "Apply",
      destructive: rec.type === "ORPHANED_STORAGE",
      action: () => apiClient.applyFinOpsRecommendation(rec.id),
    });

  const handleExport = () => {
    if (!data) return;
    const date = new Date().toISOString().slice(0, 10);
    downloadText(`k8s-finops-report-${provider}-${date}.json`, JSON.stringify(data, null, 2), "application/json");
  };

  const recommendations = data?.recommendations ?? [];
  const filteredRecommendations = recommendations.filter((r) => selectedType === "ALL" || r.type === selectedType);

  return (
    <div className="flex flex-col gap-5">
      {/* Header Banner */}
      <PageHeader
        title="FinOps & Cost Optimizer"
        description="Estimated from list prices and what pods request. Your real bill depends on instance types and discounts."
      >
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground text-xs font-medium">Prices:</span>
          <Select value={provider} onValueChange={(val) => setProvider(val as CloudProvider)}>
            <SelectTrigger size="sm" className="w-44 text-xs" aria-label="Price list">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="aws">AWS (EKS / gp3)</SelectItem>
              <SelectItem value="gcp">Google Cloud (GKE)</SelectItem>
              <SelectItem value="azure">Azure (AKS)</SelectItem>
              <SelectItem value="custom">Own hardware</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button variant="outline" size="sm" onClick={handleExport} disabled={!data} className="h-8 gap-1.5 text-xs">
          <Download className="size-3.5" />
          Export
        </Button>

        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing} className="h-8 gap-1.5 text-xs">
          <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      {/* KPI Cards Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Monthly cost"
            icon={CircleDollarSign}
            value={formatMoney(data.clusterMonthlySpend)}
            unit="a month"
            note={`About ${formatMoney(data.clusterMonthlySpend / 30)} a day for ${data.summary.totalNodes} nodes with ${data.summary.totalCores} CPUs`}
          />

          <StatCard
            label="Potential savings"
            icon={TrendingDown}
            value={formatMoney(data.potentialMonthlySavings)}
            unit="a month"
            note={`${data.clusterMonthlySpend > 0 ? Math.round((data.potentialMonthlySavings / data.clusterMonthlySpend) * 100) : 0}% of the cost, from ${recommendations.length} ${recommendations.length === 1 ? "recommendation" : "recommendations"}`}
          />

          <StatCard
            label="Unclaimed capacity"
            icon={AlertTriangle}
            value={formatMoney(data.idleSpend)}
            unit="a month"
            note="Node capacity and volumes that no workload has requested"
          />

          <StatCard
            label="Capacity in use"
            value={`${data.efficiencyScore}%`}
            unit="requested by workloads"
            corner={
              <Badge
                className={
                  ["D", "F"].includes(data.efficiencyGrade)
                    ? "bg-highlight text-highlight-foreground"
                    : "bg-foreground/8 text-foreground"
                }
              >
                Grade {data.efficiencyGrade}
              </Badge>
            }
          >
            <Meter value={data.efficiencyScore} label="Capacity in use" />
          </StatCard>
        </div>
      ) : null}

      {/* Main Content Tabs */}
      <Tabs defaultValue="recommendations" className="space-y-4">
        <SectionTabsList>
          <SectionTabsTrigger value="recommendations" count={data?.recommendations.length}>
            Recommendations
          </SectionTabsTrigger>
          <SectionTabsTrigger value="namespaces">Namespaces</SectionTabsTrigger>
          <SectionTabsTrigger value="trends">Resources & Forecast</SectionTabsTrigger>
        </SectionTabsList>

        {/* Tab 1: Optimization Recommendations */}
        <TabsContent value="recommendations" className="space-y-4">
          <Card>
            <CardHeader className="border-b pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base font-medium flex items-center gap-2">
                    <Zap className="size-4" />
                    Recommendations
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {data && !data.hasUsageMetrics
                      ? "Right-sizing needs metrics-server, which this cluster does not have. Only storage, node and GPU checks ran."
                      : "Found by comparing what pods request with what they use"}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {RECOMMENDATION_TYPES.map(([key, label]) => (
                    <Button
                      key={key}
                      variant={selectedType === key ? "default" : "outline"}
                      size="sm"
                      aria-pressed={selectedType === key}
                      onClick={() => setSelectedType(key)}
                      className="h-7 text-xs px-2.5"
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {loading ? (
                Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)
              ) : filteredRecommendations.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
                  {error ? <AlertTriangle className="size-6" /> : <Check className="size-6" />}
                  <span>{error ? "Could not be loaded" : "Nothing to recommend here"}</span>
                </div>
              ) : (
                filteredRecommendations.map((rec) => {
                  const canApply = rec.type === "RIGHTSIZE_WORKLOAD" || rec.type === "ORPHANED_STORAGE";
                  return (
                    <div key={rec.id} className="flex flex-col gap-3 rounded-xl p-4 bg-surface">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-foreground">{rec.title}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {rec.resourceKind}: {rec.resourceName}
                            </Badge>
                            {rec.namespace && (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                {rec.namespace}
                              </Badge>
                            )}
                            <Badge
                              className={`text-[10px] ${
                                rec.impactLevel === "HIGH"
                                  ? "border-transparent bg-highlight text-highlight-foreground"
                                  : "border-transparent bg-foreground/8 text-foreground"
                              }`}
                            >
                              {rec.impactLevel.toLowerCase()} impact
                            </Badge>
                          </div>
                          <p className="text-muted-foreground text-xs leading-relaxed">{rec.description}</p>
                        </div>

                        <div className="flex flex-col items-end">
                          <div className="font-medium text-base flex items-center gap-1">
                            <ArrowDownRight className="size-4" />
                            Save {formatMoney(rec.monthlySavings)}/mo
                          </div>
                          <span className="text-muted-foreground text-[10px]">
                            {formatMoney(rec.currentMonthlyCost)} &rarr; {formatMoney(rec.projectedMonthlyCost)}/mo
                          </span>
                        </div>
                      </div>

                      {/* Before / After Specs comparison */}
                      <div className="grid gap-2 sm:grid-cols-2 rounded-xl bg-foreground/5 p-2.5 text-xs">
                        <div>
                          <span className="text-muted-foreground text-[10px] font-sans font-semibold  block">Now</span>
                          <span>{rec.currentSpec}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground text-[10px] font-sans font-semibold  block">
                            Recommended
                          </span>
                          <span className="font-medium">{rec.recommendedSpec}</span>
                        </div>
                      </div>

                      {/* Remediation command & Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2 rounded-xl bg-neutral-950 px-2.5 py-1.5 font-mono text-[11px] text-neutral-100 min-w-0 flex-1 max-w-2xl">
                          <span className="min-w-0 break-all select-all">{rec.remediationCommand}</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleCopyCommand(rec.remediationCommand, rec.id)}
                            className="size-5 ml-auto text-neutral-400 hover:text-white shrink-0"
                            aria-label="Copy command"
                          >
                            {copiedId === rec.id ? <Check className="size-3" /> : <Copy className="size-3" />}
                          </Button>
                        </div>

                        <div className="flex items-center gap-2">
                          {canApply ? (
                            <Button size="sm" onClick={() => confirmApply(rec)}>
                              <Zap />
                              Apply
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">Needs your decision</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Cost Attribution by Namespace */}
        <TabsContent value="namespaces" className="space-y-4">
          <Card>
            <CardHeader className="border-b pb-3">
              <div>
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <Layers className="size-4 text-primary" />
                  Cost per Namespace
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  What the requests and volumes of each namespace cost. Usage is the share of requested CPU and memory
                  that is used.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                <TableHeader>
                  <TableRow>
                    <TableHead className="py-3">Namespace</TableHead>
                    <TableHead className="py-3">Monthly Spend</TableHead>
                    <TableHead className="py-3">Share</TableHead>
                    <TableHead className="py-3 hidden sm:table-cell">CPU Cost</TableHead>
                    <TableHead className="py-3 hidden md:table-cell">Memory Cost</TableHead>
                    <TableHead className="py-3 hidden lg:table-cell">Storage & GPU</TableHead>
                    <TableHead className="py-3 text-right">Usage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && <TableLoading columns={7} />}
                  {data?.namespaceBreakdown.length === 0 && (
                    <TableEmpty failed={error !== null} columns={7} icon={Layers} message="No workloads with costs" />
                  )}
                  {data?.namespaceBreakdown.map((ns) => (
                    <TableRow key={ns.namespace} className="hover:bg-muted/40 text-xs">
                      <TableCell className="font-sans font-medium">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-[10px]">
                            {ns.namespace}
                          </Badge>
                          <span className="text-muted-foreground text-[10px] font-normal">
                            ({ns.podCount} {ns.podCount === 1 ? "pod" : "pods"})
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {formatMoney(ns.monthlyCost)}
                        <span className="text-[10px] font-normal text-muted-foreground">/mo</span>
                      </TableCell>
                      <TableCell className="w-36">
                        <div className="flex items-center gap-2">
                          <Meter
                            value={ns.percentage}
                            className="h-2 flex-1"
                            label={`${ns.namespace}: ${ns.percentage}%`}
                          />
                          <span className="text-[11px] tabular-nums text-muted-foreground">{ns.percentage}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-muted-foreground">
                        {formatMoney(ns.cpuCost)}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-muted-foreground">
                        {formatMoney(ns.memoryCost)}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-muted-foreground">
                        {formatMoney(ns.storageCost + ns.gpuCost)}
                        {ns.gpuCost > 0 && (
                          <Badge
                            variant="outline"
                            className="ml-1 text-[9px] border-transparent bg-foreground/8 text-foreground"
                          >
                            GPU
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {ns.efficiencyScore === undefined ? (
                          <span className="text-muted-foreground">-</span>
                        ) : (
                          <Badge
                            variant="outline"
                            className={`text-[10px] ${
                              ns.efficiencyScore >= 60
                                ? "border-transparent bg-foreground/8 text-foreground"
                                : ns.efficiencyScore >= 30
                                  ? "border-transparent bg-foreground/8 text-foreground"
                                  : "border-transparent bg-highlight text-highlight-foreground"
                            }`}
                          >
                            {ns.efficiencyScore}%
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Resource Dimensions & Trend */}
        <TabsContent value="trends" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-3">
            {/* 14-day daily spend chart */}
            <Card className="lg:col-span-2">
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <TrendingDown className="size-4" />
                  Cost Forecast for 14 Days
                </CardTitle>
                <CardDescription className="text-xs">
                  Running total from today, as the cluster is now and with all recommendations applied
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <ChartContainer config={forecastConfig} className="h-64 w-full">
                  <AreaChart data={data?.forecast ?? []} margin={{ top: 8, right: 12, left: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                    <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatMoney(v)} />
                    <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    {(["spend", "optimizedSpend"] as const).map((key) => (
                      <Area
                        key={key}
                        type="linear"
                        dataKey={key}
                        stroke={`var(--color-${key})`}
                        fill={`var(--color-${key})`}
                        fillOpacity={0.1}
                        strokeWidth={2}
                        isAnimationActive={false}
                      />
                    ))}
                  </AreaChart>
                </ChartContainer>
              </CardContent>
            </Card>

            {/* Resource Dimensions breakdown */}
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <Cpu className="size-4 text-primary" />
                  Cost by Resource
                </CardTitle>
                <CardDescription className="text-xs">Monthly cost of each kind of resource</CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3">
                {data?.resourceBreakdown.map((res) => (
                  <div key={res.dimension} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="flex items-center gap-2">
                        {res.dimension.includes("CPU") && <Cpu className="size-3.5 text-primary" />}
                        {res.dimension.includes("Memory") && <Server className="size-3.5 text-primary" />}
                        {res.dimension.includes("GPU") && <BrainCircuit className="size-3.5" />}
                        {res.dimension.toLowerCase().includes("storage") && (
                          <HardDrive className="size-3.5 text-primary" />
                        )}
                        {res.dimension}
                      </span>
                      <span>
                        {formatMoney(res.monthlyCost)} ({res.percentage}%)
                      </span>
                    </div>
                    <Meter value={res.percentage} className="h-2" label={res.dimension} />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
