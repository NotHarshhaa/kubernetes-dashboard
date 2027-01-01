"use client";

import {
  Database,
  EllipsisVertical,
  FileCode2,
  GitBranch,
  RefreshCw,
  RotateCcw,
  Scaling,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest, deleteRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { ImageNames } from "@/app/(main)/dashboard/_components/image-names";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { ScaleDialog, type ScaleTarget } from "@/app/(main)/dashboard/_components/scale-dialog";
import { Meter } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { useNamespaces } from "@/app/(main)/dashboard/_components/use-namespaces";
import { useResourceAction } from "@/app/(main)/dashboard/_components/use-resource-action";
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
import { apiClient } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

export function DeploymentsView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [scaleTarget, setScaleTarget] = useState<ScaleTarget | null>(null);
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { data, error, loading, refreshing, refresh } = useClusterData(
    () => apiClient.getDeployments(namespaceFilter),
    { key: namespaceFilter },
  );
  const { pending, run } = useResourceAction(refresh);

  const deployments = data ?? [];
  const filtered = deployments.filter((d) => d.name.toLowerCase().includes(search.trim().toLowerCase()));
  const healthyCount = deployments.filter((d) => d.readyReplicas === d.replicas).length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Deployments"
        description="Rolling updates, replica health and GitOps sync status for declarative workloads."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search deployments..."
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
            <span className="text-muted-foreground text-sm tabular-nums">
              {healthyCount}/{deployments.length} fully healthy
            </span>
          </div>

          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">Deployment</TableHead>
                <TableHead className="py-3 font-normal">Namespace</TableHead>
                <TableHead className="py-3 font-normal">Replicas</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Image</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">GitOps</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Age</TableHead>
                <TableHead className="w-10 py-3 font-normal" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoading columns={7} />
              ) : filtered.length === 0 ? (
                <TableEmpty
                  failed={error !== null}
                  columns={7}
                  icon={Database}
                  message="No deployments match the current filters"
                />
              ) : (
                filtered.map((d) => {
                  const healthPct = d.replicas > 0 ? (d.readyReplicas / d.replicas) * 100 : 100;
                  return (
                    <TableRow key={`${d.namespace}-${d.name}`} className="hover:bg-muted/40">
                      <TableCell className="max-w-[240px]">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold" title={d.name}>
                            {d.name}
                          </p>
                          <div className="mt-1 w-28">
                            <Meter
                              value={healthPct}
                              className="h-2"
                              label={`${d.readyReplicas} of ${d.replicas} replicas ready`}
                            />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">
                          {d.namespace}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {d.readyReplicas}/{d.replicas}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden max-w-[220px] truncate text-xs md:table-cell">
                        <ImageNames images={d.images} />
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {d.gitops?.manager ? (
                          <Badge
                            variant="outline"
                            className={
                              d.gitops.syncStatus === "Synced"
                                ? "gap-1 text-[10px] border-transparent bg-foreground/8 text-foreground"
                                : "gap-1 text-[10px] border-transparent bg-highlight text-highlight-foreground"
                            }
                          >
                            <GitBranch className="size-3" />
                            {d.gitops.manager === "argocd" ? "Argo CD" : "Flux"}
                            {d.gitops.syncStatus && ` · ${d.gitops.syncStatus}`}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground text-xs">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                        {formatAge(d.age)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-7" aria-label="Deployment actions">
                              <EllipsisVertical className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() =>
                                setScaleTarget({
                                  kind: "Deployment",
                                  name: d.name,
                                  namespace: d.namespace,
                                  replicas: d.replicas,
                                })
                              }
                            >
                              <Scaling /> Scale
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={pending !== null}
                              onClick={() => run(d.name, () => apiClient.restartDeployment(d.name, d.namespace))}
                            >
                              <RotateCcw /> Rolling Restart
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                setYamlTarget({ kind: "Deployment", name: d.name, namespace: d.namespace })
                              }
                            >
                              <FileCode2 /> View YAML
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setConfirm(deleteRequest("Deployment", d.name, d.namespace))}
                            >
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <ScaleDialog target={scaleTarget} onClose={() => setScaleTarget(null)} onDone={refresh} />
      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
