// Reads cluster resources for the API routes: from the request's context, or from the demo store.

import * as k8s from "@kubernetes/client-node";

import type { HorizontalPodAutoscalerItem, NodeResources, StorageData, WorkloadSummary } from "./api-client";
import { getErrorCode, getLiveConfig, listOptional } from "./k8s-client";
import { parseBytes, parseCpu } from "./k8s-format";
import {
  mapConfigMap,
  mapCronJob,
  mapDaemonSet,
  mapDeployment,
  mapEvent,
  mapHpa,
  mapIngress,
  mapJob,
  mapNamespace,
  mapNode,
  mapPersistentVolume,
  mapPod,
  mapSecret,
  mapService,
  mapStatefulSet,
  mapStorageClass,
  toIso,
} from "./k8s-mappers";
import type {
  ClusterInfo,
  ConfigMap,
  CronJob,
  DaemonSet,
  Deployment,
  Ingress,
  Job,
  Namespace,
  Node,
  PersistentVolumeClaim,
  Pod,
  ResourceEvent,
  Secret,
  Service,
  StatefulSet,
} from "./k8s-store";
import { k8sStore } from "./k8s-store";

type Scope = string | undefined;

const core = (kc: k8s.KubeConfig) => kc.makeApiClient(k8s.CoreV1Api);
const apps = (kc: k8s.KubeConfig) => kc.makeApiClient(k8s.AppsV1Api);
const batch = (kc: k8s.KubeConfig) => kc.makeApiClient(k8s.BatchV1Api);

export async function listPods(req: Request, namespace: Scope): Promise<Pod[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getPods(namespace);
  const api = core(kc);
  const { items } = namespace ? await api.listNamespacedPod({ namespace }) : await api.listPodForAllNamespaces();
  return items.map(mapPod);
}

export async function listNodes(req: Request): Promise<Node[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getNodes();
  return (await core(kc).listNode()).items.map(mapNode);
}

export async function listNamespaces(req: Request): Promise<Namespace[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getNamespaces();
  const api = core(kc);
  const [namespaces, quotas] = await Promise.all([
    api.listNamespace(),
    // Quotas only add detail, so a missing permission must not hide the namespaces.
    api.listResourceQuotaForAllNamespaces().catch(() => ({ items: [] })),
  ]);
  return namespaces.items.map((ns) => mapNamespace(ns, quotas.items));
}

export async function listDeployments(req: Request, namespace: Scope): Promise<Deployment[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getDeployments(namespace);
  const api = apps(kc);
  const { items } = namespace
    ? await api.listNamespacedDeployment({ namespace })
    : await api.listDeploymentForAllNamespaces();
  return items.map(mapDeployment);
}

export async function listStatefulSets(req: Request, namespace: Scope): Promise<StatefulSet[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getStatefulSets(namespace);
  const api = apps(kc);
  const { items } = namespace
    ? await api.listNamespacedStatefulSet({ namespace })
    : await api.listStatefulSetForAllNamespaces();
  return items.map(mapStatefulSet);
}

export async function listDaemonSets(req: Request, namespace: Scope): Promise<DaemonSet[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getDaemonSets(namespace);
  const api = apps(kc);
  const { items } = namespace
    ? await api.listNamespacedDaemonSet({ namespace })
    : await api.listDaemonSetForAllNamespaces();
  return items.map(mapDaemonSet);
}

export async function listJobs(req: Request, namespace: Scope): Promise<Job[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getJobs(namespace);
  const api = batch(kc);
  const { items } = namespace ? await api.listNamespacedJob({ namespace }) : await api.listJobForAllNamespaces();
  return items.map(mapJob).sort((a, b) => b.startTime.localeCompare(a.startTime));
}

export async function listCronJobs(req: Request, namespace: Scope): Promise<CronJob[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getCronJobs(namespace);
  const api = batch(kc);
  const { items } = namespace
    ? await api.listNamespacedCronJob({ namespace })
    : await api.listCronJobForAllNamespaces();
  return items.map(mapCronJob);
}

export async function getWorkloads(req: Request, namespace: Scope): Promise<WorkloadSummary> {
  const [deployments, statefulSets, daemonSets, jobs, cronJobs, pods] = await Promise.all([
    listDeployments(req, namespace),
    listStatefulSets(req, namespace),
    listDaemonSets(req, namespace),
    listJobs(req, namespace),
    listCronJobs(req, namespace),
    listPods(req, namespace),
  ]);
  const totalWorkloads = deployments.length + statefulSets.length + daemonSets.length + jobs.length + cronJobs.length;
  // Running jobs and suspended cron jobs are normal states, not warnings.
  const warningWorkloads =
    deployments.filter((d) => d.readyReplicas < d.replicas).length +
    statefulSets.filter((s) => s.readyReplicas < s.replicas).length +
    daemonSets.filter((d) => d.numberReady < d.desiredNumberScheduled).length +
    jobs.filter((j) => j.status === "Failed").length;
  return {
    deployments,
    statefulSets,
    daemonSets,
    jobs,
    cronJobs,
    pods,
    summary: {
      totalWorkloads,
      healthyWorkloads: totalWorkloads - warningWorkloads,
      warningWorkloads,
      totalPods: pods.length,
      runningPods: pods.filter((p) => p.status === "Running").length,
    },
  };
}

