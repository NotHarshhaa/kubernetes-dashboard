// Cost model for the FinOps screen: prices cluster capacity and finds reservations that are not used.

import {
  bytesToGib,
  formatBytes,
  formatCores,
  parseBytes,
  parseCpu,
  toCpuQuantity,
  toMemoryQuantity,
} from "./k8s-format";
import type { Node, PersistentVolume, PersistentVolumeClaim, Pod } from "./k8s-store";

export type CloudProvider = "aws" | "gcp" | "azure" | "custom";

export interface PricingRates {
  cpuHourly: number; // $ per vCPU hour
  memoryHourlyGb: number; // $ per GiB hour
  storageMonthlyGb: number; // $ per GiB month
  gpuHourly: number; // $ per GPU hour
}

/** Blended on-demand list-price estimates. Discounts and the exact instance types are not known here. */
export const CLOUD_PRICING_PROFILES: Record<CloudProvider, PricingRates> = {
  aws: { cpuHourly: 0.04048, memoryHourlyGb: 0.00543, storageMonthlyGb: 0.08, gpuHourly: 1.85 },
  gcp: { cpuHourly: 0.0316, memoryHourlyGb: 0.0042, storageMonthlyGb: 0.08, gpuHourly: 1.78 },
  azure: { cpuHourly: 0.038, memoryHourlyGb: 0.0051, storageMonthlyGb: 0.085, gpuHourly: 1.9 },
  custom: { cpuHourly: 0.035, memoryHourlyGb: 0.0045, storageMonthlyGb: 0.07, gpuHourly: 1.5 },
};

const HOURS_PER_MONTH = 720;
const DAYS_PER_MONTH = 30;
const FORECAST_DAYS = 14;

export interface NamespaceCost {
  namespace: string;
  monthlyCost: number;
  percentage: number;
  cpuCost: number;
  memoryCost: number;
  storageCost: number;
  gpuCost: number;
  /** Share of requested CPU and memory in use; absent without metrics-server. */
  efficiencyScore?: number;
  podCount: number;
}

export interface CostBreakdownItem {
  dimension: string;
  monthlyCost: number;
  percentage: number;
  color: string;
}

export type RecommendationType = "RIGHTSIZE_WORKLOAD" | "ORPHANED_STORAGE" | "NODE_CONSOLIDATION" | "IDLE_GPU";

export interface CostRecommendation {
  id: string;
  type: RecommendationType;
  title: string;
  description: string;
  resourceKind: string;
  resourceName: string;
  namespace: string;
  currentSpec: string;
  recommendedSpec: string;
  currentMonthlyCost: number;
  projectedMonthlyCost: number;
  monthlySavings: number;
  impactLevel: "LOW" | "MEDIUM" | "HIGH";
  remediationCommand: string;
  /** New requests for a right-sizing recommendation. */
  patch?: { container: string; cpu: string; memory: string };
}

export interface FinOpsData {
  provider: CloudProvider;
  clusterMonthlySpend: number;
  potentialMonthlySavings: number;
  /** Cost of node capacity and storage that no workload has claimed. */
  idleSpend: number;
  /** Share of the spend that workloads have claimed. */
  efficiencyScore: number;
  efficiencyGrade: "A" | "B" | "C" | "D" | "F";
  /** False without metrics-server, when right-sizing cannot be assessed. */
  hasUsageMetrics: boolean;
  forecast: { date: string; spend: number; optimizedSpend: number }[];
  namespaceBreakdown: NamespaceCost[];
  resourceBreakdown: CostBreakdownItem[];
  recommendations: CostRecommendation[];
  summary: {
    totalNodes: number;
    totalCores: number;
    totalMemoryGb: number;
    totalStorageGb: number;
    totalGpus: number;
    totalPods: number;
  };
}

export function computeEfficiencyGrade(score: number): FinOpsData["efficiencyGrade"] {
  if (score >= 85) return "A";
  if (score >= 70) return "B";
  if (score >= 55) return "C";
  if (score >= 40) return "D";
  return "F";
}

export interface FinOpsInput {
  nodes: Node[];
  pods: Pod[];
  claims: PersistentVolumeClaim[];
  volumes: PersistentVolume[];
  /** Cores and bytes per pod, or null when the cluster has no metrics-server. */
  usage: { name: string; namespace?: string; cpu: number; memory: number }[] | null;
}

interface Amount {
  cpu: number;
  memory: number;
  gpus: number;
}

const round = (value: number) => Math.round(value * 100) / 100;
const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);
const sumOf = <T>(items: T[], value: (item: T) => number) => items.reduce((total, item) => total + value(item), 0);

