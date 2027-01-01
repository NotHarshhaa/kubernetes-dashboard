"use client";

import { EllipsisVertical, FileCode2, Layers, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest, deleteRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

/** Kubernetes refuses to delete these. */
const PROTECTED_NAMESPACES = ["default", "kube-system", "kube-public", "kube-node-lease"];

export function NamespacesView() {
  const [search, setSearch] = useState("");
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getNamespaces());
  const filtered = (data ?? []).filter((ns) => ns.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Namespaces" description="Partitions of the cluster, with their resource quotas.">
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search namespaces..."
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
        <CardContent className="px-0">
          <Table className="**:data-[slot=table-cell]:px-4 **:data-[slot=table-head]:px-4">
            <TableHeader className="[&_tr]:border-t">
              <TableRow>
                <TableHead className="py-3 font-normal">Name</TableHead>
                <TableHead className="py-3 font-normal">Status</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Quota: pods / services</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Quota: CPU / memory</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Labels</TableHead>
                <TableHead className="py-3 font-normal">Age</TableHead>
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
                  icon={Layers}
                  message="No namespaces match the search"
                />
              ) : (
                filtered.map((ns) => (
                  <TableRow key={ns.name} className="hover:bg-muted/40">
                    <TableCell className="text-xs font-semibold">{ns.name}</TableCell>
                    <TableCell>
                      <ResourceStatusBadge status={ns.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                      {ns.resourceQuotas.pods || "-"} / {ns.resourceQuotas.services || "-"}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                      {ns.limits.cpu || "-"} / {ns.limits.memory || "-"}
                    </TableCell>
                    <TableCell className="hidden max-w-[240px] lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(ns.labels)
                          .slice(0, 2)
                          .map(([key, value]) => (
                            <Badge
                              key={key}
                              variant="outline"
                              className="max-w-full text-[10px]"
                              title={`${key}=${value}`}
                            >
                              <span className="truncate">
                                {key}={value}
                              </span>
                            </Badge>
                          ))}
                        {Object.keys(ns.labels).length > 2 && (
                          <span className="text-muted-foreground text-[10px]">
                            +{Object.keys(ns.labels).length - 2}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">{formatAge(ns.age)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-7" aria-label="Namespace actions">
                            <EllipsisVertical className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => setYamlTarget({ kind: "Namespace", name: ns.name })}>
                            <FileCode2 /> View YAML
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={PROTECTED_NAMESPACES.includes(ns.name)}
                            onClick={() => setConfirm(deleteRequest("Namespace", ns.name, ns.name))}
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

      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
