// Cluster mutations behind POST /api/actions.

import * as k8s from "@kubernetes/client-node";

import { listPods } from "./cluster-data";
import { getErrorCode, getLiveConfig, mergePatch, RequestError, strategicMergePatch } from "./k8s-client";
import { k8sStore } from "./k8s-store";

export interface ActionRequest {
  action: "scale" | "restart" | "trigger" | "toggle-suspend" | "cordon" | "uncordon" | "drain" | "cleanup-pods";
  resourceKind?: string;
  resourceName?: string;
  namespace?: string;
  replicas?: number;
}

const MAX_REPLICAS = 1000;

const notFound = (kind: string, name: string) => new RequestError(`${kind} "${name}" not found`, 404);

async function scale(req: Request, kind: string, name: string, namespace: string, replicas: unknown): Promise<string> {
  if (kind !== "Deployment" && kind !== "StatefulSet") throw new RequestError(`${kind} resources cannot be scaled`);
  if (typeof replicas !== "number" || !Number.isInteger(replicas) || replicas < 0 || replicas > MAX_REPLICAS) {
    throw new RequestError(`Replicas must be a whole number between 0 and ${MAX_REPLICAS}`);
  }
  const kc = getLiveConfig(req);
  if (!kc) {
    if (!k8sStore.scale(kind, name, namespace, replicas)) throw notFound(kind, name);
  } else {
    const api = kc.makeApiClient(k8s.AppsV1Api);
    const request = { name, namespace, body: { spec: { replicas } } };
    if (kind === "Deployment") await api.patchNamespacedDeploymentScale(request, mergePatch());
    else await api.patchNamespacedStatefulSetScale(request, mergePatch());
  }
  return `${kind} ${name} scaled to ${replicas} ${replicas === 1 ? "replica" : "replicas"}`;
}

async function restartPod(req: Request, name: string, namespace: string): Promise<string> {
  const pod = (await listPods(req, namespace)).find((p) => p.name === name);
  if (!pod) throw notFound("Pod", name);
  if (!pod.owner) {
    throw new RequestError(
      `Pod ${name} has no controller to recreate it, so restarting would delete it permanently`,
      409,
    );
  }
  const kc = getLiveConfig(req);
  if (!kc) k8sStore.deletePod(name, namespace);
  else await kc.makeApiClient(k8s.CoreV1Api).deleteNamespacedPod({ name, namespace });
  return `Pod ${name} deleted; ${pod.owner.kind} ${pod.owner.name} is starting its replacement`;
}

async function restart(req: Request, kind: string, name: string, namespace: string): Promise<string> {
  if (kind === "Pod") return restartPod(req, name, namespace);
  if (kind !== "Deployment" && kind !== "StatefulSet" && kind !== "DaemonSet") {
    throw new RequestError(`${kind} resources cannot be restarted`);
  }
  const kc = getLiveConfig(req);
  if (!kc) {
    if (!k8sStore.restart(kind, name, namespace)) throw notFound(kind, name);
  } else {
    const api = kc.makeApiClient(k8s.AppsV1Api);
    const annotations = { "kubectl.kubernetes.io/restartedAt": new Date().toISOString() };
    const request = { name, namespace, body: { spec: { template: { metadata: { annotations } } } } };
    if (kind === "Deployment") await api.patchNamespacedDeployment(request, strategicMergePatch());
    else if (kind === "StatefulSet") await api.patchNamespacedStatefulSet(request, strategicMergePatch());
    else await api.patchNamespacedDaemonSet(request, strategicMergePatch());
  }
  return `Rolling restart of ${kind} ${name} started`;
}

async function triggerCronJob(req: Request, name: string, namespace: string): Promise<string> {
  const kc = getLiveConfig(req);
  if (!kc) {
    const job = k8sStore.triggerCronJob(name, namespace);
    if (!job) throw notFound("CronJob", name);
    return `Job ${job.name} created`;
  }
  const api = kc.makeApiClient(k8s.BatchV1Api);
  const cronJob = await api.readNamespacedCronJob({ name, namespace });
  const template = cronJob.spec?.jobTemplate;
  if (!template?.spec) throw new RequestError(`CronJob ${name} has no job template`);
  // Same object "kubectl create job --from=cronjob/<name>" creates. Job names are limited to 63 characters.
  const jobName = `${name.slice(0, 46)}-manual-${Date.now().toString(36)}`;
  await api.createNamespacedJob({
    namespace,
    body: {
      apiVersion: "batch/v1",
      kind: "Job",
      metadata: {
        name: jobName,
        namespace,
        labels: template.metadata?.labels,
        annotations: { ...template.metadata?.annotations, "cronjob.kubernetes.io/instantiate": "manual" },
        ownerReferences: [
          { apiVersion: "batch/v1", kind: "CronJob", name, uid: cronJob.metadata?.uid ?? "", controller: true },
        ],
      },
      spec: template.spec,
    },
  });
  return `Job ${jobName} created`;
}