export async function listServices(req: Request, namespace: Scope): Promise<Service[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getServices(namespace);
  const api = core(kc);
  const { items } = namespace
    ? await api.listNamespacedService({ namespace })
    : await api.listServiceForAllNamespaces();
  return items.map(mapService);
}

export async function listIngresses(req: Request, namespace: Scope): Promise<Ingress[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getIngresses(namespace);
  const api = kc.makeApiClient(k8s.NetworkingV1Api);
  const { items } = namespace
    ? await api.listNamespacedIngress({ namespace })
    : await api.listIngressForAllNamespaces();
  return items.map(mapIngress);
}

export async function listConfigMaps(req: Request, namespace: Scope): Promise<ConfigMap[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getConfigMaps(namespace);
  const api = core(kc);
  const { items } = namespace
    ? await api.listNamespacedConfigMap({ namespace })
    : await api.listConfigMapForAllNamespaces();
  return items.map(mapConfigMap);
}

export async function listSecrets(req: Request, namespace: Scope): Promise<Secret[]> {
  const kc = getLiveConfig(req);
  if (!kc) {
    return k8sStore.getSecrets(namespace).map((secret) => ({
      ...secret,
      data: Object.fromEntries(Object.keys(secret.data).map((key) => [key, ""])),
    }));
  }
  const api = core(kc);
  const { items } = namespace ? await api.listNamespacedSecret({ namespace }) : await api.listSecretForAllNamespaces();
  return items.map(mapSecret);
}

/** Base64-encoded values of one secret, or null when it does not exist. */
export async function readSecretData(
  req: Request,
  namespace: string,
  name: string,
): Promise<Record<string, string> | null> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getSecrets(namespace).find((s) => s.name === name)?.data ?? null;
  return (await core(kc).readNamespacedSecret({ namespace, name })).data ?? {};
}

export async function listPersistentVolumeClaims(
  req: Request,
  namespace: Scope,
  knownPods?: Pod[],
): Promise<PersistentVolumeClaim[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getPersistentVolumeClaims(namespace);
  const api = core(kc);
  const [claims, pods] = await Promise.all([
    namespace
      ? api.listNamespacedPersistentVolumeClaim({ namespace })
      : api.listPersistentVolumeClaimForAllNamespaces(),
    knownPods ?? listPods(req, namespace),
  ]);
  return claims.items.map((claim) => ({
    name: claim.metadata?.name ?? "",
    namespace: claim.metadata?.namespace ?? "",
    status: claim.metadata?.deletionTimestamp ? "Terminating" : (claim.status?.phase ?? "Unknown"),
    volume: claim.spec?.volumeName ?? "-",
    capacity: claim.status?.capacity?.storage ?? claim.spec?.resources?.requests?.storage ?? "-",
    accessModes: claim.spec?.accessModes ?? [],
    storageClass: claim.spec?.storageClassName ?? "-",
    age: toIso(claim.metadata?.creationTimestamp) ?? "",
    usedBy: pods
      .filter((p) => p.namespace === claim.metadata?.namespace && p.claims?.includes(claim.metadata?.name ?? ""))
      .map((p) => p.name),
  }));
}

export async function getStorage(req: Request, namespace: Scope, knownPods?: Pod[]): Promise<StorageData> {
  const kc = getLiveConfig(req);
  const persistentVolumeClaims = await listPersistentVolumeClaims(req, namespace, knownPods);
  if (!kc) {
    return {
      persistentVolumes: k8sStore.getPersistentVolumes(),
      persistentVolumeClaims,
      storageClasses: k8sStore.getStorageClasses(),
    };
  }
  const [volumes, classes] = await Promise.all([
    core(kc).listPersistentVolume(),
    kc.makeApiClient(k8s.StorageV1Api).listStorageClass(),
  ]);
  return {
    persistentVolumes: volumes.items.map(mapPersistentVolume),
    persistentVolumeClaims,
    storageClasses: classes.items.map(mapStorageClass),
  };
}

export async function listEvents(req: Request, namespace: Scope, limit = 200): Promise<ResourceEvent[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getEvents(namespace).toSorted((a, b) => b.timestamp.localeCompare(a.timestamp));
  const api = core(kc);
  const { items } = namespace ? await api.listNamespacedEvent({ namespace }) : await api.listEventForAllNamespaces();
  return items
    .map(mapEvent)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export async function listHpas(req: Request, namespace: Scope): Promise<HorizontalPodAutoscalerItem[]> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getHpas(namespace);
  const api = kc.makeApiClient(k8s.AutoscalingV2Api);
  const items = await listOptional(
    namespace
      ? api.listNamespacedHorizontalPodAutoscaler({ namespace })
      : api.listHorizontalPodAutoscalerForAllNamespaces(),
  );
  return items.map(mapHpa);
}

