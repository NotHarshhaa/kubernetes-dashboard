"use client";

import { EllipsisVertical, Eye, FileCode2, FolderKey, KeyRound, RefreshCw, Search, Trash2 } from "lucide-react";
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

import { ConfigDataDialog, type ConfigTarget } from "./config-data-dialog";

export function ConfigView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [dataTarget, setDataTarget] = useState<ConfigTarget | null>(null);
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { data, error, loading, refreshing, refresh } = useClusterData(
    async () => {
      const [configMaps, secrets] = await Promise.all([
        apiClient.getConfigMaps(namespaceFilter),
        apiClient.getSecrets(namespaceFilter),
      ]);
      return { configMaps, secrets };
    },
    { key: namespaceFilter },
  );

  const matches = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());
  const filteredConfigMaps = (data?.configMaps ?? []).filter((c) => matches(c.name));
  const filteredSecrets = (data?.secrets ?? []).filter((s) => matches(s.name));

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
      <PageHeader title="Config & Secrets" description="Configuration and credentials that workloads use.">
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search resources..."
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

          <Tabs defaultValue="configmaps" className="px-4">
            <SectionTabsList>
              <SectionTabsTrigger value="configmaps" count={filteredConfigMaps.length}>
                ConfigMaps
              </SectionTabsTrigger>
              <SectionTabsTrigger value="secrets" count={filteredSecrets.length}>
                Secrets
              </SectionTabsTrigger>
            </SectionTabsList>

            <TabsContent value="configmaps" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Data Keys</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={5} />
                  ) : filteredConfigMaps.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={5}
                      icon={FolderKey}
                      message="No config maps match the current filters"
                    />
                  ) : (
                    filteredConfigMaps.map((cm) => (
                      <TableRow key={`${cm.namespace}-${cm.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{cm.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {cm.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-6"
                              aria-label={`View the data of ${cm.name}`}
                              onClick={() =>
                                setDataTarget({
                                  kind: "ConfigMap",
                                  name: cm.name,
                                  namespace: cm.namespace,
                                  data: cm.data,
                                })
                              }
                            >
                              <Eye className="size-3" />
                            </Button>
                            {Object.keys(cm.data)
                              .slice(0, 3)
                              .map((key) => (
                                <Badge key={key} variant="outline" className="text-[10px]">
                                  {key}
                                </Badge>
                              ))}
                            {Object.keys(cm.data).length > 3 && (
                              <span className="text-muted-foreground text-[10px]">
                                +{Object.keys(cm.data).length - 3}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {formatAge(cm.age)}
                        </TableCell>
                        <TableCell>{rowMenu("ConfigMap", cm.name, cm.namespace)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            <TabsContent value="secrets" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Type</TableHead>
                    <TableHead className="font-normal">Data Keys</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : filteredSecrets.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={6}
                      icon={KeyRound}
                      message="No secrets match the current filters"
                    />
                  ) : (
                    filteredSecrets.map((secret) => {
                      const keyCount = Object.keys(secret.data).length;
                      return (
                        <TableRow key={`${secret.namespace}/${secret.name}`} className="hover:bg-muted/40">
                          <TableCell className="text-xs font-semibold">{secret.name}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px]">
                              {secret.namespace}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className="gap-1 text-[10px] border-transparent bg-foreground/8 text-foreground"
                              variant="outline"
                            >
                              <KeyRound className="size-2.5" />
                              {secret.type}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <button
                              type="button"
                              disabled={keyCount === 0}
                              onClick={() =>
                                setDataTarget({ kind: "Secret", name: secret.name, namespace: secret.namespace })
                              }
                              className="text-muted-foreground enabled:hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-1.5 rounded text-xs transition-colors outline-none focus-visible:ring-3"
                            >
                              <Eye className="size-3" />
                              {keyCount} {keyCount === 1 ? "key" : "keys"}
                            </button>
                          </TableCell>
                          <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                            {formatAge(secret.age)}
                          </TableCell>
                          <TableCell>{rowMenu("Secret", secret.name, secret.namespace)}</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <ConfigDataDialog target={dataTarget} onClose={() => setDataTarget(null)} />
      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
