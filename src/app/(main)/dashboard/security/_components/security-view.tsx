"use client";

import { FileCode2, Network, RefreshCw, Search, ShieldCheck, ShieldQuestion, UserCheck, Wrench } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { Meter, StatCard } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { type YamlTarget, YamlViewerDialog } from "@/app/(main)/dashboard/_components/yaml-viewer-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type SecurityFinding } from "@/lib/api-client";

const SEVERITIES: SecurityFinding["severity"][] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

const severityClass = (severity: SecurityFinding["severity"]) => {
  switch (severity) {
    case "CRITICAL":
      return "border-transparent bg-highlight text-highlight-foreground";
    case "HIGH":
      return "border-transparent bg-primary text-primary-foreground";
    case "MEDIUM":
      return "border-transparent bg-foreground/8";
    default:
      return "border-dashed border-muted-foreground/60";
  }
};

const categoryIcon = (category: SecurityFinding["category"]) => {
  switch (category) {
    case "Workload":
      return ShieldCheck;
    case "Network":
      return Network;
    case "RBAC":
      return UserCheck;
    default:
      return Wrench;
  }
};

export function SecurityView() {
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const { data: report, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getSecurityReport());

  const query = search.trim().toLowerCase();
  const findings = (report?.findings ?? [])
    .filter(
      (f) =>
        (f.title.toLowerCase().includes(query) || f.resourceName.toLowerCase().includes(query)) &&
        (severityFilter === "all" || f.severity === severityFilter) &&
        (categoryFilter === "all" || f.category === categoryFilter),
    )
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));

  const categoryCards = report
    ? [
        {
          label: "Workload",
          score: report.categoryScores.workload,
          icon: ShieldCheck,
        },
        {
          label: "Network",
          score: report.categoryScores.network,
          icon: Network,
        },
        {
          label: "RBAC",
          score: report.categoryScores.rbac,
          icon: UserCheck,
        },
        {
          label: "Configuration",
          score: report.categoryScores.config,
          icon: Wrench,
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <PageHeader
        title="Security Posture"
        stats={[
          { value: report?.grade, label: "Overall grade" },
          { value: report?.overallScore, label: "Security score" },
        ]}
        description={
          report
            ? `${report.scannedResources} resources scanned • ${report.passedChecks} checks passed, ${report.failedChecks} failed`
            : "Checks workloads, network, RBAC and configuration for common risks"
        }
      >
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`mr-2 size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Re-scan
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      {/* Category scores */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          : categoryCards.map((category) => (
              <StatCard
                key={category.label}
                label={category.label}
                icon={category.icon}
                value={category.score}
                unit="of 100"
              >
                <Meter value={category.score} label={`${category.label} score`} highlight={category.score < 60} />
              </StatCard>
            ))}
      </div>

      {/* Findings */}
      <Card>
        <CardHeader className="border-b">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldQuestion className="text-primary size-4" />
              Findings ({findings.length})
            </CardTitle>
            <CardDescription>Most severe first, each with a way to fix it</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                <Input
                  placeholder="Search findings..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 w-56 pl-8 text-xs"
                />
              </div>
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger size="sm" className="w-36">
                  <span className="text-muted-foreground">Severity:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="CRITICAL">Critical</SelectItem>
                  <SelectItem value="HIGH">High</SelectItem>
                  <SelectItem value="MEDIUM">Medium</SelectItem>
                  <SelectItem value="LOW">Low</SelectItem>
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger size="sm" className="w-60">
                  <span className="text-muted-foreground">Category:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="Workload">Workload</SelectItem>
                  <SelectItem value="Network">Network</SelectItem>
                  <SelectItem value="RBAC">RBAC</SelectItem>
                  <SelectItem value="Configuration">Configuration</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">Severity</TableHead>
                <TableHead className="py-3 font-normal">Finding</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Resource</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Remediation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoading columns={4} />
              ) : findings.length === 0 ? (
                <TableEmpty
                  failed={error !== null}
                  columns={4}
                  icon={ShieldCheck}
                  message={
                    report?.findings.length === 0 ? "No problems found" : "No findings match the current filters"
                  }
                />
              ) : (
                findings.map((finding) => {
                  const Icon = categoryIcon(finding.category);
                  return (
                    <TableRow key={finding.id} className="hover:bg-muted/40">
                      <TableCell>
                        <Badge variant="outline" className={`gap-1 text-[10px] ${severityClass(finding.severity)}`}>
                          {finding.severity}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-56 max-w-[340px]">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold whitespace-normal">{finding.title}</p>
                          <p className="text-muted-foreground mt-0.5 text-[11px] whitespace-normal">{finding.impact}</p>
                          <p className="text-muted-foreground mt-0.5 text-[11px] whitespace-normal lg:hidden">
                            {finding.remediation}
                          </p>
                          <p className="text-muted-foreground mt-1 flex items-center gap-1 text-[10px]">
                            <Icon className="size-2.5" />
                            {finding.category}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="hidden max-w-[220px] md:table-cell">
                        <button
                          type="button"
                          onClick={() =>
                            setYamlTarget({
                              kind: finding.resourceKind,
                              name: finding.resourceName,
                              namespace: finding.namespace,
                            })
                          }
                          className="focus-visible:ring-ring/50 max-w-full rounded text-left outline-none focus-visible:ring-3"
                        >
                          <span className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-xs transition-colors">
                            <FileCode2 className="size-3 shrink-0" />
                            <span className="truncate">
                              {finding.resourceKind}/{finding.resourceName}
                            </span>
                          </span>
                          {finding.namespace && (
                            <span className="text-muted-foreground pl-4.5 text-[10px]">{finding.namespace}</span>
                          )}
                        </button>
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden max-w-[320px] text-xs whitespace-normal lg:table-cell">
                        {finding.remediation}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
    </div>
  );
}