async function toggleSuspend(req: Request, name: string, namespace: string): Promise<string> {
  const kc = getLiveConfig(req);
  let suspended: boolean | null;
  if (!kc) {
    suspended = k8sStore.toggleCronJobSuspend(name, namespace);
    if (suspended === null) throw notFound("CronJob", name);
  } else {
    const api = kc.makeApiClient(k8s.BatchV1Api);
    suspended = !(await api.readNamespacedCronJob({ name, namespace })).spec?.suspend;
    await api.patchNamespacedCronJob({ name, namespace, body: { spec: { suspend: suspended } } }, mergePatch());
  }
  return `CronJob ${name} ${suspended ? "suspended" : "resumed"}`;
}

export async function cordonNode(req: Request, name: string, cordon: boolean): Promise<string> {
  const kc = getLiveConfig(req);
  if (!kc) {
    if (!k8sStore.cordonNode(name, cordon)) throw notFound("Node", name);
  } else {
    const api = kc.makeApiClient(k8s.CoreV1Api);
    await api.patchNode({ name, body: { spec: { unschedulable: cordon } } }, mergePatch());
  }
  return `Node ${name} ${cordon ? "cordoned" : "uncordoned"}`;
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

export async function drainNode(req: Request, name: string): Promise<string> {
  const kc = getLiveConfig(req);
  if (!kc) {
    const evicted = k8sStore.drainNode(name);
    if (evicted === null) throw notFound("Node", name);
    return `Node ${name} cordoned and ${plural(evicted, "pod")} evicted`;
  }

  await cordonNode(req, name, true);
  const api = kc.makeApiClient(k8s.CoreV1Api);
  const { items } = await api.listPodForAllNamespaces({ fieldSelector: `spec.nodeName=${name}` });
  const evictable = items.filter((pod) => {
    const isDaemonSetPod = pod.metadata?.ownerReferences?.some((o) => o.kind === "DaemonSet");
    const isStaticPod = pod.metadata?.annotations?.["kubernetes.io/config.mirror"] !== undefined;
    return !isDaemonSetPod && !isStaticPod && !pod.metadata?.deletionTimestamp;
  });
  // Like kubectl, refuse to lose pods that nothing will recreate.
  const unmanaged = evictable.filter((pod) => !pod.metadata?.ownerReferences?.length);
  if (unmanaged.length > 0) {
    const names = unmanaged.map((p) => `${p.metadata?.namespace}/${p.metadata?.name}`).join(", ");
    throw new RequestError(
      `Node ${name} was cordoned, but not drained: no controller would recreate ${names}. Delete them first.`,
      409,
    );
  }

  const blocked: string[] = [];
  for (const pod of evictable) {
    const podName = pod.metadata?.name ?? "";
    const namespace = pod.metadata?.namespace ?? "";
    try {
      await api.createNamespacedPodEviction({
        name: podName,
        namespace,
        body: { apiVersion: "policy/v1", kind: "Eviction", metadata: { name: podName, namespace } },
      });
    } catch (error) {
      if (getErrorCode(error) === 404) continue;
      // 429 means a PodDisruptionBudget does not allow the eviction right now.
      if (getErrorCode(error) !== 429) throw error;
      blocked.push(`${namespace}/${podName}`);
    }
  }
  if (blocked.length > 0) {
    throw new RequestError(
      `Node ${name} is cordoned. ${plural(evictable.length - blocked.length, "pod")} evicted; a PodDisruptionBudget is blocking ${blocked.join(", ")}. Try again shortly.`,
      409,
    );
  }
  return `Node ${name} cordoned and ${plural(evictable.length, "pod")} evicted`;
}

/** Deletes finished pods. Pods of Jobs are kept because their logs belong to the job's history. */
async function cleanupPods(req: Request): Promise<string> {
  const finished = (await listPods(req, undefined)).filter(
    (p) => (p.phase === "Succeeded" || p.phase === "Failed") && p.owner?.kind !== "Job",
  );
  const kc = getLiveConfig(req);
  const api = kc?.makeApiClient(k8s.CoreV1Api);
  for (const { name, namespace } of finished) {
    if (api) await api.deleteNamespacedPod({ name, namespace });
    else k8sStore.deletePod(name, namespace);
  }
  return finished.length === 0 ? "No finished pods to clean up" : `Deleted ${plural(finished.length, "finished pod")}`;
}

export async function runAction(req: Request, body: ActionRequest): Promise<string> {
  const { action, resourceKind: kind = "", resourceName: name = "", namespace = "" } = body;
  if (action === "cleanup-pods") return cleanupPods(req);
  if (!name) throw new RequestError("resourceName is required");
  if (action === "cordon" || action === "uncordon") return cordonNode(req, name, action === "cordon");
  if (action === "drain") return drainNode(req, name);

  if (!namespace) throw new RequestError("namespace is required");
  switch (action) {
    case "scale":
      return scale(req, kind, name, namespace, body.replicas);
    case "restart":
      return restart(req, kind, name, namespace);
    case "trigger":
      return triggerCronJob(req, name, namespace);
    case "toggle-suspend":
      return toggleSuspend(req, name, namespace);
    default:
      throw new RequestError(`Unknown action: ${action}`);
  }
}
