"use client";

import { Database, EllipsisVertical, FileCode2, HardDrive, Layers, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest, deleteRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { SectionTabsList, SectionTabsTrigger } from "@/app/(main)/dashboard/_components/section-tabs";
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
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

export function StorageView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const { data, error, loading, refreshing, refresh } = useClusterData(
    () => apiClient.getStorageData(namespaceFilter),
    { key: namespaceFilter },
  );

  const matches = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());
  const pvcs = (data?.persistentVolumeClaims ?? []).filter((p) => matches(p.name));
  const pvs = (data?.persistentVolumes ?? []).filter((p) => matches(p.name) || matches(p.claim));
  const storageClasses = (data?.storageClasses ?? []).filter((s) => matches(s.name));

  const rowMenu = (kind: string, name: string, namespace: string) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7" aria-label={`${kind} actions`}>
          <EllipsisVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setYamlTarget({ kind, name, namespace })}>
          <FileCode2 /> View YAML
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => setConfirm(deleteRequest(kind, name, namespace))}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Storage & Persistent Volumes"
        description="Volumes, the claims on them and the storage classes that provision them."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search storage..."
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

          <Tabs defaultValue="pvcs" className="px-4">
            <SectionTabsList>
              <SectionTabsTrigger value="pvcs" count={pvcs.length}>
                PVCs
              </SectionTabsTrigger>
              <SectionTabsTrigger value="pvs" count={pvs.length}>
                PVs
              </SectionTabsTrigger>
              <SectionTabsTrigger value="classes" count={storageClasses.length}>
                Storage Classes
              </SectionTabsTrigger>
            </SectionTabsList>

            <TabsContent value="pvcs" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="font-normal">Used By</TableHead>
                    <TableHead className="hidden font-normal xl:table-cell">Volume</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Capacity</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Storage Class</TableHead>
                    <TableHead className="hidden font-normal lg:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={9} />
                  ) : pvcs.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={9}
                      icon={HardDrive}
                      message="No persistent volume claims found"
                    />
                  ) : (
                    pvcs.map((pvc) => (
                      <TableRow key={`${pvc.namespace}-${pvc.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{pvc.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {pvc.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={pvc.status} />
                        </TableCell>
                        <TableCell
                          className="text-muted-foreground max-w-[200px] truncate text-xs"
                          title={pvc.usedBy.join("\n")}
                        >
                          {pvc.usedBy.length === 0 ? "-" : pvc.usedBy[0]}
                          {pvc.usedBy.length > 1 && ` +${pvc.usedBy.length - 1}`}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs xl:table-cell">
                          {pvc.volume || "-"}
                        </TableCell>
                        <TableCell className="hidden text-xs md:table-cell">{pvc.capacity}</TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {pvc.storageClass}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                          {formatAge(pvc.age)}
                        </TableCell>
                        <TableCell>{rowMenu("PersistentVolumeClaim", pvc.name, pvc.namespace)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            <TabsContent value="pvs" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="font-normal">Capacity</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Claim</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Reclaim Policy</TableHead>
                    <TableHead className="hidden font-normal lg:table-cell">Volume Type</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={7} />
                  ) : pvs.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={7}
                      icon={HardDrive}
                      message="No persistent volumes found"
                    />
                  ) : (
                    pvs.map((pv) => (
                      <TableRow key={pv.name} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{pv.name}</TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={pv.status} />
                        </TableCell>
                        <TableCell className="text-xs">{pv.capacity}</TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {pv.claim || "-"}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {pv.reclaimPolicy}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                          {pv.volumeType}
                        </TableCell>
                        <TableCell>{rowMenu("PersistentVolume", pv.name, "")}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            <TabsContent value="classes" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Provisioner</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Reclaim Policy</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Binding Mode</TableHead>
                    <TableHead className="font-normal">Default</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : storageClasses.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Layers} message="No storage classes found" />
                  ) : (
                    storageClasses.map((sc) => (
                      <TableRow key={sc.name} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{sc.name}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">{sc.provisioner}</TableCell>
                        <TableCell className="hidden text-xs md:table-cell">{sc.reclaimPolicy}</TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {sc.volumeBindingMode}
                        </TableCell>
                        <TableCell>
                          {sc.isDefault ? (
                            <Badge
                              className="border-primary/30 bg-primary/5 gap-1 border text-[10px]"
                              variant="outline"
                            >
                              <Database className="size-2.5" /> Default
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground text-xs">-</span>
                          )}
                        </TableCell>
                        <TableCell>{rowMenu("StorageClass", sc.name, "")}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
