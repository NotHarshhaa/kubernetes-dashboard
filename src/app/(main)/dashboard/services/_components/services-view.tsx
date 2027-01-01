"use client";

import { EllipsisVertical, FileCode2, Globe, Network, RefreshCw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest, deleteRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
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

const SERVICE_TYPE_STYLES: Record<string, string> = {
  LoadBalancer: "border-transparent bg-foreground/8 text-foreground",
  NodePort: "border-transparent bg-foreground/8 text-foreground",
};

export function ServicesView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { data, error, loading, refreshing, refresh } = useClusterData(
    async () => {
      const [services, ingresses] = await Promise.all([
        apiClient.getServices(namespaceFilter),
        apiClient.getIngresses(namespaceFilter),
      ]);
      return { services, ingresses };
    },
    { key: namespaceFilter },
  );

  const matches = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());
  const filteredServices = (data?.services ?? []).filter((s) => matches(s.name));
  const filteredIngresses = (data?.ingresses ?? []).filter((i) => matches(i.name) || i.hosts.some(matches));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Services & Ingress"
        description="Cluster networking: stable service endpoints and HTTP(S) ingress routing rules."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search services and ingresses..."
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

          <Tabs defaultValue="services" className="px-4">
            <SectionTabsList>
              <SectionTabsTrigger value="services" count={filteredServices.length}>
                Services
              </SectionTabsTrigger>
              <SectionTabsTrigger value="ingresses" count={filteredIngresses.length}>
                Ingresses
              </SectionTabsTrigger>
            </SectionTabsList>

            <TabsContent value="services" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Type</TableHead>
                    <TableHead className="font-normal">Cluster IP</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Ports</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">External IPs</TableHead>
                    <TableHead className="hidden font-normal lg:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={8} />
                  ) : filteredServices.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={8}
                      icon={Network}
                      message="No services match the current filters"
                    />
                  ) : (
                    filteredServices.map((svc) => (
                      <TableRow key={`${svc.namespace}-${svc.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{svc.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {svc.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`text-[10px] ${SERVICE_TYPE_STYLES[svc.type] ?? ""}`}>
                            {svc.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{svc.clusterIP}</TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {svc.ports}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {svc.externalIPs.length > 0 ? svc.externalIPs.join(", ") : "-"}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                          {formatAge(svc.age)}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7" aria-label="Service actions">
                                <EllipsisVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setYamlTarget({ kind: "Service", name: svc.name, namespace: svc.namespace })
                                }
                              >
                                <FileCode2 /> View YAML
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirm(deleteRequest("Service", svc.name, svc.namespace))}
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
            </TabsContent>

            <TabsContent value="ingresses" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Hosts</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Paths / Backends</TableHead>
                    <TableHead className="font-normal">TLS</TableHead>
                    <TableHead className="hidden font-normal lg:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={7} />
                  ) : filteredIngresses.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={7}
                      icon={Globe}
                      message="No ingresses match the current filters"
                    />
                  ) : (
                    filteredIngresses.map((ing) => (
                      <TableRow key={`${ing.namespace}-${ing.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{ing.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {ing.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[220px]">
                          <div className="flex flex-wrap gap-1">
                            {ing.hosts.map((host) => (
                              <Badge key={host} variant="outline" className="gap-1 text-[10px]">
                                <Globe className="size-2.5" />
                                {host}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="hidden max-w-[260px] md:table-cell">
                          <div className="flex flex-col gap-0.5">
                            {ing.paths.slice(0, 2).map((p, idx) => (
                              <span key={idx} className="text-muted-foreground truncate text-[10px]">
                                {p.path} → {p.backend}:{p.port}
                              </span>
                            ))}
                            {ing.paths.length > 2 && (
                              <span className="text-muted-foreground text-[10px]">+{ing.paths.length - 2} more</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={ing.tls ? "default" : "outline"} className="text-[10px]">
                            {ing.tls ? "TLS" : "None"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                          {formatAge(ing.age)}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7" aria-label="Ingress actions">
                                <EllipsisVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setYamlTarget({ kind: "Ingress", name: ing.name, namespace: ing.namespace })
                                }
                              >
                                <FileCode2 /> View YAML
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirm(deleteRequest("Ingress", ing.name, ing.namespace))}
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
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
