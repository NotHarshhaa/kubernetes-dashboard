"use client";

import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  GitCommit,
  GitCompare,
  GitPullRequest,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Workflow,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { SectionTabsList, SectionTabsTrigger } from "@/app/(main)/dashboard/_components/section-tabs";
import { SegmentBar, StatCard } from "@/app/(main)/dashboard/_components/stat-card";
import { TableEmpty, TableLoading } from "@/app/(main)/dashboard/_components/table-state";
import { useResourceAction } from "@/app/(main)/dashboard/_components/use-resource-action";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useClusterData } from "@/hooks/use-cluster-data";
import { useLastValue } from "@/hooks/use-last-value";
import { apiClient } from "@/lib/api-client";
import type { GitOpsApp, GitOpsEngine, GitOpsHealthStatus, GitOpsResourceDrift, GitOpsSyncStatus } from "@/lib/gitops";
import { formatTimeAgo } from "@/lib/k8s-format";

export function GitOpsView() {
  const [engineFilter, setEngineFilter] = useState<GitOpsEngine>("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [diffApp, setDiffApp] = useState<GitOpsApp | null>(null);
  const shownDiffApp = useLastValue(diffApp);

  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getGitOpsData(engineFilter), {
    key: engineFilter,
  });
  const { pending, run } = useResourceAction(refresh);

  const syncApp = (app: GitOpsApp) => run(`sync/${app.id}`, () => apiClient.syncGitOpsApp(app.id));
  const toggleSuspend = (app: GitOpsApp) => run(`suspend/${app.id}`, () => apiClient.toggleSuspendGitOpsApp(app.id));

  const query = search.trim().toLowerCase();
  const filteredApps = (data?.apps ?? []).filter(
    (app) =>
      [app.name, app.repoUrl, app.path].some((text) => text.toLowerCase().includes(query)) &&
      (statusFilter === "all" || app.syncStatus === statusFilter || app.healthStatus === statusFilter),
  );
  const allDrifts = (data?.apps ?? []).flatMap((app) => app.drifts.map((drift) => ({ drift, app })));
  const hasNoEngine = data !== undefined && !data.engines.argocd && !data.engines.flux;

  const getSyncStatusBadge = (status: GitOpsSyncStatus) => {
    switch (status) {
      case "Synced":
        return (
          <Badge className="text-[10px] gap-1 border-transparent bg-foreground/8 text-foreground">
            <CheckCircle2 className="size-3" /> Synced
          </Badge>
        );
      case "OutOfSync":
        return (
          <Badge className="text-[10px] gap-1 border-transparent bg-highlight text-highlight-foreground">
            <AlertTriangle className="size-3" /> Out of Sync
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[10px]">
            {status}
          </Badge>
        );
    }
  };

  const getHealthStatusBadge = (status: GitOpsHealthStatus) => {
    switch (status) {
      case "Healthy":
        return (
          <Badge variant="outline" className="text-[10px] gap-1 border-transparent bg-foreground/8 text-foreground">
            <span className="size-1.5 rounded-full bg-lime-500" /> Healthy
          </Badge>
        );
      case "Progressing":
        return (
          <Badge variant="outline" className="text-[10px] gap-1 border-transparent bg-foreground/8 text-foreground">
            <span className="size-1.5 rounded-full bg-foreground animate-pulse" /> Progressing
          </Badge>
        );
      case "Degraded":
        return (
          <Badge
            variant="outline"
            className="text-[10px] gap-1 border-transparent bg-highlight text-highlight-foreground"
          >
            <XCircle className="size-3" /> Degraded
          </Badge>
        );
      case "Suspended":
        return (
          <Badge variant="outline" className="text-muted-foreground text-[10px] gap-1">
            <PauseCircle className="size-3" /> Suspended
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[10px]">
            {status}
          </Badge>
        );
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Banner */}
      <PageHeader title="GitOps" description="Argo CD and Flux applications, and where the cluster differs from Git">
        {/* Engine filter toggles */}
        <div className="flex items-center rounded-xl p-0.5 bg-surface">
          {[
            ["all", "All Engines"],
            ["argocd", "Argo CD"],
            ["flux", "Flux"],
          ].map(([eng, label]) => (
            <button
              type="button"
              key={eng}
              aria-pressed={engineFilter === eng}
              onClick={() => setEngineFilter(eng as GitOpsEngine)}
              className={`focus-visible:ring-ring/50 rounded-full px-3.5 py-1.5 text-xs transition-colors outline-none focus-visible:ring-3 ${
                engineFilter === eng
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing} className="h-8 gap-1.5 text-xs">
          <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      {hasNoEngine && (
        <Alert>
          <GitPullRequest />
          <AlertTitle>No GitOps controller found</AlertTitle>
          <AlertDescription>
            Install Argo CD or Flux in this cluster to see and sync its applications here.
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Cards Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Applications"
            icon={Workflow}
            value={data.summary.totalApps}
            note={`${data.summary.argoAppsCount} Argo CD, ${data.summary.fluxAppsCount} Flux`}
          />

          <StatCard
            label="Synced"
            icon={Check}
            value={data.summary.syncedCount}
            unit={`of ${data.summary.totalApps}`}
            note={
              data.summary.outOfSyncCount > 0
                ? `${data.summary.outOfSyncCount} out of sync with Git`
                : "None out of sync"
            }
          >
            <SegmentBar
              ready={data.summary.syncedCount}
              total={data.summary.totalApps}
              label={`${data.summary.syncedCount} of ${data.summary.totalApps} synced`}
            />
          </StatCard>

          <StatCard
            label="Healthy"
            icon={Boxes}
            value={data.summary.healthyCount}
            unit={`of ${data.summary.totalApps}`}
            note={data.summary.degradedCount > 0 ? `${data.summary.degradedCount} degraded` : "None degraded"}
          >
            <SegmentBar
              ready={data.summary.healthyCount}
              total={data.summary.totalApps}
              label={`${data.summary.healthyCount} of ${data.summary.totalApps} healthy`}
            />
          </StatCard>

          <StatCard
            label="Drift"
            icon={GitCompare}
            value={data.summary.driftCount}
            note="Resources that differ from Git"
          />
        </div>
      ) : null}

      {/* Main Tabs */}
      <Tabs defaultValue="apps" className="space-y-4">
        <SectionTabsList>
          <SectionTabsTrigger value="apps" count={data && filteredApps.length}>
            Applications
          </SectionTabsTrigger>
          <SectionTabsTrigger value="drift" count={data && allDrifts.length}>
            Drift
          </SectionTabsTrigger>
          <SectionTabsTrigger value="history">Sync History</SectionTabsTrigger>
        </SectionTabsList>

        {/* Tab 1: Applications */}
        <TabsContent value="apps" className="space-y-4">
          <Card>
            <CardHeader className="border-b pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative max-w-sm min-w-[220px] flex-1">
                  <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
                  <Input
                    placeholder="Search by app, repo, or path..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-muted-foreground text-xs font-medium">Status:</span>
                  <div className="flex items-center rounded-xl p-0.5 bg-surface">
                    {[
                      ["all", "All"],
                      ["Synced", "Synced"],
                      ["OutOfSync", "Out of Sync"],
                      ["Degraded", "Degraded"],
                    ].map(([st, label]) => (
                      <button
                        type="button"
                        key={st}
                        aria-pressed={statusFilter === st}
                        onClick={() => setStatusFilter(st)}
                        className={`focus-visible:ring-ring/50 rounded-full px-3 py-1 text-xs transition-colors outline-none focus-visible:ring-3 ${
                          statusFilter === st
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                <TableHeader>
                  <TableRow>
                    <TableHead className="py-3">Application</TableHead>
                    <TableHead className="py-3">Engine</TableHead>
                    <TableHead className="py-3">Sync Status</TableHead>
                    <TableHead className="py-3">Health</TableHead>
                    <TableHead className="py-3 hidden md:table-cell">Git Target</TableHead>
                    <TableHead className="py-3 hidden lg:table-cell">Last Reconciled</TableHead>
                    <TableHead className="py-3 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={7} />
                  ) : filteredApps.length === 0 ? (
                    <TableEmpty
                      failed={error !== null}
                      columns={7}
                      icon={Workflow}
                      message={
                        data?.apps.length === 0
                          ? "No GitOps applications found"
                          : "No applications match the current filters"
                      }
                    />
                  ) : (
                    filteredApps.map((app) => (
                      <TableRow key={app.id} className="hover:bg-muted/40 text-xs">
                        {/* App name */}
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground">{app.name}</span>
                              <Badge variant="outline" className="text-[10px]">
                                {app.kind}
                              </Badge>
                            </div>
                            <span className="text-muted-foreground text-[10px]">
                              {app.namespace} • {app.managedResourcesCount}{" "}
                              {app.managedResourcesCount === 1 ? "resource" : "resources"}
                            </span>
                            {app.message && (
                              <span className="text-muted-foreground max-w-72 truncate text-[10px]" title={app.message}>
                                {app.message}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        {/* Engine */}
                        <TableCell>
                          <Badge
                            className={`text-[10px] ${
                              app.engine === "argocd"
                                ? "border-transparent bg-foreground/8 text-foreground"
                                : "border-transparent bg-foreground/8 text-foreground"
                            }`}
                          >
                            {app.engine === "argocd" ? "Argo CD" : "Flux"}
                          </Badge>
                        </TableCell>

                        {/* Sync status */}
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {getSyncStatusBadge(app.syncStatus)}
                            {app.drifts.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setDiffApp(app)}
                                className="cursor-pointer hover:underline text-[10px]"
                                title="Inspect drifts"
                              >
                                ({app.drifts.length} drifted)
                              </button>
                            )}
                          </div>
                        </TableCell>

                        {/* Health status */}
                        <TableCell>{getHealthStatusBadge(app.healthStatus)}</TableCell>

                        {/* Git Target */}
                        <TableCell className="hidden md:table-cell max-w-[200px]">
                          <div className="flex flex-col gap-0.5">
                            <span className="truncate text-[11px] text-foreground flex items-center gap-1">
                              <GitBranch className="size-3 text-primary shrink-0" />
                              {app.targetRevision}
                            </span>
                            <span className="text-muted-foreground truncate text-[10px]" title={app.path}>
                              {app.path}
                            </span>
                          </div>
                        </TableCell>

                        {/* Last reconciled */}
                        <TableCell className="hidden lg:table-cell text-muted-foreground text-[11px]">
                          <div className="flex items-center gap-1">
                            <Clock className="size-3" />
                            {app.lastSyncedAt ? formatTimeAgo(app.lastSyncedAt) : "never"}
                          </div>
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {app.drifts.length > 0 && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setDiffApp(app)}
                                className="h-7 px-2 text-[11px] border-transparent bg-highlight text-highlight-foreground"
                                aria-label={`Show the drift of ${app.name}`}
                              >
                                <GitCompare className="size-3" />
                                <span className="hidden sm:inline ml-1">Diff</span>
                              </Button>
                            )}

                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!app.canSync || pending !== null}
                              onClick={() => syncApp(app)}
                              className="h-7 px-2 text-[11px] gap-1"
                              title={app.canSync ? "Apply the state in Git now" : "Resume the application to sync it"}
                              aria-label={`Sync ${app.name}`}
                            >
                              <RefreshCw className={`size-3 ${pending === `sync/${app.id}` ? "animate-spin" : ""}`} />
                              <span className="hidden sm:inline">Sync</span>
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={!app.canSuspend || pending !== null}
                              onClick={() => toggleSuspend(app)}
                              className="h-7 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                              title={
                                app.syncPolicy === "Suspended" ? "Resume automatic sync" : "Suspend automatic sync"
                              }
                              aria-label={`${app.syncPolicy === "Suspended" ? "Resume" : "Suspend"} ${app.name}`}
                            >
                              {app.syncPolicy === "Suspended" ? (
                                <PlayCircle className="size-3.5" />
                              ) : (
                                <PauseCircle className="size-3.5 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Drift Inspector */}
        <TabsContent value="drift" className="space-y-4">
          <Card>
            <CardHeader className="border-b pb-3">
              <div>
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <GitCompare className="size-4" />
                  Drift from Git
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Resources changed in the cluster since they were applied from Git. Flux only reports whether an
                  application is ready, so drift is shown for Argo CD.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {allDrifts.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
                  {error ? <AlertTriangle className="size-6" /> : <CheckCircle2 className="size-6" />}
                  <span>{error ? "Could not be loaded" : "No drift found"}</span>
                </div>
              ) : (
                allDrifts.map(({ drift, app }) => (
                  <div
                    key={`${app.id}/${drift.kind}/${drift.namespace}/${drift.name}/${drift.diffField}`}
                    className="space-y-3 rounded-xl p-4 bg-surface"
                  >
                    <DriftDetails drift={drift} revision={app.targetRevision} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-muted-foreground min-w-0 text-[11px]">
                        <span className="text-foreground font-medium">{app.name}</span>
                        <RepoLink url={app.repoUrl} />
                      </div>
                      <Button size="sm" disabled={!app.canSync || pending !== null} onClick={() => syncApp(app)}>
                        <RefreshCw className={pending === `sync/${app.id}` ? "animate-spin" : ""} />
                        Sync {app.name}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Commit History */}
        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader className="border-b pb-3">
              <div>
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <GitCommit className="size-4 text-primary" />
                  Sync History
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Git revisions that were applied to the cluster
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                <TableHeader>
                  <TableRow>
                    <TableHead className="py-3">Revision</TableHead>
                    <TableHead className="py-3">Application</TableHead>
                    <TableHead className="py-3">Commit Message</TableHead>
                    <TableHead className="py-3 hidden sm:table-cell">Author</TableHead>
                    <TableHead className="py-3 hidden md:table-cell">Time</TableHead>
                    <TableHead className="py-3 text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && <TableLoading columns={6} />}
                  {data?.syncHistory.length === 0 && (
                    <TableEmpty failed={error !== null} columns={6} icon={GitCommit} message="No syncs recorded" />
                  )}
                  {data?.syncHistory.map((item) => (
                    <TableRow key={item.id} className="hover:bg-muted/40 text-xs">
                      <TableCell className="text-primary font-medium">{item.revision || "-"}</TableCell>
                      <TableCell className="font-sans font-medium text-foreground">{item.appName}</TableCell>
                      <TableCell className="font-sans max-w-sm truncate text-muted-foreground">
                        {item.commitMessage ?? "-"}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-muted-foreground text-[11px]">
                        {item.author ?? "-"}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-muted-foreground text-[11px]">
                        {formatTimeAgo(item.timestamp)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={item.status === "SUCCESS" ? "outline" : "destructive"}
                          className={`text-[10px] ${
                            item.status === "SUCCESS" ? "border-transparent bg-foreground/8 text-foreground" : ""
                          }`}
                        >
                          {item.status === "SUCCESS" ? "Succeeded" : "Failed"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={diffApp !== null} onOpenChange={(open) => !open && setDiffApp(null)}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
          <DialogHeader className="pr-8">
            <DialogTitle className="flex items-center gap-2 text-base">
              <GitCompare className="size-4 shrink-0" />
              <span className="break-all">Drift of {shownDiffApp?.name}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Syncing replaces these changes with the state in Git ({shownDiffApp?.targetRevision})
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 space-y-3 overflow-y-auto">
            {shownDiffApp?.drifts.map((drift) => (
              <div
                key={`${drift.kind}/${drift.namespace}/${drift.name}/${drift.diffField}`}
                className="rounded-xl p-3 bg-surface"
              >
                <DriftDetails drift={drift} revision={shownDiffApp.targetRevision} />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setDiffApp(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!diffApp?.canSync || pending !== null}
              onClick={async () => {
                if (diffApp && (await syncApp(diffApp))) setDiffApp(null);
              }}
            >
              <RefreshCw className={pending ? "animate-spin" : ""} />
              Sync now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DriftDetails({ drift, revision }: { drift: GitOpsResourceDrift; revision: string }) {
  const sides = [
    { label: `In Git (${revision})`, value: drift.gitDeclared },
    { label: "In the cluster", value: drift.liveCluster },
  ];
  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold break-all">
          {drift.kind}/{drift.name}
        </span>
        <span className="text-muted-foreground">{drift.namespace}</span>
        <Badge variant="outline" className="text-[10px] border-transparent bg-highlight text-highlight-foreground">
          {drift.diffField}
        </Badge>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {sides.map(({ label, value }) => (
          <div key={label} className="min-w-0 rounded-xl p-2.5 bg-surface">
            <p className="text-muted-foreground mb-1 text-[11px]">{label}</p>
            <p className="break-words">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Repositories can also be given as an SSH address, which a browser cannot open. */
function RepoLink({ url }: { url: string }) {
  if (!/^https?:\/\//.test(url)) return <span className="ml-2 break-all">{url}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="hover:text-foreground ml-2 break-all">
      {url} <ExternalLink className="inline size-3" />
    </a>
  );
}
