// Maps Kubernetes API objects to the resource types used by the dashboard.

import type * as k8s from "@kubernetes/client-node";

import type { HorizontalPodAutoscalerItem, HpaMetricTarget } from "./api-client";
import { formatDuration } from "./k8s-format";
import type {
  ConfigMap,
  CronJob,
  DaemonSet,
  Deployment,
  Ingress,
  Job,
  Namespace,
  Node,
  PersistentVolume,
  Pod,
  PodContainer,
  ResourceEvent,
  Secret,
  Service,
  StatefulSet,
  StorageClass,
} from "./k8s-store";

export const toIso = (value?: Date | string | null): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

const meta = (object: { metadata?: k8s.V1ObjectMeta }) => ({
  name: object.metadata?.name ?? "",
  namespace: object.metadata?.namespace ?? "",
  labels: object.metadata?.labels ?? {},
});

const age = (object: { metadata?: k8s.V1ObjectMeta }): string => toIso(object.metadata?.creationTimestamp) ?? "";

const images = (template?: { spec?: k8s.V1PodSpec }): string[] =>
  template?.spec?.containers?.map((c) => c.image ?? "") ?? [];

/** The status column kubectl would print: a container's failure reason wins over the pod phase. */
function getPodStatus(pod: k8s.V1Pod): string {
  if (pod.metadata?.deletionTimestamp) return "Terminating";
  let status = pod.status?.reason ?? pod.status?.phase ?? "Unknown";

  const initStatuses = pod.status?.initContainerStatuses ?? [];
  for (const [i, init] of initStatuses.entries()) {
    const { terminated, waiting, running } = init.state ?? {};
    if (terminated?.exitCode === 0 || (running && init.started)) continue;
    if (terminated) return `Init:${terminated.reason ?? `ExitCode:${terminated.exitCode}`}`;
    if (waiting?.reason && waiting.reason !== "PodInitializing") return `Init:${waiting.reason}`;
    return `Init:${i}/${pod.spec?.initContainers?.length ?? initStatuses.length}`;
  }

  let hasRunning = false;
  for (const container of pod.status?.containerStatuses ?? []) {
    const { waiting, terminated, running } = container.state ?? {};
    if (waiting?.reason) status = waiting.reason;
    else if (terminated) status = terminated.reason ?? `ExitCode:${terminated.exitCode}`;
    else if (running && container.ready) hasRunning = true;
  }
  return status === "Completed" && hasRunning ? "Running" : status;
}

