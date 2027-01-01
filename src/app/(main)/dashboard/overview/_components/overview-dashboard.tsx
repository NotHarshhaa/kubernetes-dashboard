"use client";

import { RefreshCw, Rocket } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ActivityFeed } from "@/app/(main)/dashboard/_components/activity-feed";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { QuickActions } from "@/app/(main)/dashboard/_components/quick-actions";
import { ResourceCharts } from "@/app/(main)/dashboard/_components/resource-charts";
import { useNodeUsage } from "@/app/(main)/dashboard/_components/use-node-usage";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type Pod } from "@/lib/api-client";
import { getClusterDisplayName } from "@/lib/dashboard-settings";

import { CostCard } from "./cost-card";
import { FocusCard } from "./focus-card";
import { HeroCard } from "./hero-card";
import { NodeLoadCard } from "./node-load-card";
import { WarningsCard } from "./warnings-card";
import { buildTimeline, WorkloadTimeline } from "./workload-timeline";

const isHealthy = (pod: Pod) => pod.status === "Running" || pod.phase === "Succeeded";

export function OverviewDashboard() {
  const { data, error, loading, refreshing, refresh } = useClusterData(async () => {
    const [info, pods, nodes, deployments, jobs] = await Promise.all([
      apiClient.getClusterInfo(),
      apiClient.getPods(),
      apiClient.getNodes(),
      apiClient.getDeployments(),
      apiClient.getJobs(),
    ]);
    return { info, pods, nodes, deployments, jobs, loadedAt: Date.now() };
  });
  const usage = useNodeUsage();
  const events = useClusterData(() => apiClient.getEvents());
  const [displayName, setDisplayName] = useState("");
  useEffect(() => setDisplayName(getClusterDisplayName()), []);

  const failingPods = data?.pods.filter((pod) => !isHealthy(pod));
  const refreshAll = () => Promise.all([refresh(), usage.refresh(), events.refresh()]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Dashboard"
        description={
          data &&
          `${displayName || data.info.name}, Kubernetes ${data.info.version}${data.info.mode === "demo" ? ", sample data" : ""}`
        }
        stats={[
          { value: failingPods?.length, label: "Unhealthy pods" },
          { value: data?.pods.filter((pod) => pod.status === "Running").length, label: "Running pods" },
          { value: data?.nodes.filter((node) => node.status === "Ready").length, label: "Ready nodes" },
          { value: data?.info.services, label: "Cluster services" },
        ]}
      >
        <Button variant="outline" onClick={refreshAll} disabled={refreshing}>
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
          Refresh
        </Button>
        <Button asChild>
          <Link href="/dashboard/registry" prefetch={false}>
            <Rocket />
            Deploy image
          </Link>
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refreshAll} retrying={refreshing} />

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          {data ? (
            <WorkloadTimeline
              rows={buildTimeline(data.pods, data.jobs, isHealthy, data.loadedAt)}
              now={data.loadedAt}
            />
          ) : (
            loading && <Skeleton className="h-80 rounded-2xl" />
          )}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <NodeLoadCard data={usage.data} error={usage.error} />
            <CostCard />
            <WarningsCard events={events.data} error={events.error} />
          </div>
          {(data || loading) && <FocusCard data={data} isHealthy={isHealthy} />}
          <ResourceCharts usage={usage} />
        </div>
        <div className="grid min-w-0 gap-3 md:max-xl:grid-cols-2">
          <HeroCard usage={usage.data} failingPods={failingPods} isUnreachable={!data && error !== null} />
          <QuickActions onChange={refreshAll} />
          <ActivityFeed events={events} />
        </div>
      </div>
    </div>
  );
}
