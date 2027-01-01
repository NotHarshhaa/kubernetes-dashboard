// Typed client for the dashboard's API routes, plus the response types they share with the server.

import type { AiSettings, DiagnosticRequest, DiagnosticResult } from "./ai-diagnostics";
import type {
  DeployImageRequest,
  DeployImageResponse,
  DockerAccount,
  DockerHubRepository,
  DockerImageTag,
} from "./docker-registry";
import type { FinOpsData } from "./finops";
import type { GitOpsData } from "./gitops";
import type {
  ClusterInfo,
  ConfigMap,
  CronJob,
  DaemonSet,
  Deployment,
  HelmChart,
  HelmRelease,
  Ingress,
  Job,
  Namespace,
  Node,
  PersistentVolume,
  PersistentVolumeClaim,
  Pod,
  ResourceEvent,
  Secret,
  SecurityReport,
  Service,
  StatefulSet,
  StorageClass,
} from "./k8s-store";

export type {
  ClusterInfo,
  ConfigMap,
  CronJob,
  DaemonSet,
  Deployment,
  HelmChart,
  HelmRelease,
  Ingress,
  Job,
  Namespace,
  Node,
  PersistentVolume,
  PersistentVolumeClaim,
  Pod,
  ResourceEvent,
  Secret,
  SecurityFinding,
  SecurityReport,
  Service,
  StatefulSet,
  StorageClass,
} from "./k8s-store";

export interface StorageData {
  persistentVolumes: PersistentVolume[];
  persistentVolumeClaims: PersistentVolumeClaim[];
  storageClasses: StorageClass[];
}

export interface WorkloadSummary {
  deployments: Deployment[];
  statefulSets: StatefulSet[];
  daemonSets: DaemonSet[];
  jobs: Job[];
  cronJobs: CronJob[];
  pods: Pod[];
  summary: {
    totalWorkloads: number;
    healthyWorkloads: number;
    warningWorkloads: number;
    totalPods: number;
    runningPods: number;
  };
}

/** CPU in cores, memory in bytes. */
export interface NodeUsage {
  current: number;
  requested: number;
  total: number;
  percentage: number;
}

export interface NodeResource {
  name: string;
  status: Node["status"];
  pressure: string[];
  cpu: NodeUsage;
  memory: NodeUsage;
  storageCapacity: number;
  pods: number;
  maxPods: number;
}

export interface NodeResources {
  /** "requests" means the cluster has no metrics-server, so usage shows what pods reserve. */
  source: "metrics-server" | "requests" | "demo";
  nodes: NodeResource[];
}

export interface ActionResponse {
  success: boolean;
  message: string;
}

export interface CustomResourceDefinitionItem {
  name: string;
  group: string;
  version: string;
  kind: string;
  singularName: string;
  scope: "Namespaced" | "Cluster";
  established: boolean;
  categories: string[];
  creationTimestamp: string;
  /** Absent when the instances could not be counted. */
  instanceCount?: number;
}

export interface GatewayItem {
  name: string;
  namespace: string;
  gatewayClassName: string;
  listeners: {
    name: string;
    port: number;
    protocol: string;
    routesCount?: number;
  }[];
  addresses: string[];
  status: "Programmed" | "Accepted" | "Pending" | "Error";
  creationTimestamp: string;
}

export interface HTTPRouteItem {
  name: string;
  namespace: string;
  hostnames: string[];
  parentGateways: string[];
  rules: {
    matches?: { path?: { type: string; value: string } }[];
    backendRefs: { name: string; port: number; weight?: number }[];
  }[];
  status: "Accepted" | "Pending" | "Degraded";
  creationTimestamp: string;
}

export interface ContextItem {
  name: string;
  cluster: string;
  user: string;
  namespace?: string;
  isCurrent: boolean;
}

export interface HpaMetricTarget {
  type: string;
  currentUtilization?: number;
  targetUtilization?: number;
  currentValue?: string;
  targetValue?: string;
}

