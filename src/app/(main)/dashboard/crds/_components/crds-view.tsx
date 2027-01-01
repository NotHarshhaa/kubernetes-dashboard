"use client";

import { FileCode2, Package, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { type YamlTarget, YamlViewerDialog } from "@/app/(main)/dashboard/_components/yaml-viewer-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

export function CrdsView() {
  const [search, setSearch] = useState("");
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getCRDs());

  const query = search.trim().toLowerCase();
  // The full name ends with the group, so this finds groups too.
  const filtered = (data ?? []).filter(
    (crd) => crd.name.toLowerCase().includes(query) || crd.kind.toLowerCase().includes(query),
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Custom Resource Definitions"
        description="Resource types that operators and controllers added to the Kubernetes API."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search CRDs or groups..."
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
                <TableHead className="py-3 font-normal">Group / Version</TableHead>
                <TableHead className="py-3 font-normal">Kind</TableHead>
                <TableHead className="py-3 font-normal">Scope</TableHead>
                <TableHead className="py-3 font-normal">Instances</TableHead>
                <TableHead className="hidden py-3 font-normal md:table-cell">Established</TableHead>
                <TableHead className="hidden py-3 font-normal lg:table-cell">Age</TableHead>
                <TableHead className="w-10 py-3 font-normal" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoading columns={8} />
              ) : filtered.length === 0 ? (
                <TableEmpty
                  failed={error !== null}
                  columns={8}
                  icon={Package}
                  message="No custom resource definitions found"
                />
              ) : (
                filtered.map((crd) => (
                  <TableRow key={crd.name} className="hover:bg-muted/40">
                    <TableCell className="text-xs font-semibold">{crd.name}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {crd.group}/{crd.version}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {crd.kind}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{crd.scope}</TableCell>
                    <TableCell className="text-xs tabular-nums">{crd.instanceCount ?? "-"}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Badge
                        variant="outline"
                        className={
                          crd.established
                            ? "text-[10px] border-transparent bg-foreground/8 text-foreground"
                            : "text-[10px] border-transparent bg-highlight text-highlight-foreground"
                        }
                      >
                        {crd.established ? "Yes" : "No"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                      {formatAge(crd.creationTimestamp)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label="View CRD YAML"
                        onClick={() => setYamlTarget({ kind: "CustomResourceDefinition", name: crd.name })}
                      >
                        <FileCode2 className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
    </div>
  );
}
