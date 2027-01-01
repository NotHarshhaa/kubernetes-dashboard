"use client";

import {
  Boxes,
  Container,
  EllipsisVertical,
  FileCode2,
  type LucideIcon,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Scaling,
  Search,
  SquareTerminal,
  Terminal,
  Trash2,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { ConfirmDialog, type ConfirmRequest, deleteRequest } from "@/app/(main)/dashboard/_components/confirm-dialog";
import { ImageNames } from "@/app/(main)/dashboard/_components/image-names";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { PodExecDialog } from "@/app/(main)/dashboard/_components/pod-exec-dialog";
import { PodLogsDialog } from "@/app/(main)/dashboard/_components/pod-logs-dialog";
import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { ScaleDialog, type ScaleTarget } from "@/app/(main)/dashboard/_components/scale-dialog";
import { SectionTabsList, SectionTabsTrigger } from "@/app/(main)/dashboard/_components/section-tabs";
import { Meter, StatCard } from "@/app/(main)/dashboard/_components/stat-card";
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
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type Pod } from "@/lib/api-client";
import { formatAge, formatTimeAgo } from "@/lib/k8s-format";

export function WorkloadsView() {
  const namespaces = useNamespaces();
  const [search, setSearch] = useState("");
  const [namespaceFilter, setNamespaceFilter] = useState("all");
  const [activeTab, setActiveTab] = useState("deployments");

  const [scaleTarget, setScaleTarget] = useState<ScaleTarget | null>(null);
  const [logsPod, setLogsPod] = useState<Pod | null>(null);
  const [execPod, setExecPod] = useState<Pod | null>(null);
  const [yamlTarget, setYamlTarget] = useState<YamlTarget | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const {
    data: workloads,
    error,
    loading,
    refreshing,
    refresh,
  } = useClusterData(() => apiClient.getWorkloads(namespaceFilter), { key: namespaceFilter });
  const { pending, run } = useResourceAction(refresh);

  const matchesSearch = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());

  const summary = workloads?.summary;
  const share = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);
  const summaryCards: { label: string; value?: number; share?: number; icon: LucideIcon }[] = [
    { label: "Workloads", value: summary?.totalWorkloads, icon: Boxes },
    {
      label: "Healthy",
      value: summary?.healthyWorkloads,
      share: summary && share(summary.healthyWorkloads, summary.totalWorkloads),
      icon: Zap,
    },
    { label: "Pods", value: summary?.totalPods, icon: Container },
    {
      label: "Running pods",
      value: summary?.runningPods,
      share: summary && share(summary.runningPods, summary.totalPods),
      icon: Container,
    },
  ];

  const deployments = (workloads?.deployments ?? []).filter((d) => matchesSearch(d.name));
  const statefulSets = (workloads?.statefulSets ?? []).filter((d) => matchesSearch(d.name));
  const daemonSets = (workloads?.daemonSets ?? []).filter((d) => matchesSearch(d.name));
  const jobs = (workloads?.jobs ?? []).filter((d) => matchesSearch(d.name));
  const cronJobs = (workloads?.cronJobs ?? []).filter((d) => matchesSearch(d.name));
  const pods = (workloads?.pods ?? []).filter((d) => matchesSearch(d.name));

  const openYaml = (kind: string, name: string, namespace: string) => setYamlTarget({ kind, name, namespace });

  const rowMenu = (kind: string, name: string, namespace: string, children: React.ReactNode) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-7" aria-label={`${kind} actions`}>
          <EllipsisVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {children}
        <DropdownMenuItem onClick={() => openYaml(kind, name, namespace)}>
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
        title="Workload Controllers"
        description="Deployments, StatefulSets, DaemonSets, Jobs and CronJobs with lifecycle actions."
      >
        <div className="relative w-full md:w-64">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Search workloads..."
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

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {summaryCards.map((card) => (
          <StatCard
            key={card.label}
            label={card.label}
            icon={card.icon}
            value={loading ? undefined : (card.value ?? "-")}
          >
            {card.share !== undefined && (
              <Meter value={card.share} label={`${card.label}: ${Math.round(card.share)}%`} />
            )}
          </StatCard>
        ))}
      </div>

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

          <Tabs value={activeTab} onValueChange={setActiveTab} className="px-4">
            <SectionTabsList>
              <SectionTabsTrigger value="deployments" count={deployments.length}>
                Deployments
              </SectionTabsTrigger>
              <SectionTabsTrigger value="statefulsets" count={statefulSets.length}>
                StatefulSets
              </SectionTabsTrigger>
              <SectionTabsTrigger value="daemonsets" count={daemonSets.length}>
                DaemonSets
              </SectionTabsTrigger>
              <SectionTabsTrigger value="jobs" count={jobs.length}>
                Jobs
              </SectionTabsTrigger>
              <SectionTabsTrigger value="cronjobs" count={cronJobs.length}>
                CronJobs
              </SectionTabsTrigger>
              <SectionTabsTrigger value="pods" count={pods.length}>
                Pods
              </SectionTabsTrigger>
            </SectionTabsList>

            {/* Deployments */}
            <TabsContent value="deployments" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Replicas</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Image</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : deployments.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Boxes} message="No deployments found" />
                  ) : (
                    deployments.map((d) => (
                      <TableRow key={`${d.namespace}-${d.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{d.name}</TableCell>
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
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {formatAge(d.age)}
                        </TableCell>
                        <TableCell>
                          {rowMenu(
                            "Deployment",
                            d.name,
                            d.namespace,
                            <>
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
                            </>,
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            {/* StatefulSets */}
            <TabsContent value="statefulsets" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Replicas</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Service</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : statefulSets.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Boxes} message="No StatefulSets found" />
                  ) : (
                    statefulSets.map((s) => (
                      <TableRow key={`${s.namespace}-${s.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{s.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {s.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {s.readyReplicas}/{s.replicas}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {s.serviceName}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {formatAge(s.age)}
                        </TableCell>
                        <TableCell>
                          {rowMenu(
                            "StatefulSet",
                            s.name,
                            s.namespace,
                            <>
                              <DropdownMenuItem
                                onClick={() =>
                                  setScaleTarget({
                                    kind: "StatefulSet",
                                    name: s.name,
                                    namespace: s.namespace,
                                    replicas: s.replicas,
                                  })
                                }
                              >
                                <Scaling /> Scale
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={pending !== null}
                                onClick={() => run(s.name, () => apiClient.restartStatefulSet(s.name, s.namespace))}
                              >
                                <RotateCcw /> Rolling Restart
                              </DropdownMenuItem>
                            </>,
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            {/* DaemonSets */}
            <TabsContent value="daemonsets" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Scheduled</TableHead>
                    <TableHead className="font-normal">Ready</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Age</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : daemonSets.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Boxes} message="No DaemonSets found" />
                  ) : (
                    daemonSets.map((ds) => (
                      <TableRow key={`${ds.namespace}-${ds.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{ds.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {ds.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">{ds.desiredNumberScheduled}</TableCell>
                        <TableCell className="text-xs tabular-nums">{ds.numberReady}</TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {formatAge(ds.age)}
                        </TableCell>
                        <TableCell>
                          {rowMenu(
                            "DaemonSet",
                            ds.name,
                            ds.namespace,
                            <DropdownMenuItem
                              disabled={pending !== null}
                              onClick={() => run(ds.name, () => apiClient.restartDaemonSet(ds.name, ds.namespace))}
                            >
                              <RotateCcw /> Rolling Restart
                            </DropdownMenuItem>,
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            {/* Jobs */}
            <TabsContent value="jobs" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="font-normal">Completions</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Duration</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : jobs.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Zap} message="No jobs found" />
                  ) : (
                    jobs.map((j) => (
                      <TableRow key={`${j.namespace}-${j.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{j.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {j.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={j.status} />
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">
                          {j.succeeded}/{j.completions}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {j.duration || "-"}
                        </TableCell>
                        <TableCell>{rowMenu("Job", j.name, j.namespace, null)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            {/* CronJobs */}
            <TabsContent value="cronjobs" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Schedule</TableHead>
                    <TableHead className="font-normal">Suspend</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Last Schedule</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : cronJobs.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Zap} message="No CronJobs found" />
                  ) : (
                    cronJobs.map((cj) => (
                      <TableRow key={`${cj.namespace}-${cj.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{cj.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {cj.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{cj.schedule}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              cj.suspend
                                ? "gap-1 text-[10px] border-transparent bg-highlight text-highlight-foreground"
                                : "gap-1 text-[10px] border-transparent bg-foreground/8 text-foreground"
                            }
                          >
                            {cj.suspend ? <Pause className="size-3" /> : <Play className="size-3" />}
                            {cj.suspend ? "Suspended" : "Active"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden text-xs md:table-cell">
                          {cj.lastScheduleTime ? formatTimeAgo(cj.lastScheduleTime) : "never"}
                        </TableCell>
                        <TableCell>
                          {rowMenu(
                            "CronJob",
                            cj.name,
                            cj.namespace,
                            <>
                              <DropdownMenuItem
                                disabled={pending !== null}
                                onClick={() => run(cj.name, () => apiClient.triggerCronJob(cj.name, cj.namespace))}
                              >
                                <Play /> Trigger Now
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={pending !== null}
                                onClick={() =>
                                  run(cj.name, () => apiClient.toggleCronJobSuspend(cj.name, cj.namespace))
                                }
                              >
                                {cj.suspend ? <Play /> : <Pause />}
                                {cj.suspend ? "Resume" : "Suspend"}
                              </DropdownMenuItem>
                            </>,
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TabsContent>

            {/* Pods */}
            <TabsContent value="pods" className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="font-normal">Name</TableHead>
                    <TableHead className="font-normal">Namespace</TableHead>
                    <TableHead className="font-normal">Status</TableHead>
                    <TableHead className="font-normal">Ready</TableHead>
                    <TableHead className="hidden font-normal md:table-cell">Node</TableHead>
                    <TableHead className="w-10 font-normal" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoading columns={6} />
                  ) : pods.length === 0 ? (
                    <TableEmpty failed={error !== null} columns={6} icon={Container} message="No pods found" />
                  ) : (
                    pods.map((p) => (
                      <TableRow key={`${p.namespace}-${p.name}`} className="hover:bg-muted/40">
                        <TableCell className="text-xs font-semibold">{p.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {p.namespace}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <ResourceStatusBadge status={p.status} />
                        </TableCell>
                        <TableCell className="text-xs tabular-nums">{p.ready}</TableCell>
                        <TableCell className="text-muted-foreground hidden max-w-[160px] truncate text-xs md:table-cell">
                          {p.node}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="size-7" aria-label="Pod actions">
                                <EllipsisVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setLogsPod(p)}>
                                <Terminal /> Live Logs
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={p.phase !== "Running"} onClick={() => setExecPod(p)}>
                                <SquareTerminal /> Exec Shell
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openYaml("Pod", p.name, p.namespace)}>
                                <FileCode2 /> View YAML
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => setConfirm(deleteRequest("Pod", p.name, p.namespace))}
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

      <PodLogsDialog pod={logsPod} onClose={() => setLogsPod(null)} />
      <PodExecDialog pod={execPod} onClose={() => setExecPod(null)} />
      <YamlViewerDialog target={yamlTarget} onClose={() => setYamlTarget(null)} />
      <ScaleDialog target={scaleTarget} onClose={() => setScaleTarget(null)} onDone={refresh} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} onDone={refresh} />
    </div>
  );
}