export interface HorizontalPodAutoscalerItem {
  name: string;
  namespace: string;
  targetKind: string;
  targetName: string;
  minReplicas: number;
  maxReplicas: number;
  currentReplicas: number;
  desiredReplicas: number;
  metrics: HpaMetricTarget[];
  status: "Healthy" | "Scaling" | "AtMax" | "AtMin" | "Warning";
  lastScaleTime?: string;
  creationTimestamp: string;
  conditions: { type: string; status: string; reason?: string; message?: string }[];
}

export interface GpuCardInfo {
  model: string;
  count: number;
  /** Absent when the node is not labelled by GPU feature discovery. */
  vramPerCardGb?: number;
  nodeName: string;
  allocatedGpus: number;
}

export interface AiWorkloadItem {
  id: string;
  name: string;
  kind: string;
  namespace: string;
  framework: string;
  modelName?: string;
  taskType: string;
  replicas: number;
  readyReplicas: number;
  gpusAllocated: number;
  status: "Serving" | "Training" | "Pending" | "Failed";
  nodeNames: string[];
  creationTimestamp: string;
}

export interface AiClusterData {
  inventory: {
    totalGpus: number;
    allocatedGpus: number;
    freeGpus: number;
    /** Absent when the memory of any GPU is unknown. */
    totalVramGb?: number;
    allocationPct: number;
  };
  cards: GpuCardInfo[];
  workloads: AiWorkloadItem[];
}

export interface RegistrySearchResponse {
  results: DockerHubRepository[];
  total: number;
  source: "user-repositories" | "docker-hub" | "curated";
  matchedNamespace?: string;
  /** Set when Docker Hub could not be reached and the curated list is shown instead. */
  warning?: string;
}

export const CONTEXT_STORAGE_KEY = "k8s-context";

function contextHeader(): Record<string, string> {
  const active = typeof window === "undefined" ? null : window.localStorage.getItem(CONTEXT_STORAGE_KEY);
  return active ? { "x-k8s-context": active } : {};
}

function dockerHeaders(account?: DockerAccount | null): Record<string, string> {
  return {
    ...(account?.token ? { "x-docker-token": account.token } : {}),
    ...(account?.username ? { "x-docker-username": account.username } : {}),
  };
}

type QueryParams = Record<string, string | number | boolean | undefined | null>;

