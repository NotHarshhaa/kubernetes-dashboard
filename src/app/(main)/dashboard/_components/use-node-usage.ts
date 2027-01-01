"use client";

import { useEffect, useState } from "react";

import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type NodeResources } from "@/lib/api-client";

const MAX_SAMPLES = 60;

export interface UsageSample {
  time: string;
  cpu: number;
  memory: number;
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const percent = (part: number, total: number): number => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);

export function getClusterUsage({ nodes }: NodeResources) {
  return {
    cpu: percent(sum(nodes.map((n) => n.cpu.current)), sum(nodes.map((n) => n.cpu.total))),
    memory: percent(sum(nodes.map((n) => n.memory.current)), sum(nodes.map((n) => n.memory.total))),
    pods: sum(nodes.map((n) => n.pods)),
    maxPods: sum(nodes.map((n) => n.maxPods)),
  };
}

/** Describes what the usage numbers stand for, which depends on whether the cluster has a metrics-server. */
export const USAGE_SOURCES: Record<NodeResources["source"], string> = {
  "metrics-server": "Usage measured by metrics-server",
  requests: "No metrics-server found: showing what pods reserve, not what they use",
  demo: "Simulated usage of the demo cluster",
};

/** Node usage, plus the samples collected since the screen was opened. Kubernetes keeps no history of its own. */
export function useNodeUsage(auto = true) {
  const usage = useClusterData(() => apiClient.getNodeResources(), { auto });
  const [history, setHistory] = useState<UsageSample[]>([]);
  const { data } = usage;

  useEffect(() => {
    if (!data || data.nodes.length === 0) return;
    const { cpu, memory } = getClusterUsage(data);
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setHistory((previous) => [...previous, { time, cpu, memory }].slice(-MAX_SAMPLES));
  }, [data]);

  return { ...usage, history };
}