function getImpact(savings: number): CostRecommendation["impactLevel"] {
  if (savings >= 100) return "HIGH";
  return savings >= 25 ? "MEDIUM" : "LOW";
}

const podRequests = (pod: Pod): Amount => ({
  cpu: sumOf(pod.containers ?? [], (c) => parseCpu(c.resources?.cpuRequest)),
  memory: sumOf(pod.containers ?? [], (c) => parseBytes(c.resources?.memoryRequest)),
  gpus: sumOf(pod.containers ?? [], (c) => c.resources?.gpus ?? 0),
});

const addUp = (amounts: Amount[]): Amount => ({
  cpu: sumOf(amounts, (a) => a.cpu),
  memory: sumOf(amounts, (a) => a.memory),
  gpus: sumOf(amounts, (a) => a.gpus),
});

export function analyzeCosts(provider: CloudProvider, input: FinOpsInput): FinOpsData {
  const { nodes, claims, volumes, usage } = input;
  const rates = CLOUD_PRICING_PROFILES[provider];
  // Only pods placed on a node and still running hold capacity.
  const pods = input.pods.filter((p) => p.node && p.phase !== "Succeeded" && p.phase !== "Failed");

  const cpuCost = (cores: number) => cores * rates.cpuHourly * HOURS_PER_MONTH;
  const memoryCost = (bytes: number) => bytesToGib(bytes) * rates.memoryHourlyGb * HOURS_PER_MONTH;
  const gpuCost = (gpus: number) => gpus * rates.gpuHourly * HOURS_PER_MONTH;
  const storageCost = (bytes: number) => bytesToGib(bytes) * rates.storageMonthlyGb;
  const costOf = (a: Amount) => cpuCost(a.cpu) + memoryCost(a.memory) + gpuCost(a.gpus);

  const nodeCapacity = (node: Node): Amount => ({
    cpu: parseCpu(node.cpuCapacity),
    memory: parseBytes(node.memoryCapacity),
    gpus: node.gpu?.count ?? 0,
  });
  const capacity = addUp(nodes.map(nodeCapacity));
  const storageBytes = sumOf(volumes, (v) => parseBytes(v.capacity));
  const spend = costOf(capacity) + storageCost(storageBytes);

  const usageOf = (group: Pod[]) => {
    const names = new Set(group.map((p) => `${p.namespace}/${p.name}`));
    const readings = (usage ?? []).filter((u) => names.has(`${u.namespace}/${u.name}`));
    return { count: readings.length, cpu: sumOf(readings, (u) => u.cpu), memory: sumOf(readings, (u) => u.memory) };
  };

  // --- Cost per namespace: what its pods reserve plus its claimed volumes ---
  const namespaces = [...new Set([...pods.map((p) => p.namespace), ...claims.map((c) => c.namespace)])];
  const namespaceBreakdown = namespaces
    .map((namespace): NamespaceCost => {
      const own = pods.filter((p) => p.namespace === namespace);
      const requested = addUp(own.map(podRequests));
      const bound = claims.filter((c) => c.namespace === namespace && c.status === "Bound");
      const storage = storageCost(sumOf(bound, (c) => parseBytes(c.capacity)));
      const total = costOf(requested) + storage;
      const used = usageOf(own);
      const reserved = cpuCost(requested.cpu) + memoryCost(requested.memory);
      return {
        namespace,
        monthlyCost: round(total),
        percentage: percent(total, spend),
        cpuCost: round(cpuCost(requested.cpu)),
        memoryCost: round(memoryCost(requested.memory)),
        storageCost: round(storage),
        gpuCost: round(gpuCost(requested.gpus)),
        efficiencyScore:
          used.count > 0 && reserved > 0
            ? Math.min(100, Math.round(((cpuCost(used.cpu) + memoryCost(used.memory)) / reserved) * 100))
            : undefined,
        podCount: own.length,
      };
    })
    .sort((a, b) => b.monthlyCost - a.monthlyCost);

  // --- Recommendations ---
  const recommendations: CostRecommendation[] = [];
  const recommend = (item: Omit<CostRecommendation, "monthlySavings" | "impactLevel">) => {
    const monthlySavings = round(item.currentMonthlyCost - item.projectedMonthlyCost);
    if (monthlySavings < 1) return;
    recommendations.push({ ...item, monthlySavings, impactLevel: getImpact(monthlySavings) });
  };

  const workloads = new Map<string, Pod[]>();
  for (const pod of pods) {
    if (pod.owner?.kind !== "Deployment" && pod.owner?.kind !== "StatefulSet") continue;
    const key = `${pod.owner.kind}/${pod.namespace}/${pod.owner.name}`;
    workloads.set(key, [...(workloads.get(key) ?? []), pod]);
  }
  for (const [key, group] of workloads) {
    const [{ owner, namespace, containers = [] }] = group;
    const used = usageOf(group);
    // metrics-server readings are per pod here, so they only identify the container when there is one.
    if (!owner || containers.length !== 1 || used.count !== group.length) continue;
    const requested = podRequests(group[0]);
    const cpu = used.cpu / group.length;
    const memory = used.memory / group.length;
    const oversizedCpu = requested.cpu > 0.1 && cpu < requested.cpu * 0.4;
    const oversizedMemory = requested.memory > 128 * 1024 ** 2 && memory < requested.memory * 0.4;
    if (!oversizedCpu && !oversizedMemory) continue;
    // Twice the observed CPU and 1.5 times the observed memory leave room for peaks.
    const target: Amount = {
      cpu: oversizedCpu ? Math.max(0.1, Math.ceil(cpu * 2 * 20) / 20) : requested.cpu,
      memory: oversizedMemory
        ? Math.max(128, Math.ceil((memory * 1.5) / 1024 ** 2 / 64) * 64) * 1024 ** 2
        : requested.memory,
      gpus: requested.gpus,
    };
    const patch = {
      container: containers[0].name,
      cpu: toCpuQuantity(target.cpu),
      memory: toMemoryQuantity(target.memory),
    };
    const replicas = `${group.length} ${group.length === 1 ? "replica" : "replicas"}`;
    const describe = (a: Amount) => `${formatCores(a.cpu)} CPU / ${formatBytes(a.memory)} requested, ${replicas}`;
    recommend({
      id: `rightsize/${key}`,
      type: "RIGHTSIZE_WORKLOAD",
      title: `Right-size ${owner.kind} ${owner.name}`,
      description: `Each pod requests ${formatCores(requested.cpu)} CPU and ${formatBytes(requested.memory)}, and currently uses ${formatCores(cpu)} CPU and ${formatBytes(memory)}. Check peak usage before applying.`,
      resourceKind: owner.kind,
      resourceName: owner.name,
      namespace,
      currentSpec: describe(requested),
      recommendedSpec: describe(target),
      currentMonthlyCost: round(costOf(requested) * group.length),
      projectedMonthlyCost: round(costOf(target) * group.length),
      remediationCommand: `kubectl set resources ${owner.kind.toLowerCase()} ${owner.name} -n ${namespace} -c ${patch.container} --requests=cpu=${patch.cpu},memory=${patch.memory}`,
      patch,
    });
  }

  for (const claim of claims) {
    if (claim.status !== "Bound" || claim.usedBy.length > 0) continue;
    recommend({
      id: `pvc/${claim.namespace}/${claim.name}`,
      type: "ORPHANED_STORAGE",
      title: `Delete unused claim ${claim.name}`,
      description: `No pod mounts this ${claim.capacity} volume. Take a snapshot first if its data may still be needed.`,
      resourceKind: "PersistentVolumeClaim",
      resourceName: claim.name,
      namespace: claim.namespace,
      currentSpec: `${claim.capacity} (${claim.storageClass})`,
      recommendedSpec: "Delete the claim",
      currentMonthlyCost: round(storageCost(parseBytes(claim.capacity))),
      projectedMonthlyCost: 0,
      remediationCommand: `kubectl delete pvc ${claim.name} -n ${claim.namespace}`,
    });
  }
  for (const volume of volumes) {
    if (volume.status !== "Released") continue;
    recommend({
      id: `pv/${volume.name}`,
      type: "ORPHANED_STORAGE",
      title: `Remove released volume ${volume.name}`,
      description: `Its claim (${volume.claim}) is gone. With the ${volume.reclaimPolicy} policy, the disk behind it must be removed with your cloud provider as well.`,
      resourceKind: "PersistentVolume",
      resourceName: volume.name,
      namespace: "",
      currentSpec: `${volume.capacity} (${volume.storageClass})`,
      recommendedSpec: "Delete the volume",
      currentMonthlyCost: round(storageCost(parseBytes(volume.capacity))),
      projectedMonthlyCost: 0,
      remediationCommand: `kubectl delete pv ${volume.name}`,
    });
  }

  const workers = nodes
    .filter((n) => n.status === "Ready" && !n.roles.some((r) => r === "control-plane" || r === "master"))
    .map((node) => {
      const total = nodeCapacity(node);
      const requested = addUp(
        pods.filter((p) => p.node === node.name && p.owner?.kind !== "DaemonSet").map(podRequests),
      );
      const share = Math.max(percent(requested.cpu, total.cpu), percent(requested.memory, total.memory));
      return { node, total, requested, share };
    });
  const drain = (name: string) => `kubectl drain ${name} --ignore-daemonsets --delete-emptydir-data`;
  for (const { node, total, requested } of workers) {
    if (total.gpus === 0 || requested.gpus > 0) continue;
    recommend({
      id: `gpu/${node.name}`,
      type: "IDLE_GPU",
      title: `Release idle GPU node ${node.name}`,
      description: `No pod requests any of its ${total.gpus} ${node.gpu?.model ?? "GPU"} cards. Drain the node, then remove it from its node pool.`,
      resourceKind: "Node",
      resourceName: node.name,
      namespace: "",
      currentSpec: `${total.gpus} GPUs, ${formatCores(total.cpu)} CPU, ${formatBytes(total.memory)}`,
      recommendedSpec: "Drain and remove",
      currentMonthlyCost: round(costOf(total)),
      projectedMonthlyCost: 0,
      remediationCommand: drain(node.name),
    });
  }
  // One node at a time: draining it changes what the others can take.
  const [candidate] = workers.filter((w) => w.total.gpus === 0 && w.share < 20).sort((a, b) => a.share - b.share);
  if (candidate) {
    const others = workers.filter((w) => w !== candidate);
    const free = (key: "cpu" | "memory") => sumOf(others, (w) => w.total[key] - w.requested[key]);
    const fits = candidate.requested.cpu < free("cpu") * 0.8 && candidate.requested.memory < free("memory") * 0.8;
    if (others.length > 0 && fits) {
      recommend({
        id: `node/${candidate.node.name}`,
        type: "NODE_CONSOLIDATION",
        title: `Consolidate node ${candidate.node.name}`,
        description: `Workloads reserve only ${candidate.share}% of this node, and the other workers have room for them. Drain the node, then remove it from its node pool.`,
        resourceKind: "Node",
        resourceName: candidate.node.name,
        namespace: "",
        currentSpec: `${formatCores(candidate.total.cpu)} CPU, ${formatBytes(candidate.total.memory)}`,
        recommendedSpec: "Drain and remove",
        currentMonthlyCost: round(costOf(candidate.total)),
        projectedMonthlyCost: 0,
        remediationCommand: drain(candidate.node.name),
      });
    }
  }
  recommendations.sort((a, b) => b.monthlySavings - a.monthlySavings);

  // --- Totals ---
  const claimed = Math.min(
    spend,
    sumOf(namespaceBreakdown, (n) => n.monthlyCost),
  );
  const efficiencyScore = spend > 0 ? Math.round((claimed / spend) * 100) : 0;
  const savings = Math.min(
    spend,
    sumOf(recommendations, (r) => r.monthlySavings),
  );
  const today = Date.now();
  const resource = (dimension: string, cost: number, color: string): CostBreakdownItem => ({
    dimension,
    monthlyCost: round(cost),
    percentage: percent(cost, spend),
    color,
  });

  return {
    provider,
    clusterMonthlySpend: round(spend),
    potentialMonthlySavings: round(savings),
    idleSpend: round(spend - claimed),
    efficiencyScore,
    efficiencyGrade: computeEfficiencyGrade(efficiencyScore),
    hasUsageMetrics: usage !== null,
    forecast: Array.from({ length: FORECAST_DAYS }, (_, i) => ({
      date: new Date(today + (i + 1) * 86400000).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      spend: Math.round((spend / DAYS_PER_MONTH) * (i + 1)),
      optimizedSpend: Math.round(((spend - savings) / DAYS_PER_MONTH) * (i + 1)),
    })),
    namespaceBreakdown,
    resourceBreakdown: [
      resource("Compute (vCPU)", cpuCost(capacity.cpu), "var(--chart-1)"),
      resource("Memory", memoryCost(capacity.memory), "var(--chart-2)"),
      resource("GPU", gpuCost(capacity.gpus), "var(--chart-3)"),
      resource("Persistent storage", storageCost(storageBytes), "var(--chart-4)"),
    ].filter((item) => item.monthlyCost > 0),
    recommendations,
    summary: {
      totalNodes: nodes.length,
      totalCores: capacity.cpu,
      totalMemoryGb: Math.round(bytesToGib(capacity.memory)),
      totalStorageGb: Math.round(bytesToGib(storageBytes)),
      totalGpus: capacity.gpus,
      totalPods: pods.length,
    },
  };
}