export interface Usage {
  name: string;
  namespace?: string;
  cpu: number;
  memory: number;
}

const readMetrics = async <T>(request: Promise<{ items: T[] }>): Promise<T[] | null> => {
  try {
    return (await request).items;
  } catch (error) {
    // metrics-server is an optional addon. Missing, starting up or not permitted all mean "no readings".
    const code = getErrorCode(error);
    if (code === 403 || code === 404 || code === 503 || code === undefined) return null;
    throw error;
  }
};

/** Live pod usage in cores and bytes, or null when the cluster has no metrics-server. */
export async function getPodUsage(req: Request): Promise<Usage[] | null> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getPodUsage();
  const items = await readMetrics(new k8s.Metrics(kc).getPodMetrics());
  return (
    items?.map((m) => ({
      name: m.metadata.name,
      namespace: m.metadata.namespace,
      cpu: m.containers.reduce((total, c) => total + parseCpu(c.usage.cpu), 0),
      memory: m.containers.reduce((total, c) => total + parseBytes(c.usage.memory), 0),
    })) ?? null
  );
}

async function getNodeUsage(req: Request): Promise<Usage[] | null> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getNodeUsage();
  const items = await readMetrics(new k8s.Metrics(kc).getNodeMetrics());
  return (
    items?.map((m) => ({
      name: m.metadata.name,
      cpu: parseCpu(m.usage.cpu),
      memory: parseBytes(m.usage.memory),
    })) ?? null
  );
}

/** Requests of pods that occupy a node. Finished pods no longer hold resources. */
export function getRequests(pods: Pod[]): { cpu: number; memory: number; gpus: number } {
  const totals = { cpu: 0, memory: 0, gpus: 0 };
  for (const pod of pods) {
    if (pod.phase === "Succeeded" || pod.phase === "Failed") continue;
    for (const container of pod.containers ?? []) {
      totals.cpu += parseCpu(container.resources?.cpuRequest);
      totals.memory += parseBytes(container.resources?.memoryRequest);
      totals.gpus += container.resources?.gpus ?? 0;
    }
  }
  return totals;
}

export async function getNodeResources(req: Request): Promise<NodeResources> {
  const [nodes, pods, usage] = await Promise.all([listNodes(req), listPods(req, undefined), getNodeUsage(req)]);
  const percent = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 1000) / 10 : 0);
  return {
    source: !getLiveConfig(req) ? "demo" : usage ? "metrics-server" : "requests",
    nodes: nodes.map((node) => {
      const scheduled = pods.filter((p) => p.node === node.name && p.phase !== "Succeeded" && p.phase !== "Failed");
      const requested = getRequests(scheduled);
      const used = usage?.find((u) => u.name === node.name);
      const cpuTotal = parseCpu(node.cpuCapacity);
      const memoryTotal = parseBytes(node.memoryCapacity);
      const cpu = used?.cpu ?? requested.cpu;
      const memory = used?.memory ?? requested.memory;
      return {
        name: node.name,
        status: node.status,
        pressure: node.pressure ?? [],
        cpu: { current: cpu, requested: requested.cpu, total: cpuTotal, percentage: percent(cpu, cpuTotal) },
        memory: {
          current: memory,
          requested: requested.memory,
          total: memoryTotal,
          percentage: percent(memory, memoryTotal),
        },
        storageCapacity: parseBytes(node.storageCapacity),
        pods: scheduled.length,
        maxPods: Number.parseInt(node.podsCapacity, 10) || 0,
      };
    }),
  };
}

export async function getClusterInfo(req: Request): Promise<ClusterInfo> {
  const kc = getLiveConfig(req);
  if (!kc) return k8sStore.getClusterInfo();
  const [version, resources, pods, services, namespaces] = await Promise.all([
    kc.makeApiClient(k8s.VersionApi).getCode(),
    getNodeResources(req),
    listPods(req, undefined),
    listServices(req, undefined),
    core(kc).listNamespace(),
  ]);
  const usage = (key: "cpu" | "memory") => {
    const total = resources.nodes.reduce((sum, n) => sum + n[key].total, 0);
    const current = resources.nodes.reduce((sum, n) => sum + n[key].current, 0);
    return resources.source === "requests" || total === 0 ? undefined : Math.round((current / total) * 1000) / 10;
  };
  return {
    name: kc.getCurrentContext(),
    version: version.gitVersion,
    nodes: resources.nodes.length,
    pods: pods.length,
    services: services.length,
    namespaces: namespaces.items.length,
    cpuUsage: usage("cpu"),
    memoryUsage: usage("memory"),
    mode: "live",
  };
}
