"use client";

import {
  Boxes,
  Container,
  EllipsisVertical,
  FileCode2,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  SquareTerminal,
  Terminal,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { AiDiagnosticsDialog, toDiagnosticRequest } from "@/app/(main)/dashboard/_components/ai-diagnostics-dialog";
import { ConfirmDialog, type ConfirmRequest, deleteRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { PodExecDialog } from "@/app/(main)/dashboard/_components/pod-exec-dialog";
import { PodLogsDialog } from "@/app/(main)/dashboard/_components/pod-logs-dialog";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { useNamespaces } from "@/app/(main)/dashboard/_components/use-namespaces";
import { type YamlTarget, YamlViewerDialog } from "@/app/(main)/dashboard/_components/yaml-viewer-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import type { DiagnosticRequest } from "@/lib/ai-diagnostics";
import { apiClient, type Pod } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

import { PodDetailsDialog } from "./pod-details-dialog";

export function PodsView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [logsPod, setLogsPod] = useState<Pod | null>(null);
  const [execPod, setExecPod] = useState<Pod | null>(null);
  const [detailsPod, setDetailsPod] = useState<Pod | null>(null);
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [diagnosis, setDiagnosis] = useState<DiagnosticRequest | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getPods(namespaceFilter), {
    key: namespaceFilter,
  });

  const pods = data ?? [];
  // Keep the chosen status in the list, even when no pod has it any more.
  const statuses = [...new Set([...pods.map((p) => p.status), statusFilter])].filter((s) => s !== "all").sort();
  const query = search.trim().toLowerCase();
  const filtered = pods.filter(
    (pod) =>
      (pod.name.toLowerCase().includes(query) || pod.node.toLowerCase().includes(query)) &&
      (statusFilter === "all" || pod.status === statusFilter),
  );

  const confirmRestart = ({ name, namespace, owner }: Pod) =>
    setConfirm({
      title: `Restart ${name}?`,
      description: `The pod is deleted and ${owner ? `${owner.kind} ${owner.name}` : "its controller"} starts a new one with a different name.`,
      confirmLabel: "Restart",
      destructive: false,
      action: () => apiClient.restartPod(name, namespace),
    });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Pods"
        description="Running container instances across all namespaces, with live logs, exec shells and lifecycle actions."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search pods or nodes..."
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
            <div className="flex flex-wrap items-center gap-3">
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

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger size="sm" className="w-36">
                  <span className="text-muted-foreground">Status:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">All</SelectItem>
                  {statuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <span className="text-muted-foreground text-sm tabular-nums">
              {filtered.length} of {pods.length} pods
            </span>
          </div>

          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">Pod</TableHead>
                <TableHead className="py-3 font-normal">Namespace</TableHead>
                <TableHead className="py-3 font-normal">Status</TableHead>
                <TableHead className="py-3 font-normal">Ready</TableHead>
                <TableHead className="py-3 font-normal">Restarts</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Node</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">IP</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Age</TableHead>
                <TableHead className="w-10 py-3 font-normal" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoading columns={9} />
              ) : filtered.length === 0 ? (
                <TableEmpty
                  failed={error !== null}
                  columns={9}
                  icon={Boxes}
                  message="No pods match the current filters"
                />
              ) : (
                filtered.map((pod) => (
                  <TableRow key={`${pod.namespace}-${pod.name}`} className="hover:bg-muted/40">
                    <TableCell className="max-w-[240px]">
                      <div className="flex items-center gap-2.5">
                        <div className="rounded-xl p-1.5 bg-surface">
                          <Container className="text-primary size-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold" title={pod.name}>
                            {pod.name}
                          </p>
                          {pod.owner && (
                            <p className="text-muted-foreground truncate text-[10px]">
                              {pod.owner.kind}: {pod.owner.name}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {pod.namespace}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <ResourceStatusBadge status={pod.status} />
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">{pod.ready}</TableCell>
                    <TableCell className="text-xs tabular-nums">
                      <span className={pod.restarts > 0 ? "font-medium text-foreground" : ""}>{pod.restarts}</span>
                    </TableCell>
                    <TableCell className="hidden max-w-[180px] truncate text-xs md:table-cell">
                      {pod.node || "-"}
                    </TableCell>
                    <TableCell className="hidden text-xs lg:table-cell">{pod.ip || "-"}</TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                      {formatAge(pod.createdAt)}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-7" aria-label="Pod actions">
                            <EllipsisVertical className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuLabel>Pod Actions</DropdownMenuLabel>
                          <DropdownMenuItem
                            onClick={() => setDiagnosis(toDiagnosticRequest(pod))}
                            className="font-medium cursor-pointer"
                          >
                            <Sparkles /> Diagnose with AI
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => setLogsPod(pod)}>
                            <Terminal /> Live Logs
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={pod.phase !== "Running"} onClick={() => setExecPod(pod)}>
                            <SquareTerminal /> Exec Shell
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDetailsPod(pod)}>
                            <Boxes /> Details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setYamlTarget({ kind: "Pod", name: pod.name, namespace: pod.namespace })}
                          >
                            <FileCode2 /> View YAML
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem disabled={!pod.owner} onClick={() => confirmRestart(pod)}>
                            <RotateCcw /> Restart
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setConfirm(deleteRequest("Pod", pod.name, pod.namespace))}
                          >
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <PodLogsDialog pod={logsPod} onClose={() => setLogsPod(null)} />
      <PodExecDialog pod={execPod} onClose={() => setExecPod(null)} />
      <AiDiagnosticsDialog request={diagnosis} onClose={() => setDiagnosis(null)} />
      <PodDetailsDialog
        pod={detailsPod}
        onClose={() => setDetailsPod(null)}
        onDiagnose={(pod) => {
          setDetailsPod(null);
          setDiagnosis(toDiagnosticRequest(pod));
        }}
      />
      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