function withQuery(path: string, params: QueryParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

const scope = (namespace?: string) => (namespace === "all" ? undefined : namespace);

class ApiClient {
  private async request(endpoint: string, options?: RequestInit): Promise<Response> {
    const response = await fetch(endpoint, {
      cache: "no-store",
      ...options,
      headers: { "Content-Type": "application/json", ...contextHeader(), ...options?.headers },
    });
    if (!response.ok) {
      let message = `HTTP ${response.status}: ${response.statusText}`;
      try {
        const body = (await response.json()) as { message?: string; error?: string };
        message = body.message || body.error || message;
      } catch {
        // Not JSON: keep the generic HTTP error message.
      }
      throw new Error(message);
    }
    return response;
  }

  private async get<T>(path: string, params: QueryParams = {}, headers?: Record<string, string>): Promise<T> {
    return (await this.request(withQuery(path, params), { headers })).json();
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    return (await this.request(path, { method: "POST", body: JSON.stringify(body) })).json();
  }

  private action(action: string, resourceKind: string, resourceName: string, namespace = "", replicas?: number) {
    return this.post<ActionResponse>("/api/actions", { action, resourceKind, resourceName, namespace, replicas });
  }

  // --- Cluster ---
  getClusterInfo = () => this.get<ClusterInfo>("/api/cluster");
  getNodes = () => this.get<Node[]>("/api/nodes");
  getNodeResources = () => this.get<NodeResources>("/api/resources");
  getNamespaces = () => this.get<Namespace[]>("/api/namespaces");
  getEvents = (namespace?: string) => this.get<ResourceEvent[]>("/api/activities", { namespace: scope(namespace) });
  getContexts = () => this.get<{ currentContext: string; demo: boolean; contexts: ContextItem[] }>("/api/contexts");

  async switchContext(context: string): Promise<ActionResponse & { currentContext: string }> {
    const result = await this.post<ActionResponse & { currentContext: string }>("/api/contexts", { context });
    window.localStorage.setItem(CONTEXT_STORAGE_KEY, context);
    return result;
  }

  // --- Workloads ---
  getPods = (namespace?: string) => this.get<Pod[]>("/api/pods", { namespace: scope(namespace) });
  getDeployments = (namespace?: string) => this.get<Deployment[]>("/api/deployments", { namespace: scope(namespace) });
  getStatefulSets = (namespace?: string) =>
    this.get<StatefulSet[]>("/api/statefulsets", { namespace: scope(namespace) });
  getDaemonSets = (namespace?: string) => this.get<DaemonSet[]>("/api/daemonsets", { namespace: scope(namespace) });
  getJobs = (namespace?: string) => this.get<Job[]>("/api/jobs", { namespace: scope(namespace) });
  getCronJobs = (namespace?: string) => this.get<CronJob[]>("/api/cronjobs", { namespace: scope(namespace) });
  getWorkloads = (namespace?: string) => this.get<WorkloadSummary>("/api/workloads", { namespace: scope(namespace) });
  getHPAs = (namespace?: string) =>
    this.get<HorizontalPodAutoscalerItem[]>("/api/autoscaling", { namespace: scope(namespace) });
  getAIWorkloads = () => this.get<AiClusterData>("/api/ai-workloads");

  // --- Network and configuration ---
  getServices = (namespace?: string) => this.get<Service[]>("/api/services", { namespace: scope(namespace) });
  getIngresses = (namespace?: string) => this.get<Ingress[]>("/api/ingresses", { namespace: scope(namespace) });
  getGateways = (namespace?: string) => this.get<GatewayItem[]>("/api/gateways", { namespace: scope(namespace) });
  getHTTPRoutes = (namespace?: string) =>
    this.get<HTTPRouteItem[]>("/api/gateways", { type: "routes", namespace: scope(namespace) });
  getConfigMaps = (namespace?: string) =>
    this.get<ConfigMap[]>("/api/config", { kind: "configmaps", namespace: scope(namespace) });
  /** Lists secrets with their key names only. Use getSecretData to read the values of one secret. */
  getSecrets = (namespace?: string) =>
    this.get<Secret[]>("/api/config", { kind: "secrets", namespace: scope(namespace) });
  /** Base64-encoded values, as Kubernetes stores them. */
  getSecretData = (name: string, namespace: string) =>
    this.get<Record<string, string>>("/api/config", { kind: "secrets", namespace, name });
  getStorageData = (namespace?: string) => this.get<StorageData>("/api/storage", { namespace: scope(namespace) });
  getCRDs = () => this.get<CustomResourceDefinitionItem[]>("/api/crds");
  getSecurityReport = () => this.get<SecurityReport>("/api/security");

  // --- Helm ---
  getHelmReleases = (namespace?: string) =>
    this.get<HelmRelease[]>("/api/helm", { action: "releases", namespace: scope(namespace) });
  getHelmCharts = () => this.get<HelmChart[]>("/api/helm", { action: "charts" });
  installHelmChart = (chartName: string, releaseName: string, namespace: string) =>
    this.post<ActionResponse>("/api/helm", { action: "install", chartName, releaseName, namespace });
  rollbackHelmRelease = (releaseName: string, namespace: string, revision: number) =>
    this.post<ActionResponse>("/api/helm", { action: "rollback", releaseName, namespace, revision });
  uninstallHelmRelease = (releaseName: string, namespace: string) =>
    this.post<ActionResponse>("/api/helm", { action: "uninstall", releaseName, namespace });

  // --- Mutations ---
  scaleDeployment = (name: string, namespace: string, replicas: number) =>
    this.action("scale", "Deployment", name, namespace, replicas);
  scaleStatefulSet = (name: string, namespace: string, replicas: number) =>
    this.action("scale", "StatefulSet", name, namespace, replicas);
  restartDeployment = (name: string, namespace: string) => this.action("restart", "Deployment", name, namespace);
  restartStatefulSet = (name: string, namespace: string) => this.action("restart", "StatefulSet", name, namespace);
  restartDaemonSet = (name: string, namespace: string) => this.action("restart", "DaemonSet", name, namespace);
  restartPod = (name: string, namespace: string) => this.action("restart", "Pod", name, namespace);
  triggerCronJob = (name: string, namespace: string) => this.action("trigger", "CronJob", name, namespace);
  toggleCronJobSuspend = (name: string, namespace: string) => this.action("toggle-suspend", "CronJob", name, namespace);
  cordonNode = (name: string, cordon: boolean) => this.action(cordon ? "cordon" : "uncordon", "Node", name);
  drainNode = (name: string) => this.action("drain", "Node", name);
  cleanupPods = () => this.action("cleanup-pods", "Pod", "");

  async deleteResource(kind: string, name: string, namespace: string): Promise<ActionResponse> {
    const response = await this.request("/api/resources", {
      method: "DELETE",
      body: JSON.stringify({ kind, name, namespace }),
    });
    return response.json();
  }

  // --- Logs, terminal and manifests ---
  async getPodLogs(
    namespace: string,
    podName: string,
    container?: string,
    options: { previous?: boolean; tailLines?: number } = {},
  ): Promise<string> {
    const path = `/api/pods/${encodeURIComponent(namespace)}/${encodeURIComponent(podName)}/logs`;
    const { logs } = await this.get<{ logs: string }>(path, {
      container,
      previous: options.previous || undefined,
      tailLines: options.tailLines,
    });
    return logs;
  }

  execCommand = (podName: string, namespace: string, container: string | undefined, command: string) =>
    this.post<{ output: string; exitCode: number }>("/api/exec", { podName, namespace, container, command });

  async getResourceYaml(kind: string, name: string, namespace: string): Promise<string> {
    return (await this.request(withQuery("/api/resources", { kind, name, namespace }))).text();
  }

  async exportManifests(): Promise<string> {
    return (await this.request("/api/resources?export=true")).text();
  }

  // --- AI diagnostics ---
  diagnoseWithAi = (request: DiagnosticRequest, settings?: Partial<AiSettings>) =>
    this.post<DiagnosticResult>("/api/ai/diagnose", { request, settings });

  // --- FinOps ---
  getFinOpsData = (provider?: string) => this.get<FinOpsData>("/api/finops", { provider });
  applyFinOpsRecommendation = (recommendationId: string) =>
    this.post<ActionResponse>("/api/finops", { action: "apply-recommendation", recommendationId });

  // --- GitOps ---
  getGitOpsData = (engine?: string) => this.get<GitOpsData>("/api/gitops", { engine: scope(engine) });
  syncGitOpsApp = (appId: string) => this.post<ActionResponse>("/api/gitops", { action: "sync", appId });
  toggleSuspendGitOpsApp = (appId: string) =>
    this.post<ActionResponse>("/api/gitops", { action: "toggle-suspend", appId });

  // --- Container registry ---
  searchRegistry = (query?: string, filter?: string, category?: string, account?: DockerAccount | null) =>
    this.get<RegistrySearchResponse>("/api/registry/search", { q: query, filter, category }, dockerHeaders(account));
  getRegistryTags = (image: string, account?: DockerAccount | null) =>
    this.get<{ image: string; tags: DockerImageTag[]; total: number }>(
      "/api/registry/tags",
      { image },
      dockerHeaders(account),
    );
  deployRegistryImage = (request: DeployImageRequest) =>
    this.post<DeployImageResponse>("/api/registry/deploy", request);
  authenticateDockerRegistry = (username: string, tokenOrPassword: string, registryUrl?: string) =>
    this.post<{
      success: boolean;
      message: string;
      token?: string;
      username: string;
      registryUrl: string;
      connectedAt: string;
    }>("/api/registry/auth", { username, tokenOrPassword, registryUrl });
}

export const apiClient = new ApiClient();
