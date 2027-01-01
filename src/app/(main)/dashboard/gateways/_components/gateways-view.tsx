"use client";

import { ArrowRightLeft, EllipsisVertical, FileCode2, GitFork, Globe, RefreshCw, Search, Trash2 } from "lucide-react";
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

export function GatewaysView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { data, error, loading, refreshing, refresh } = useClusterData(
    async () => {
      const [gateways, routes] = await Promise.all([
        apiClient.getGateways(namespaceFilter),
        apiClient.getHTTPRoutes(namespaceFilter),
      ]);
      return { gateways, routes };
    },
    { key: namespaceFilter },
  );

  const matches = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());
  const filteredGateways = (data?.gateways ?? []).filter((g) => matches(g.name));
  const filteredRoutes = (data?.routes ?? []).filter((r) => matches(r.name) || r.hostnames.some(matches));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Gateway API"
        description="Gateways with their listeners and addresses, and the HTTPRoutes attached to them."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search gateways and routes..."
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

          <Tabs defaultValue="gateways" className="px-4">
            <SectionTabsList>
              <SectionTabsTrigger value="gateways" count={filteredGateways.length}>
                Gateways
              </SectionTabsTrigger>
              <SectionTabsTrigger value="routes" count={filteredRoutes.length}>
                HTTPRoutes
              </SectionTabsTrigger>
            </SectionTabsList>

            <TabsContent value="gateways" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Class</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Listeners</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Addresses</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={7} />
                  ) : filteredGateways.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={7}
                      icon={GitFork}
                      message="No gateways found. They need the Gateway API to be installed in the cluster."
                    />
                  ) : (
                    filteredGateways.map((gw) => (
                      <TableRow key={`${gw.namespace}-${gw.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{gw.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {gw.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">{gw.gatewayClassName}</TableCell>
                        <TableCell className="hidden md:table-cell">
                          <div className="flex flex-wrap gap-1">
                            {gw.listeners.slice(0, 2).map((l) => (
                              <Badge key={l.name} variant="outline" className="text-[10px]">
                                {l.name}:{l.port}/{l.protocol}
                              </Badge>
                            ))}
                            {gw.listeners.length > 2 && (
                              <span className="text-muted-foreground text-[10px]">+{gw.listeners.length - 2}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden max-w-[180px] truncate text-xs md:table-cell">
                          {gw.addresses.join(", ") || "-"}
                        </TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={gw.status} />
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7" aria-label="Gateway actions">
                                <EllipsisVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setYamlTarget({ kind: "Gateway", name: gw.name, namespace: gw.namespace })
                                }
                              >
                                <FileCode2 /> View YAML
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirm(deleteRequest("Gateway", gw.name, gw.namespace))}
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

            <TabsContent value="routes" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Hostnames</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Parent Gateways</TableHead>
                    <TableHead className="hidden font-normal lg:table-cell">Backends</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={7} />
                  ) : filteredRoutes.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={7}
                      icon={ArrowRightLeft}
                      message="No HTTPRoutes found"
                    />
                  ) : (
                    filteredRoutes.map((route) => (
                      <TableRow key={`${route.namespace}-${route.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{route.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {route.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[220px]">
                          <div className="flex flex-wrap gap-1">
                            {route.hostnames.length === 0 && <span className="text-muted-foreground text-xs">Any</span>}
                            {route.hostnames.map((host) => (
                              <Badge key={host} variant="outline" className="gap-1 text-[10px]">
                                <Globe className="size-2.5" />
                                {host}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {route.parentGateways.join(", ") || "-"}
                        </TableCell>
                        <TableCell className="hidden max-w-[220px] lg:table-cell">
                          <div className="flex flex-col gap-0.5">
                            {route.rules.slice(0, 2).map((rule, idx) => (
                              <span key={idx} className="text-muted-foreground truncate text-[10px]">
                                {rule.backendRefs.map((b) => `${b.name}:${b.port}`).join(", ")}
                              </span>
                            ))}
                            {route.rules.length > 2 && (
                              <span className="text-muted-foreground text-[10px]">
                                +{route.rules.length - 2} more rules
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={route.status} />
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7" aria-label="Route actions">
                                <EllipsisVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() =>
                                  setYamlTarget({ kind: "HTTPRoute", name: route.name, namespace: route.namespace })
                                }
                              >
                                <FileCode2 /> View YAML
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirm(deleteRequest("HTTPRoute", route.name, route.namespace))}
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
