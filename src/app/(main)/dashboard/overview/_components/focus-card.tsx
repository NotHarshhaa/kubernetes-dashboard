"use client";

import { ArrowUpRight, Box, Rocket, Server } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ResourceStatusBadge } from "@/app/(main)/dashboard/_components/resource-status-badge";
import { SectionTabsList, SectionTabsTrigger } from "@/app/(main)/dashboard/_components/section-tabs";
import { SegmentBar } from "@/app/(main)/dashboard/_components/stat-card";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import type { Deployment, Node, Pod } from "@/lib/api-client";
import { formatAge } from "@/lib/k8s-format";

const MAX_ITEMS = 6;

interface FocusItem {
  id: string;
  name: string;
  detail: string;
  status: string;
  ready: number;
  total: number;
  unit: string;
}

interface FocusCardProps {
  /** Undefined while loading. */
  data: { pods: Pod[]; deployments: Deployment[]; nodes: Node[] } | undefined;
  isHealthy: (pod: Pod) => boolean;
}

function deploymentStatus({ replicas, readyReplicas }: Deployment) {
  if (replicas === 0) return "Scaled to zero";
  if (readyReplicas === 0) return "Unavailable";
  return readyReplicas < replicas ? "Progressing" : "Available";
}

export function FocusCard({ data, isHealthy }: FocusCardProps) {
  const [tab, setTab] = useState("pods");

  // Pods that need attention come first, then the newest.
  const pods = [...(data?.pods ?? [])].sort(
    (a, b) => Number(isHealthy(a)) - Number(isHealthy(b)) || b.createdAt.localeCompare(a.createdAt),
  );
  const deployments = [...(data?.deployments ?? [])].sort(
    (a, b) => b.replicas - b.readyReplicas - (a.replicas - a.readyReplicas) || b.age.localeCompare(a.age),
  );
  const nodes = [...(data?.nodes ?? [])].sort((a, b) => Number(a.status === "Ready") - Number(b.status === "Ready"));

  const sections = {
    pods: {
      icon: Box,
      href: "/dashboard/pods",
      items: pods.map((pod): FocusItem => {
        const [ready = 0, total = 0] = pod.ready.split("/").map(Number);
        return {
          id: `${pod.namespace}/${pod.name}`,
          name: pod.name,
          detail: `${pod.namespace}, ${formatAge(pod.createdAt)} old`,
          status: pod.status,
          ready,
          total,
          unit: "containers",
        };
      }),
    },
    deployments: {
      icon: Rocket,
      href: "/dashboard/deployments",
      items: deployments.map(
        (deployment): FocusItem => ({
          id: `${deployment.namespace}/${deployment.name}`,
          name: deployment.name,
          detail: `${deployment.namespace}, ${formatAge(deployment.age)} old`,
          status: deploymentStatus(deployment),
          ready: deployment.readyReplicas,
          total: deployment.replicas,
          unit: "replicas",
        }),
      ),
    },
    nodes: {
      icon: Server,
      href: "/dashboard/nodes",
      items: nodes.map((node): FocusItem => {
        const running = (data?.pods ?? []).filter((pod) => pod.node === node.name);
        return {
          id: node.name,
          name: node.name,
          detail: node.roles.join(", ") || node.version,
          status: node.status,
          ready: running.filter(isHealthy).length,
          total: running.length,
          unit: "pods",
        };
      }),
    },
  };
  const section = sections[tab as keyof typeof sections];
  const Icon = section.icon;

  return (
    <Card className="gap-3 px-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={tab} onValueChange={setTab} className="min-w-0">
          <SectionTabsList aria-label="Resources">
            <SectionTabsTrigger value="pods" count={data?.pods.length}>
              Pods
            </SectionTabsTrigger>
            <SectionTabsTrigger value="deployments" count={data?.deployments.length}>
              Deployments
            </SectionTabsTrigger>
            <SectionTabsTrigger value="nodes" count={data?.nodes.length}>
              Nodes
            </SectionTabsTrigger>
          </SectionTabsList>
        </Tabs>
        <Link
          href={section.href}
          prefetch={false}
          className="focus-visible:ring-ring/50 flex items-center gap-1.5 rounded-full px-2 py-1 text-sm outline-none hover:underline focus-visible:ring-3"
        >
          View all <ArrowUpRight className="size-4" />
        </Link>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {!data && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
        {data && section.items.length === 0 && (
          <li className="text-muted-foreground col-span-full py-10 text-center text-sm">Nothing to show here</li>
        )}
        {section.items.slice(0, MAX_ITEMS).map((item) => (
          <li key={item.id} className="bg-surface flex min-w-0 flex-col gap-3 rounded-2xl p-3.5">
            <div className="flex items-center gap-3">
              <span className="bg-foreground/6 flex size-9 shrink-0 items-center justify-center rounded-full">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={item.name}>
                  {item.name}
                </p>
                <p className="text-muted-foreground truncate text-xs">{item.detail}</p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <ResourceStatusBadge status={item.status} />
              <span className="text-muted-foreground text-xs whitespace-nowrap">
                {item.ready}/{item.total} {item.unit}
              </span>
            </div>
            <SegmentBar
              ready={item.ready}
              total={item.total}
              label={`${item.ready} of ${item.total} ${item.unit} ready`}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