/** Finds the served model in "--model x", "--model-id=x" or MODEL_ID style configuration. */
function getModel(container: k8s.V1Container): string | undefined {
  const words = [...(container.command ?? []), ...(container.args ?? [])].join(" ");
  return (
    words.match(/--model(?:-id|-path)?[= ]+([^\s"']+)/)?.[1] ??
    container.env?.find((e) => e.name === "MODEL_ID" || e.name === "MODEL_NAME")?.value
  );
}

function mapContainer(pod: k8s.V1Pod, container: k8s.V1Container): PodContainer {
  const status = pod.status?.containerStatuses?.find((s) => s.name === container.name);
  const { waiting, terminated, running } = status?.state ?? {};
  const failure = terminated ?? status?.lastState?.terminated;
  const requests = container.resources?.requests ?? {};
  const limits = container.resources?.limits ?? {};
  const security = container.securityContext;
  const gpus = Object.entries({ ...requests, ...limits })
    .filter(([key]) => key.endsWith("/gpu") || key.startsWith("nvidia.com/mig-"))
    .reduce((total, [, value]) => total + Number.parseInt(value, 10), 0);

  return {
    name: container.name,
    image: container.image ?? "",
    ready: status?.ready ?? false,
    restartCount: status?.restartCount ?? 0,
    ports: container.ports?.map((p) => p.containerPort),
    state: running ? "Running" : terminated ? "Terminated" : "Waiting",
    // The previous run explains a crash loop better than "CrashLoopBackOff" does.
    reason:
      waiting?.reason === "CrashLoopBackOff"
        ? (failure?.reason ?? waiting.reason)
        : (waiting?.reason ?? failure?.reason),
    exitCode: failure?.exitCode,
    message: waiting?.message ?? failure?.message,
    resources: {
      cpuRequest: requests.cpu,
      memoryRequest: requests.memory,
      cpuLimit: limits.cpu,
      memoryLimit: limits.memory,
      gpus: gpus || undefined,
    },
    security: {
      privileged: security?.privileged,
      runAsNonRoot: security?.runAsNonRoot ?? pod.spec?.securityContext?.runAsNonRoot,
      allowPrivilegeEscalation: security?.allowPrivilegeEscalation,
    },
    model: getModel(container),
  };
}

function getOwner(pod: k8s.V1Pod): Pod["owner"] {
  const owner = pod.metadata?.ownerReferences?.find((o) => o.controller) ?? pod.metadata?.ownerReferences?.[0];
  if (!owner) return undefined;
  const hash = pod.metadata?.labels?.["pod-template-hash"];
  if (owner.kind === "ReplicaSet" && hash && owner.name.endsWith(`-${hash}`)) {
    return { kind: "Deployment", name: owner.name.slice(0, -hash.length - 1) };
  }
  return { kind: owner.kind, name: owner.name };
}

export function mapPod(pod: k8s.V1Pod): Pod {
  const containers = (pod.spec?.containers ?? []).map((c) => mapContainer(pod, c));
  const unscheduled = pod.status?.conditions?.find((c) => c.type === "PodScheduled" && c.status === "False");
  return {
    ...meta(pod),
    status: getPodStatus(pod),
    phase: pod.status?.phase ?? "Unknown",
    node: pod.spec?.nodeName ?? "",
    ip: pod.status?.podIP ?? "",
    createdAt: age(pod),
    restarts: containers.reduce((total, c) => total + c.restartCount, 0),
    ready: `${containers.filter((c) => c.ready).length}/${containers.length}`,
    containers,
    owner: getOwner(pod),
    claims: pod.spec?.volumes?.flatMap((v) => v.persistentVolumeClaim?.claimName ?? []),
    hostNetwork: pod.spec?.hostNetwork,
    message: pod.status?.message ?? unscheduled?.message,
  };
}

export function mapDeployment(deployment: k8s.V1Deployment): Deployment {
  const info = meta(deployment);
  const annotations = deployment.metadata?.annotations ?? {};
  // ArgoCD's tracking annotation is "<app>:<group>/<kind>:<namespace>/<name>".
  const argoApp =
    annotations["argocd.argoproj.io/tracking-id"]?.split(":")[0] ?? info.labels["argocd.argoproj.io/instance"];
  const fluxApp = info.labels["kustomize.toolkit.fluxcd.io/name"] ?? info.labels["helm.toolkit.fluxcd.io/name"];
  return {
    ...info,
    replicas: deployment.spec?.replicas ?? 0,
    readyReplicas: deployment.status?.readyReplicas ?? 0,
    availableReplicas: deployment.status?.availableReplicas ?? 0,
    unavailableReplicas: deployment.status?.unavailableReplicas ?? 0,
    age: age(deployment),
    images: images(deployment.spec?.template),
    strategy: deployment.spec?.strategy?.type,
    gitops: argoApp
      ? { manager: "argocd", applicationName: argoApp }
      : fluxApp
        ? { manager: "flux", applicationName: fluxApp }
        : undefined,
  };
}

export const mapStatefulSet = (set: k8s.V1StatefulSet): StatefulSet => ({
  ...meta(set),
  replicas: set.spec?.replicas ?? 0,
  readyReplicas: set.status?.readyReplicas ?? 0,
  currentReplicas: set.status?.currentReplicas ?? 0,
  age: age(set),
  images: images(set.spec?.template),
  serviceName: set.spec?.serviceName ?? "",
});

export const mapDaemonSet = (set: k8s.V1DaemonSet): DaemonSet => ({
  ...meta(set),
  desiredNumberScheduled: set.status?.desiredNumberScheduled ?? 0,
  currentNumberScheduled: set.status?.currentNumberScheduled ?? 0,
  numberReady: set.status?.numberReady ?? 0,
  numberAvailable: set.status?.numberAvailable ?? 0,
  age: age(set),
  images: images(set.spec?.template),
});

export function mapJob(job: k8s.V1Job): Job {
  const condition = (type: string) => job.status?.conditions?.some((c) => c.type === type && c.status === "True");
  const startTime = toIso(job.status?.startTime);
  const completionTime = toIso(job.status?.completionTime);
  return {
    ...meta(job),
    completions: job.spec?.completions ?? 1,
    succeeded: job.status?.succeeded ?? 0,
    failed: job.status?.failed ?? 0,
    active: job.status?.active ?? 0,
    startTime: startTime ?? age(job),
    completionTime,
    duration:
      startTime && completionTime ? formatDuration(Date.parse(completionTime) - Date.parse(startTime)) : undefined,
    status: condition("Complete") ? "Complete" : condition("Failed") ? "Failed" : "Running",
    images: images(job.spec?.template),
  };
}

export const mapCronJob = (cron: k8s.V1CronJob): CronJob => ({
  ...meta(cron),
  schedule: cron.spec?.schedule ?? "",
  suspend: cron.spec?.suspend ?? false,
  activeJobs: cron.status?.active?.length ?? 0,
  lastScheduleTime: toIso(cron.status?.lastScheduleTime),
  lastSuccessfulTime: toIso(cron.status?.lastSuccessfulTime),
  images: images(cron.spec?.jobTemplate?.spec?.template),
  age: age(cron),
});

export const mapService = (service: k8s.V1Service): Service => ({
  name: service.metadata?.name ?? "",
  namespace: service.metadata?.namespace ?? "",
  type: service.spec?.type ?? "ClusterIP",
  clusterIP: service.spec?.clusterIP ?? "None",
  externalIPs: [
    ...(service.status?.loadBalancer?.ingress?.flatMap((i) => i.ip ?? i.hostname ?? []) ?? []),
    ...(service.spec?.externalIPs ?? []),
  ],
  ports:
    service.spec?.ports
      ?.map((p) => `${p.port}${p.nodePort ? `:${p.nodePort}` : ""}/${p.protocol ?? "TCP"}`)
      .join(", ") ?? "",
  age: age(service),
  selector: service.spec?.selector,
});

export function mapIngress(ingress: k8s.V1Ingress): Ingress {
  const rules = ingress.spec?.rules ?? [];
  const backend = (path: string, service?: k8s.V1IngressServiceBackend) => ({
    path,
    backend: service?.name ?? "-",
    port: service?.port?.number ?? 0,
  });
  const paths = rules.flatMap((rule) => (rule.http?.paths ?? []).map((p) => backend(p.path ?? "/", p.backend.service)));
  const fallback = ingress.spec?.defaultBackend?.service;
  const address = ingress.status?.loadBalancer?.ingress?.[0];
  return {
    name: ingress.metadata?.name ?? "",
    namespace: ingress.metadata?.namespace ?? "",
    hosts: [...new Set(rules.map((rule) => rule.host ?? "*"))],
    paths: fallback ? [...paths, backend("*", fallback)] : paths,
    loadBalancerIP: address?.ip ?? address?.hostname,
    tls: (ingress.spec?.tls?.length ?? 0) > 0,
    age: age(ingress),
  };
}

export const mapConfigMap = (map: k8s.V1ConfigMap): ConfigMap => ({
  ...meta(map),
  data: {
    ...map.data,
    ...Object.fromEntries(Object.entries(map.binaryData ?? {}).map(([key]) => [key, "(binary data)"])),
  },
  age: age(map),
});

/** Secret values stay on the server: the list only carries the key names. */
export const mapSecret = (secret: k8s.V1Secret): Secret => ({
  ...meta(secret),
  type: secret.type ?? "Opaque",
  data: Object.fromEntries(Object.keys(secret.data ?? {}).map((key) => [key, ""])),
  age: age(secret),
});

export function mapNode(node: k8s.V1Node): Node {
  const conditions = node.status?.conditions ?? [];
  const isReady = conditions.some((c) => c.type === "Ready" && c.status === "True");
  const unschedulable = node.spec?.unschedulable === true;
  const labels = node.metadata?.labels ?? {};
  const roles = Object.keys(labels)
    .filter((label) => label.startsWith("node-role.kubernetes.io/"))
    .map((label) => label.slice("node-role.kubernetes.io/".length))
    .filter(Boolean);
  const capacity = node.status?.capacity ?? {};
  const address = (type: string) => node.status?.addresses?.find((a) => a.type === type)?.address ?? "";
  const gpuCount = Number.parseInt(capacity["nvidia.com/gpu"] ?? capacity["amd.com/gpu"] ?? "0", 10);
  const gpuMemoryMib = Number.parseInt(labels["nvidia.com/gpu.memory"] ?? "", 10);

  return {
    name: node.metadata?.name ?? "",
    status: !isReady ? "NotReady" : unschedulable ? "SchedulingDisabled" : "Ready",
    unschedulable,
    pressure: conditions.filter((c) => c.type !== "Ready" && c.status === "True").map((c) => c.type),
    roles: roles.length > 0 ? roles : ["worker"],
    version: node.status?.nodeInfo?.kubeletVersion ?? "",
    internalIP: address("InternalIP"),
    externalIP: address("ExternalIP"),
    osImage: node.status?.nodeInfo?.osImage ?? "",
    kernelVersion: node.status?.nodeInfo?.kernelVersion ?? "",
    containerRuntime: node.status?.nodeInfo?.containerRuntimeVersion ?? "",
    cpuCapacity: capacity.cpu ?? "0",
    memoryCapacity: capacity.memory ?? "0",
    podsCapacity: capacity.pods ?? "0",
    storageCapacity: capacity["ephemeral-storage"],
    allocatableCPU: node.status?.allocatable?.cpu ?? "0",
    allocatableMemory: node.status?.allocatable?.memory ?? "0",
    gpu:
      gpuCount > 0
        ? {
            count: gpuCount,
            model: labels["nvidia.com/gpu.product"] ?? (capacity["amd.com/gpu"] ? "AMD GPU" : "NVIDIA GPU"),
            memoryGb: Number.isNaN(gpuMemoryMib) ? undefined : Math.round(gpuMemoryMib / 1024),
          }
        : undefined,
  };
}

export function mapNamespace(namespace: k8s.V1Namespace, quotas: k8s.V1ResourceQuota[]): Namespace {
  const hard = Object.assign(
    {},
    ...quotas.filter((q) => q.metadata?.namespace === namespace.metadata?.name).map((q) => q.spec?.hard ?? {}),
  ) as Record<string, string | undefined>;
  return {
    name: namespace.metadata?.name ?? "",
    status: namespace.status?.phase ?? "Active",
    age: age(namespace),
    labels: namespace.metadata?.labels ?? {},
    annotations: namespace.metadata?.annotations ?? {},
    resourceQuotas: {
      pods: hard.pods ?? hard["count/pods"],
      services: hard.services,
      secrets: hard.secrets,
      configMaps: hard.configmaps,
    },
    limits: { cpu: hard["limits.cpu"], memory: hard["limits.memory"] },
  };
}

export function mapPersistentVolume(volume: k8s.V1PersistentVolume): PersistentVolume {
  const spec = volume.spec;
  const claim = spec?.claimRef;
  const type = spec?.csi
    ? spec.csi.driver
    : spec?.hostPath
      ? "HostPath"
      : spec?.nfs
        ? "NFS"
        : spec?.local
          ? "Local"
          : spec?.awsElasticBlockStore
            ? "AWS EBS"
            : spec?.gcePersistentDisk
              ? "GCE PD"
              : "-";
  return {
    name: volume.metadata?.name ?? "",
    capacity: spec?.capacity?.storage ?? "-",
    accessModes: spec?.accessModes ?? [],
    reclaimPolicy: spec?.persistentVolumeReclaimPolicy ?? "-",
    status: volume.status?.phase ?? "Unknown",
    claim: claim?.name ? `${claim.namespace}/${claim.name}` : "-",
    storageClass: spec?.storageClassName ?? "-",
    age: age(volume),
    volumeType: type,
  };
}

export const mapStorageClass = (storageClass: k8s.V1StorageClass): StorageClass => ({
  name: storageClass.metadata?.name ?? "",
  provisioner: storageClass.provisioner,
  reclaimPolicy: storageClass.reclaimPolicy ?? "Delete",
  volumeBindingMode: storageClass.volumeBindingMode ?? "Immediate",
  allowVolumeExpansion: storageClass.allowVolumeExpansion ?? false,
  isDefault: storageClass.metadata?.annotations?.["storageclass.kubernetes.io/is-default-class"] === "true",
  age: age(storageClass),
});

export function mapEvent(event: k8s.CoreV1Event): ResourceEvent {
  const object = event.involvedObject;
  return {
    id: event.metadata?.uid ?? `${event.metadata?.namespace}/${event.metadata?.name}`,
    type: event.type === "Warning" ? "Warning" : "Normal",
    reason: event.reason ?? "",
    message: event.message ?? "",
    involvedObject: { kind: object?.kind ?? "", name: object?.name ?? "", namespace: object?.namespace ?? "" },
    timestamp: toIso(event.lastTimestamp ?? event.series?.lastObservedTime ?? event.eventTime) ?? age(event),
  };
}

function mapHpaMetric(spec: k8s.V2MetricSpec, statuses: k8s.V2MetricStatus[]): HpaMetricTarget {
  const describe = (type: string, target?: k8s.V2MetricTarget, current?: k8s.V2MetricValueStatus): HpaMetricTarget => ({
    type,
    targetUtilization: target?.averageUtilization,
    targetValue: target?.averageValue ?? target?.value,
    currentUtilization: current?.averageUtilization,
    currentValue: current?.averageValue ?? current?.value,
  });
  switch (spec.type) {
    case "Resource": {
      const name = spec.resource?.name ?? "";
      const status = statuses.find((s) => s.resource?.name === name);
      const label = name === "cpu" ? "CPU" : name.charAt(0).toUpperCase() + name.slice(1);
      return describe(`Resource: ${label}`, spec.resource?.target, status?.resource?.current);
    }
    case "ContainerResource": {
      const source = spec.containerResource;
      const status = statuses.find(
        (s) => s.containerResource?.name === source?.name && s.containerResource?.container === source?.container,
      );
      return describe(`${source?.container}: ${source?.name}`, source?.target, status?.containerResource?.current);
    }
    case "Pods": {
      const status = statuses.find((s) => s.pods?.metric.name === spec.pods?.metric.name);
      return describe(`Pods: ${spec.pods?.metric.name}`, spec.pods?.target, status?.pods?.current);
    }
    case "Object": {
      const status = statuses.find((s) => s.object?.metric.name === spec.object?.metric.name);
      return describe(`Object: ${spec.object?.metric.name}`, spec.object?.target, status?.object?.current);
    }
    case "External": {
      const status = statuses.find((s) => s.external?.metric.name === spec.external?.metric.name);
      return describe(`External: ${spec.external?.metric.name}`, spec.external?.target, status?.external?.current);
    }
    default:
      return { type: spec.type };
  }
}

export function mapHpa(hpa: k8s.V2HorizontalPodAutoscaler): HorizontalPodAutoscalerItem {
  const minReplicas = hpa.spec?.minReplicas ?? 1;
  const maxReplicas = hpa.spec?.maxReplicas ?? 0;
  const currentReplicas = hpa.status?.currentReplicas ?? 0;
  const desiredReplicas = hpa.status?.desiredReplicas ?? currentReplicas;
  const conditions = hpa.status?.conditions ?? [];
  const isFailing = conditions.some((c) => c.type !== "ScalingLimited" && c.status === "False");

  let status: HorizontalPodAutoscalerItem["status"] = "Healthy";
  if (isFailing) status = "Warning";
  else if (desiredReplicas !== currentReplicas) status = "Scaling";
  else if (currentReplicas >= maxReplicas) status = "AtMax";
  else if (currentReplicas <= minReplicas) status = "AtMin";

  return {
    name: hpa.metadata?.name ?? "",
    namespace: hpa.metadata?.namespace ?? "",
    targetKind: hpa.spec?.scaleTargetRef.kind ?? "",
    targetName: hpa.spec?.scaleTargetRef.name ?? "",
    minReplicas,
    maxReplicas,
    currentReplicas,
    desiredReplicas,
    metrics: (hpa.spec?.metrics ?? []).map((m) => mapHpaMetric(m, hpa.status?.currentMetrics ?? [])),
    status,
    lastScaleTime: toIso(hpa.status?.lastScaleTime),
    creationTimestamp: age(hpa),
    conditions: conditions.map(({ type, status: state, reason, message }) => ({
      type,
      status: state,
      reason,
      message,
    })),
  };
}
