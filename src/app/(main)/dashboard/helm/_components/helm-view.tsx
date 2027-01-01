"use client";

import {
  Anchor,
  ArrowDownToLine,
  EllipsisVertical,
  History,
  Loader2,
  RefreshCw,
  Rocket,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { SectionTabsList, SectionTabsTrigger } from "@/app/(main)/dashboard/_components/section-tabs";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { useNamespaces } from "@/app/(main)/dashboard/_components/use-namespaces";
import { useResourceAction } from "@/app/(main)/dashboard/_components/use-resource-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type HelmChart, type HelmRelease } from "@/lib/api-client";
import { formatTimeAgo, isDnsLabel } from "@/lib/k8s-format";

export function HelmView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [installDialog, setInstallDialog] = useState<{
    open: boolean;
    chart: HelmChart | null;
    releaseName: string;
    namespace: string;
  }>({ open: false, chart: null, releaseName: "", namespace: "default" });

  const { data, error, loading, refreshing, refresh } = useClusterData(
    async () => {
      const [releases, charts] = await Promise.all([
        apiClient.getHelmReleases(namespaceFilter),
        apiClient.getHelmCharts(),
      ]);
      return { releases, charts };
    },
    { key: namespaceFilter },
  );
  const { pending, run } = useResourceAction(refresh);

  const matches = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase());
  const filteredReleases = (data?.releases ?? []).filter((r) => matches(r.name) || matches(r.chart));
  const filteredCharts = (data?.charts ?? []).filter((c) => matches(c.name) || matches(c.description));
  const isReleaseNameValid = isDnsLabel(installDialog.releaseName);

  const handleInstall = async (event: React.FormEvent) => {
    event.preventDefault();
    const { chart, releaseName, namespace } = installDialog;
    if (!chart) return;
    if (await run("install", () => apiClient.installHelmChart(chart.name, releaseName, namespace))) {
      setInstallDialog((prev) => ({ ...prev, open: false }));
    }
  };

  const confirmRollback = ({ name, namespace, revision }: HelmRelease) =>
    setConfirm({
      title: `Roll back ${name}?`,
      description: `Helm restores the configuration of revision ${revision - 1} as a new revision.`,
      confirmLabel: "Roll back",
      destructive: false,
      action: () => apiClient.rollbackHelmRelease(name, namespace, revision - 1),
    });

  const confirmUninstall = ({ name, namespace }: HelmRelease) =>
    setConfirm({
      title: `Uninstall ${name}?`,
      description: `All resources of this release are deleted from ${namespace}, along with its history.`,
      confirmLabel: "Uninstall",
      action: () => apiClient.uninstallHelmRelease(name, namespace),
    });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Helm Hub" description="Helm releases in the cluster and popular charts to install.">
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search releases or charts..."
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

          <Tabs defaultValue="releases" className="px-4">
            <SectionTabsList>
              <SectionTabsTrigger value="releases" count={filteredReleases.length}>
                Releases
              </SectionTabsTrigger>
              <SectionTabsTrigger value="charts" count={filteredCharts.length}>
                Charts
              </SectionTabsTrigger>
            </SectionTabsList>

            <TabsContent value="releases" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Release</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Chart</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Revision</TableHead>
                    <TableHead className="hidden font-normal lg:table-cell">Updated</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={7} />
                  ) : filteredReleases.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={7} icon={Anchor} message="No Helm releases found" />
                  ) : (
                    filteredReleases.map((release) => (
                      <TableRow key={`${release.namespace}-${release.name}`} className="hover:bg-muted/40">
                        <TableCell>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">{release.name}</p>
                            <p className="text-muted-foreground max-w-[240px] truncate text-[10px]">
                              {release.description}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {release.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={release.status} />
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {release.chart}
                          {release.appVersion && ` · ${release.appVersion}`}
                        </TableCell>
                        <TableCell className="hidden text-xs md:table-cell">#{release.revision}</TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs lg:table-cell">
                          {formatTimeAgo(release.updated)}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7" aria-label="Release actions">
                                <EllipsisVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={release.revision < 2}
                                onClick={() => confirmRollback(release)}
                              >
                                <History /> Rollback
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onClick={() => confirmUninstall(release)}>
                                <Trash2 /> Uninstall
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

            <TabsContent value="charts" className="mt-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {loading ? (
                  Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-36 rounded-xl" />)
                ) : filteredCharts.length === 0 ? (
                  <div className="text-muted-foreground col-span-full flex flex-col items-center gap-1.5 py-8 text-xs">
                    <Rocket className="size-5 opacity-50" />
                    No charts match the search
                  </div>
                ) : (
                  filteredCharts.map((chart) => (
                    <div
                      key={`${chart.repository}-${chart.name}`}
                      className="hover:bg-muted/40 flex flex-col justify-between rounded-xl p-4 transition-colors bg-surface"
                    >
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold">{chart.name}</p>
                          <Badge variant="outline" className="text-[10px]">
                            v{chart.version.replace(/^v/, "")}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground line-clamp-2 text-[11px] leading-snug">
                          {chart.description}
                        </p>
                        <p className="text-muted-foreground mt-2 text-[10px]">{chart.repository}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-muted-foreground text-[10px]">app {chart.appVersion}</span>
                        <Button
                          size="sm"
                          variant={chart.installed ? "outline" : "default"}
                          onClick={() =>
                            setInstallDialog({ open: true, chart, releaseName: chart.name, namespace: "default" })
                          }
                        >
                          <ArrowDownToLine className="size-3.5" />
                          {chart.installed ? "Install again" : "Install"}
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Install dialog */}
      <Dialog open={installDialog.open} onOpenChange={(open) => setInstallDialog((prev) => ({ ...prev, open }))}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleInstall} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <Rocket className="text-primary size-4" />
                Install <span className="text-primary">{installDialog.chart?.name}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Deploy chart version {installDialog.chart?.version} as a new Helm release.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 py-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="release-name" className="text-xs">
                  Release name
                </Label>
                <Input
                  id="release-name"
                  aria-invalid={!isReleaseNameValid}
                  value={installDialog.releaseName}
                  onChange={(e) => setInstallDialog((prev) => ({ ...prev, releaseName: e.target.value }))}
                  className="h-8 text-xs"
                  placeholder="my-release"
                />
                {!isReleaseNameValid && (
                  <p className="text-destructive text-xs">Use lowercase letters, digits and dashes</p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="release-namespace" className="text-xs">
                  Namespace
                </Label>
                <Select
                  value={installDialog.namespace}
                  onValueChange={(v) => setInstallDialog((prev) => ({ ...prev, namespace: v }))}
                >
                  <SelectTrigger id="release-namespace" className="w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(namespaces.length ? namespaces : ["default"]).map((ns) => (
                      <SelectItem key={ns} value={ns} className="text-xs">
                        {ns}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setInstallDialog((prev) => ({ ...prev, open: false }))}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={!isReleaseNameValid || pending !== null}>
                {pending && <Loader2 className="animate-spin" />}
                {pending ? "Installing..." : "Install"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
