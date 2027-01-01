// In-memory cluster that powers demo mode. Also home of the resource types the API returns.

import { dumpYaml, type KubernetesObject, loadYaml } from "@kubernetes/client-node";

import type { GatewayItem, HorizontalPodAutoscalerItem, HTTPRouteItem } from "./api-client";
import { DEMO_GATEWAYS, DEMO_HPAS, DEMO_ROUTES } from "./demo-network";
import type { GitOpsApp, GitOpsResourceDrift, GitOpsSyncHistoryItem } from "./gitops";
import { formatDuration, parseBytes, parseCpu } from "./k8s-format";

export interface ClusterInfo {
  name: string;
  version: string;
  nodes: number;
  pods: number;
  services: number;
  namespaces: number;
  /** Percent of cluster capacity; absent when the cluster has no metrics-server. */
  cpuUsage?: number;
  memoryUsage?: number;
  mode?: "demo" | "live";
}

export interface ContainerResources {
  cpuRequest?: string;
  memoryRequest?: string;
  cpuLimit?: string;
  memoryLimit?: string;
  gpus?: number;
}

export interface ContainerSecurity {
  privileged?: boolean;
  runAsNonRoot?: boolean;
  allowPrivilegeEscalation?: boolean;
}

export interface PodContainer {
  name: string;
  image: string;
  ready: boolean;
  restartCount: number;
  ports?: number[];
  state?: string;
  /** Why the container is not running, or why its previous run ended. */
  reason?: string;
  exitCode?: number;
  message?: string;
  resources?: ContainerResources;
  security?: ContainerSecurity;
  /** Model named in the container's arguments or environment, for AI workloads. */
  model?: string;
}

export interface Pod {
  name: string;
  namespace: string;
  status: string;
  phase: string;
  node: string;
  ip: string;
  createdAt: string;
  restarts: number;
  ready: string;
  containers?: PodContainer[];
  labels?: Record<string, string>;
  /** Controller that owns the pod. ReplicaSets are resolved to their Deployment. */
  owner?: { kind: string; name: string };
  /** PersistentVolumeClaims mounted by the pod. */
  claims?: string[];
  hostNetwork?: boolean;
  message?: string;
}

export interface Deployment {
  name: string;
  namespace: string;
  replicas: number;
  readyReplicas: number;
  availableReplicas: number;
  unavailableReplicas: number;
  age: string;
  images: string[];
  labels?: Record<string, string>;
  strategy?: string;
  gitops?: {
    manager: "argocd" | "flux";
    applicationName: string;
    /** Absent when the controller's own status could not be read. */
    syncStatus?: "Synced" | "OutOfSync" | "Unknown";
  };
}

export interface StatefulSet {
  name: string;
  namespace: string;
  replicas: number;
  readyReplicas: number;
  currentReplicas: number;
  age: string;
  images: string[];
  serviceName: string;
  labels?: Record<string, string>;
}

export interface DaemonSet {
  name: string;
  namespace: string;
  desiredNumberScheduled: number;
  currentNumberScheduled: number;
  numberReady: number;
  numberAvailable: number;
  age: string;
  images: string[];
  labels?: Record<string, string>;
}

export interface Job {
  name: string;
  namespace: string;
  completions: number;
  succeeded: number;
  failed: number;
  active: number;
  startTime: string;
  completionTime?: string;
  duration?: string;
  status: "Complete" | "Running" | "Failed";
  images: string[];
  labels?: Record<string, string>;
}

export interface CronJob {
  name: string;
  namespace: string;
  schedule: string;
  suspend: boolean;
  activeJobs: number;
  lastScheduleTime?: string;
  lastSuccessfulTime?: string;
  images: string[];
  age: string;
  labels?: Record<string, string>;
}

export interface Service {
  name: string;
  namespace: string;
  type: string;
  clusterIP: string;
  externalIPs: string[];
  ports: string;
  age: string;
  selector?: Record<string, string>;
}

export interface Ingress {
  name: string;
  namespace: string;
  hosts: string[];
  paths: { path: string; backend: string; port: number }[];
  loadBalancerIP?: string;
  tls: boolean;
  age: string;
}

export interface ConfigMap {
  name: string;
  namespace: string;
  data: Record<string, string>;
  age: string;
  labels?: Record<string, string>;
}

export interface Secret {
  name: string;
  namespace: string;
  type: string;
  data: Record<string, string>;
  age: string;
  labels?: Record<string, string>;
}

export interface Node {
  name: string;
  status: "Ready" | "NotReady" | "SchedulingDisabled";
  roles: string[];
  version: string;
  internalIP: string;
  externalIP: string;
  osImage: string;
  kernelVersion: string;
  containerRuntime: string;
  cpuCapacity: string;
  memoryCapacity: string;
  podsCapacity: string;
  allocatableCPU: string;
  allocatableMemory: string;
  storageCapacity?: string;
  unschedulable?: boolean;
  /** Active pressure conditions, e.g. MemoryPressure. */
  pressure?: string[];
  gpu?: { count: number; model: string; memoryGb?: number };
}

export interface Namespace {
  name: string;
  status: string;
  age: string;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  resourceQuotas: {
    pods?: string;
    services?: string;
    secrets?: string;
    configMaps?: string;
  };
  limits: {
    cpu?: string;
    memory?: string;
  };
}

export interface PersistentVolume {
  name: string;
  capacity: string;
  accessModes: string[];
  reclaimPolicy: string;
  status: string;
  claim: string;
  storageClass: string;
  age: string;
  volumeType: string;
}

export interface PersistentVolumeClaim {
  name: string;
  namespace: string;
  status: string;
  volume: string;
  capacity: string;
  accessModes: string[];
  storageClass: string;
  age: string;
  /** Pods currently mounting the claim. */
  usedBy: string[];
}

export interface StorageClass {
  name: string;
  provisioner: string;
  reclaimPolicy: string;
  volumeBindingMode: string;
  allowVolumeExpansion: boolean;
  isDefault: boolean;
  age: string;
}

export interface HelmRelease {
  name: string;
  namespace: string;
  revision: number;
  updated: string;
  status: string;
  chart: string;
  appVersion: string;
  description: string;
}

export interface HelmChart {
  name: string;
  version: string;
  appVersion: string;
  description: string;
  icon?: string;
  repository: string;
  installed?: boolean;
}

export interface SecurityFinding {
  id: string;
  category: "Workload" | "Network" | "RBAC" | "Configuration";
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  title: string;
  resourceKind: string;
  resourceName: string;
  namespace: string;
  remediation: string;
  impact: string;
}

export interface SecurityReport {
  overallScore: number;
  grade: "A+" | "A" | "B" | "C" | "D" | "F";
  scannedResources: number;
  passedChecks: number;
  failedChecks: number;
  findings: SecurityFinding[];
  categoryScores: {
    workload: number;
    network: number;
    rbac: number;
    config: number;
  };
}

export interface ResourceEvent {
  id: string;
  type: "Normal" | "Warning";
  reason: string;
  message: string;
  involvedObject: {
    kind: string;
    name: string;
    namespace: string;
  };
  timestamp: string;
}

const daysAgo = (days: number): string => new Date(Date.now() - days * 86400000).toISOString();

const randomSuffix = (): string => Math.random().toString(36).slice(2, 7).padEnd(5, "0");

/** Stable stand-in for a ReplicaSet's pod-template hash. */
function hashOf(text: string): string {
  let hash = 5381;
  for (const char of text) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return hash.toString(16).padStart(8, "0").slice(0, 9);
}

const isPodReady = (pod: Pod): boolean => (pod.containers ?? []).every((c) => c.ready);

const inNamespace = <T extends { namespace: string }>(items: T[], namespace?: string): T[] =>
  namespace && namespace !== "all" ? items.filter((item) => item.namespace === namespace) : items;

const compact = <T extends Record<string, unknown>>(value: T): Partial<T> =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;

interface WorkloadTemplate {
  cpu: string;
  memory: string;
  cpuLimit?: string;
  memoryLimit?: string;
  gpus?: number;
  container?: string;
  claims?: string[];
  hostNetwork?: boolean;
  security?: ContainerSecurity;
  /** Simulated consumption as a share of the request. */
  cpuUse: number;
  memoryUse: number;
}

interface DemoGitOpsApp extends Omit<GitOpsApp, "drifts"> {
  /** What Git declares for the workload the app manages; drift is computed against the live store. */
  declared?: { name: string; namespace: string; replicas: number; memoryLimit?: string };
  resumePolicy?: GitOpsApp["syncPolicy"];
}

class K8sStore {
  private pods: Pod[] = [];
  private deployments: Deployment[] = [];
  private statefulSets: StatefulSet[] = [];
  private daemonSets: DaemonSet[] = [];
  private jobs: Job[] = [];
  private cronJobs: CronJob[] = [];
  private services: Service[] = [];
  private ingresses: Ingress[] = [];
  private configMaps: ConfigMap[] = [];
  private secrets: Secret[] = [];
  private nodes: Node[] = [];
  private namespaces: Namespace[] = [];
  private persistentVolumes: PersistentVolume[] = [];
  private persistentVolumeClaims: PersistentVolumeClaim[] = [];
  private storageClasses: StorageClass[] = [];
  private helmReleases: HelmRelease[] = [];
  private helmCharts: HelmChart[] = [];
  private events: ResourceEvent[] = [];
  private gateways: GatewayItem[] = [];
  private httpRoutes: HTTPRouteItem[] = [];
  private hpas: ReturnType<typeof DEMO_HPAS> = [];
  private gitOpsApps: DemoGitOpsApp[] = [];
  private gitOpsHistory: GitOpsSyncHistoryItem[] = [];
  private templates: Record<string, WorkloadTemplate> = {};
  /** Finish time of jobs that are still running, by namespace/name. */
  private runningJobs = new Map<string, number>();
  private podSequence = 0;
  private eventSequence = 1;

  constructor() {
    this.initDefaultData();
  }

  private initDefaultData() {
    // Nodes
    this.nodes = [
      {
        name: "k8s-control-plane-01",
        status: "Ready",
        roles: ["control-plane", "master"],
        version: "v1.28.2",
        internalIP: "192.168.1.10",
        externalIP: "203.0.113.10",
        osImage: "Ubuntu 22.04.3 LTS",
        kernelVersion: "5.15.0-91-generic",
        containerRuntime: "containerd://1.6.20",
        cpuCapacity: "8",
        memoryCapacity: "16Gi",
        podsCapacity: "110",
        storageCapacity: "500Gi",
        allocatableCPU: "7.8",
        allocatableMemory: "15.2Gi",
      },
      {
        name: "k8s-worker-node-01",
        status: "Ready",
        roles: ["worker"],
        version: "v1.28.2",
        internalIP: "192.168.1.11",
        externalIP: "203.0.113.11",
        osImage: "Ubuntu 22.04.3 LTS",
        kernelVersion: "5.15.0-91-generic",
        containerRuntime: "containerd://1.6.20",
        cpuCapacity: "16",
        memoryCapacity: "32Gi",
        podsCapacity: "110",
        storageCapacity: "500Gi",
        allocatableCPU: "15.5",
        allocatableMemory: "30.8Gi",
      },
      {
        name: "k8s-worker-node-02",
        status: "Ready",
        roles: ["worker"],
        version: "v1.28.2",
        internalIP: "192.168.1.12",
        externalIP: "203.0.113.12",
        osImage: "Ubuntu 22.04.3 LTS",
        kernelVersion: "5.15.0-91-generic",
        containerRuntime: "containerd://1.6.20",
        cpuCapacity: "16",
        memoryCapacity: "32Gi",
        podsCapacity: "110",
        storageCapacity: "500Gi",
        allocatableCPU: "15.5",
        allocatableMemory: "30.8Gi",
      },
      {
        name: "k8s-worker-node-03",
        status: "Ready",
        roles: ["worker", "gpu"],
        gpu: { count: 4, model: "NVIDIA-A100-SXM4-40GB", memoryGb: 40 },
        version: "v1.28.2",
        internalIP: "192.168.1.13",
        externalIP: "203.0.113.13",
        osImage: "Ubuntu 22.04.3 LTS",
        kernelVersion: "5.15.0-91-generic",
        containerRuntime: "containerd://1.6.20",
        cpuCapacity: "32",
        memoryCapacity: "64Gi",
        podsCapacity: "110",
        storageCapacity: "500Gi",
        allocatableCPU: "31.2",
        allocatableMemory: "62.0Gi",
      },
    ];

    // Namespaces
    this.namespaces = [
      {
        name: "default",
        status: "Active",
        age: daysAgo(45),
        labels: { "kubernetes.io/metadata.name": "default" },
        annotations: {},
        resourceQuotas: { pods: "30", services: "15", secrets: "25", configMaps: "25" },
        limits: { cpu: "8", memory: "16Gi" },
      },
      {
        name: "production",
        status: "Active",
        age: daysAgo(30),
        labels: { environment: "production", tier: "backend" },
        annotations: {},
        resourceQuotas: { pods: "100", services: "50", secrets: "50", configMaps: "50" },
        limits: { cpu: "32", memory: "64Gi" },
      },
      {
        name: "staging",
        status: "Active",
        age: daysAgo(20),
        labels: { environment: "staging" },
        annotations: {},
        resourceQuotas: { pods: "50", services: "25", secrets: "30", configMaps: "30" },
        limits: { cpu: "16", memory: "32Gi" },
      },
      {
        name: "monitoring",
        status: "Active",
        age: daysAgo(45),
        labels: { role: "observability" },
        annotations: {},
        resourceQuotas: { pods: "40", services: "20", secrets: "20", configMaps: "20" },
        limits: { cpu: "16", memory: "32Gi" },
      },
      {
        name: "ai-serving",
        status: "Active",
        age: daysAgo(12),
        labels: { team: "ml-platform" },
        annotations: {},
        resourceQuotas: {},
        limits: {},
      },
      {
        name: "kube-system",
        status: "Active",
        age: daysAgo(45),
        labels: { "kubernetes.io/metadata.name": "kube-system" },
        annotations: {},
        resourceQuotas: { pods: "50", services: "20", secrets: "50", configMaps: "50" },
        limits: { cpu: "16", memory: "32Gi" },
      },
    ];

    // Deployments
    this.deployments = [
      {
        name: "api-gateway",
        namespace: "production",
        replicas: 4,
        readyReplicas: 4,
        availableReplicas: 4,
        unavailableReplicas: 0,
        age: daysAgo(18),
        images: ["envoyproxy/envoy:v1.28.0"],
        labels: { app: "api-gateway", tier: "ingress" },
        strategy: "RollingUpdate",
      },
      {
        name: "user-service",
        namespace: "production",
        replicas: 3,
        readyReplicas: 3,
        availableReplicas: 3,
        unavailableReplicas: 0,
        age: daysAgo(14),
        images: ["node:20-alpine", "redis:7-alpine"],
        labels: { app: "user-service", tier: "backend", "app.kubernetes.io/instance": "user-service-prod" },
        strategy: "RollingUpdate",
      },
      {
        name: "payment-processor",
        namespace: "production",
        replicas: 3,
        readyReplicas: 3,
        availableReplicas: 3,
        unavailableReplicas: 0,
        age: daysAgo(12),
        images: ["golang:1.21-alpine"],
        labels: {
          app: "payment-processor",
          tier: "backend",
          "kustomize.toolkit.fluxcd.io/name": "payment-kustomization",
        },
        strategy: "RollingUpdate",
      },
      {
        name: "frontend-web",
        namespace: "production",
        replicas: 4,
        readyReplicas: 4,
        availableReplicas: 4,
        unavailableReplicas: 0,
        age: daysAgo(20),
        images: ["nginx:1.25-alpine"],
        labels: { app: "frontend-web", tier: "frontend" },
        strategy: "RollingUpdate",
      },
      {
        name: "staging-backend",
        namespace: "staging",
        replicas: 2,
        readyReplicas: 2,
        availableReplicas: 2,
        unavailableReplicas: 0,
        age: daysAgo(5),
        images: ["node:20-alpine"],
        labels: { app: "staging-backend" },
        strategy: "RollingUpdate",
      },
      {
        name: "prometheus-server",
        namespace: "monitoring",
        replicas: 1,
        readyReplicas: 1,
        availableReplicas: 1,
        unavailableReplicas: 0,
        age: daysAgo(30),
        images: ["prom/prometheus:v2.48.0"],
        labels: { app: "prometheus" },
        strategy: "Recreate",
      },
      {
        name: "payment-service",
        namespace: "production",
        replicas: 2,
        readyReplicas: 0,
        availableReplicas: 0,
        unavailableReplicas: 0,
        age: daysAgo(9),
        images: ["ghcr.io/example/payment-gateway:2.4.1"],
        labels: { app: "payment-service", tier: "backend" },
        strategy: "RollingUpdate",
      },
      {
        name: "staging-worker",
        namespace: "staging",
        replicas: 1,
        readyReplicas: 0,
        availableReplicas: 0,
        unavailableReplicas: 0,
        age: daysAgo(2),
        images: ["ghcr.io/example/staging-worker:2.5.0-rc1"],
        labels: { app: "staging-worker" },
        strategy: "RollingUpdate",
      },
      {
        name: "vllm-llama3-8b",
        namespace: "ai-serving",
        replicas: 1,
        readyReplicas: 0,
        availableReplicas: 0,
        unavailableReplicas: 0,
        age: daysAgo(5),
        images: ["vllm/vllm-openai:v0.6.3"],
        labels: { app: "vllm-llama3-8b", "ai.model": "Meta-Llama-3.1-8B-Instruct" },
        strategy: "RollingUpdate",
      },
      {
        name: "ollama-deepseek-r1",
        namespace: "ai-serving",
        replicas: 1,
        readyReplicas: 0,
        availableReplicas: 0,
        unavailableReplicas: 0,
        age: daysAgo(2),
        images: ["ollama/ollama:0.5.7"],
        labels: { app: "ollama-deepseek-r1", "ai.model": "deepseek-r1-14b" },
        strategy: "RollingUpdate",
      },
    ];

    // StatefulSets
    this.statefulSets = [
      {
        name: "postgres-cluster",
        namespace: "production",
        replicas: 3,
        readyReplicas: 3,
        currentReplicas: 3,
        age: daysAgo(25),
        images: ["postgres:16-alpine"],
        serviceName: "postgres-headless",
        labels: { app: "postgres", role: "database" },
      },
      {
        name: "redis-ha",
        namespace: "production",
        replicas: 3,
        readyReplicas: 3,
        currentReplicas: 3,
        age: daysAgo(20),
        images: ["redis:7.2-alpine"],
        serviceName: "redis-ha-service",
        labels: { app: "redis-ha", role: "cache" },
      },
      {
        name: "elasticsearch-data",
        namespace: "monitoring",
        replicas: 2,
        readyReplicas: 2,
        currentReplicas: 2,
        age: daysAgo(30),
        images: ["docker.elastic.co/elasticsearch/elasticsearch:8.11.0"],
        serviceName: "elasticsearch-headless",
        labels: { app: "elasticsearch", role: "logging" },
      },
    ];

    // DaemonSets
    this.daemonSets = [
      {
        name: "node-exporter",
        namespace: "monitoring",
        desiredNumberScheduled: 4,
        currentNumberScheduled: 4,
        numberReady: 4,
        numberAvailable: 4,
        age: daysAgo(40),
        images: ["prom/node-exporter:v1.7.0"],
        labels: { app: "node-exporter" },
      },
      {
        name: "fluentbit-collector",
        namespace: "monitoring",
        desiredNumberScheduled: 4,
        currentNumberScheduled: 4,
        numberReady: 4,
        numberAvailable: 4,
        age: daysAgo(35),
        images: ["fluent/fluent-bit:2.2.0"],
        labels: { app: "fluentbit" },
      },
      {
        name: "cilium-cni",
        namespace: "kube-system",
        desiredNumberScheduled: 4,
        currentNumberScheduled: 4,
        numberReady: 4,
        numberAvailable: 4,
        age: daysAgo(45),
        images: ["quay.io/cilium/cilium:v1.14.4"],
        labels: { "k8s-app": "cilium" },
      },
    ];

    // Jobs
    this.jobs = [
      {
        name: "database-migration-v2-4",
        namespace: "production",
        completions: 1,
        succeeded: 1,
        failed: 0,
        active: 0,
        startTime: new Date(Date.now() - 4 * 3600000).toISOString(),
        completionTime: new Date(Date.now() - 4 * 3600000 + 45000).toISOString(),
        duration: "45s",
        status: "Complete",
        images: ["migrate/migrate:v4.16.2"],
        labels: { job: "db-migration" },
      },
      {
        name: "nightly-analytics-aggregation",
        namespace: "production",
        completions: 1,
        succeeded: 1,
        failed: 0,
        active: 0,
        startTime: new Date(Date.now() - 14 * 3600000).toISOString(),
        completionTime: new Date(Date.now() - 14 * 3600000 + 320000).toISOString(),
        duration: "5m 20s",
        status: "Complete",
        images: ["python:3.11-slim"],
        labels: { job: "analytics" },
      },
    ];

    // CronJobs
    this.cronJobs = [
      {
        name: "nightly-database-backup",
        namespace: "production",
        schedule: "0 2 * * *",
        suspend: false,
        activeJobs: 0,
        lastScheduleTime: new Date(Date.now() - 14 * 3600000).toISOString(),
        lastSuccessfulTime: new Date(Date.now() - 14 * 3600000 + 120000).toISOString(),
        images: ["postgres:16-alpine"],
        age: daysAgo(28),
        labels: { cron: "backup" },
      },
      {
        name: "ssl-certificate-renewer",
        namespace: "kube-system",
        schedule: "0 0 1 * *",
        suspend: false,
        activeJobs: 0,
        lastScheduleTime: daysAgo(15),
        lastSuccessfulTime: daysAgo(15),
        images: ["cert-manager/cert-manager:v1.13.0"],
        age: daysAgo(40),
        labels: { cron: "cert-renewal" },
      },
      {
        name: "log-retention-cleanup",
        namespace: "monitoring",
        schedule: "0 */6 * * *",
        suspend: false,
        activeJobs: 0,
        lastScheduleTime: new Date(Date.now() - 2 * 3600000).toISOString(),
        lastSuccessfulTime: new Date(Date.now() - 2 * 3600000 + 15000).toISOString(),
        images: ["curator:8.0.0"],
        age: daysAgo(30),
        labels: { cron: "cleanup" },
      },
    ];

    // Services
    this.services = [
      {
        name: "api-gateway-service",
        namespace: "production",
        type: "LoadBalancer",
        clusterIP: "10.96.10.1",
        externalIPs: ["203.0.113.100"],
        ports: "80:30080/TCP, 443:30443/TCP",
        age: daysAgo(18),
        selector: { app: "api-gateway" },
      },
      {
        name: "user-service",
        namespace: "production",
        type: "ClusterIP",
        clusterIP: "10.96.10.2",
        externalIPs: [],
        ports: "8080/TCP, 9090/TCP",
        age: daysAgo(14),
        selector: { app: "user-service" },
      },
      {
        name: "payment-processor",
        namespace: "production",
        type: "ClusterIP",
        clusterIP: "10.96.10.3",
        externalIPs: [],
        ports: "8000/TCP",
        age: daysAgo(12),
        selector: { app: "payment-processor" },
      },
      {
        name: "frontend-web-service",
        namespace: "production",
        type: "ClusterIP",
        clusterIP: "10.96.10.4",
        externalIPs: [],
        ports: "80/TCP",
        age: daysAgo(20),
        selector: { app: "frontend-web" },
      },
      {
        name: "postgres-headless",
        namespace: "production",
        type: "ClusterIP",
        clusterIP: "None",
        externalIPs: [],
        ports: "5432/TCP",
        age: daysAgo(25),
        selector: { app: "postgres" },
      },
      {
        name: "prometheus-k8s",
        namespace: "monitoring",
        type: "NodePort",
        clusterIP: "10.96.20.1",
        externalIPs: [],
        ports: "9090:30909/TCP",
        age: daysAgo(30),
        selector: { app: "prometheus" },
      },
      {
        name: "payment-service",
        namespace: "production",
        type: "ClusterIP",
        clusterIP: "10.96.10.5",
        externalIPs: [],
        ports: "8000/TCP",
        age: daysAgo(9),
        selector: { app: "payment-service" },
      },
      {
        name: "redis-ha-service",
        namespace: "production",
        type: "ClusterIP",
        clusterIP: "None",
        externalIPs: [],
        ports: "6379/TCP",
        age: daysAgo(20),
        selector: { app: "redis-ha" },
      },
      {
        name: "elasticsearch-headless",
        namespace: "monitoring",
        type: "ClusterIP",
        clusterIP: "None",
        externalIPs: [],
        ports: "9200/TCP",
        age: daysAgo(30),
        selector: { app: "elasticsearch" },
      },
      {
        name: "staging-backend",
        namespace: "staging",
        type: "ClusterIP",
        clusterIP: "10.96.30.1",
        externalIPs: [],
        ports: "8080/TCP",
        age: daysAgo(5),
        selector: { app: "staging-backend" },
      },
      {
        name: "vllm-llama3-8b",
        namespace: "ai-serving",
        type: "ClusterIP",
        clusterIP: "10.96.40.1",
        externalIPs: [],
        ports: "8000/TCP",
        age: daysAgo(5),
        selector: { app: "vllm-llama3-8b" },
      },
    ];

    // Ingresses
    this.ingresses = [
      {
        name: "production-main-ingress",
        namespace: "production",
        hosts: ["app.example.com", "api.example.com"],
        paths: [
          { path: "/api", backend: "api-gateway-service", port: 80 },
          { path: "/", backend: "frontend-web-service", port: 80 },
        ],
        loadBalancerIP: "203.0.113.100",
        tls: true,
        age: daysAgo(18),
      },
      {
        name: "monitoring-ingress",
        namespace: "monitoring",
        hosts: ["prometheus.internal.example.com"],
        paths: [{ path: "/", backend: "prometheus-k8s", port: 9090 }],
        tls: false,
        age: daysAgo(30),
      },
    ];

    // ConfigMaps
    this.configMaps = [
      {
        name: "api-gateway-config",
        namespace: "production",
        data: {
          "envoy.yaml":
            "admin:\n  address:\n    socket_address: { address: 127.0.0.1, port_value: 9901 }\nstatic_resources:\n  listeners: []",
          "cors.json": '{"allowedOrigins": ["*"], "allowedMethods": ["GET", "POST", "PUT", "DELETE"]}',
        },
        age: daysAgo(18),
      },
      {
        name: "app-settings",
        namespace: "production",
        data: {
          LOG_LEVEL: "info",
          ENABLE_CACHE: "true",
          TIMEOUT_SECONDS: "30",
          MAX_CONNECTIONS: "1000",
        },
        age: daysAgo(22),
      },
      {
        name: "prometheus-config",
        namespace: "monitoring",
        data: {
          "prometheus.yml":
            'global:\n  scrape_interval: 15s\nscrape_configs:\n  - job_name: "kubernetes-nodes"\n    kubernetes_sd_configs:\n      - role: node',
        },
        age: daysAgo(30),
      },
    ];

    // Secrets
    this.secrets = [
      {
        name: "database-credentials",
        namespace: "production",
        type: "Opaque",
        data: {
          DB_USER: "cG9zdGdyZXM=",
          DB_PASSWORD: "U3VwZXJTZWNyZXRQYXNzMjAyNCE=",
          DB_NAME: "cHJvZHVjdGlvbl9kYg==",
        },
        age: daysAgo(25),
      },
      {
        name: "jwt-signing-key",
        namespace: "production",
        type: "Opaque",
        data: {
          PRIVATE_KEY: "LS0tLS1CRUdJTiBSU0EgUFJJVkFURSBLRVktLS0tLQpNSUlFcEFJQkFBS0NBUUVB...",
          PUBLIC_KEY: "LS0tLS1CRUdJTiBQVUJMSUMgS0VZLS0tLS0KTUlJQklqQU5CZ2txaGtpRzl3MEJBUUVG...",
        },
        age: daysAgo(18),
      },
      {
        name: "tls-cert-production",
        namespace: "production",
        type: "kubernetes.io/tls",
        data: {
          "tls.crt": "LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tCk1JSUVsVENDQTMya0F3SUJBZ0lVSXlV...",
          "tls.key": "LS0tLS1CRUdJTiBQUklWQVRFIEtFWS0tLS0tCk1JSUV2Z0lCQURBTkJna3Foa2lHOXcw...",
        },
        age: daysAgo(18),
      },
    ];

    // Storage: PVs, PVCs, StorageClasses
    this.storageClasses = [
      {
        name: "standard-gp3",
        provisioner: "ebs.csi.aws.com",
        reclaimPolicy: "Delete",
        volumeBindingMode: "WaitForFirstConsumer",
        allowVolumeExpansion: true,
        isDefault: true,
        age: daysAgo(45),
      },
      {
        name: "fast-nvme-ssd",
        provisioner: "kubernetes.io/no-provisioner",
        reclaimPolicy: "Retain",
        volumeBindingMode: "Immediate",
        allowVolumeExpansion: false,
        isDefault: false,
        age: daysAgo(40),
      },
      {
        name: "shared-nfs-store",
        provisioner: "nfs.csi.k8s.io",
        reclaimPolicy: "Retain",
        volumeBindingMode: "Immediate",
        allowVolumeExpansion: true,
        isDefault: false,
        age: daysAgo(30),
      },
    ];

    this.persistentVolumes = [
      {
        name: "pv-postgres-data-01",
        capacity: "100Gi",
        accessModes: ["ReadWriteOnce"],
        reclaimPolicy: "Retain",
        status: "Bound",
        claim: "production/postgres-data-claim",
        storageClass: "fast-nvme-ssd",
        age: daysAgo(25),
        volumeType: "Local SSD",
      },
      {
        name: "pv-redis-state-01",
        capacity: "20Gi",
        accessModes: ["ReadWriteOnce"],
        reclaimPolicy: "Delete",
        status: "Bound",
        claim: "production/redis-data-claim",
        storageClass: "standard-gp3",
        age: daysAgo(20),
        volumeType: "AWS EBS gp3",
      },
      {
        name: "pv-shared-media-volume",
        capacity: "500Gi",
        accessModes: ["ReadWriteMany"],
        reclaimPolicy: "Retain",
        status: "Bound",
        claim: "production/media-assets-pvc",
        storageClass: "shared-nfs-store",
        age: daysAgo(18),
        volumeType: "NFS Storage",
      },
      {
        name: "pv-elasticsearch-data-01",
        capacity: "250Gi",
        accessModes: ["ReadWriteOnce"],
        reclaimPolicy: "Delete",
        status: "Bound",
        claim: "monitoring/elasticsearch-pvc",
        storageClass: "standard-gp3",
        age: daysAgo(30),
        volumeType: "AWS EBS gp3",
      },
      {
        name: "pv-backup-staging-01",
        capacity: "50Gi",
        accessModes: ["ReadWriteOnce"],
        reclaimPolicy: "Delete",
        status: "Available",
        claim: "-",
        storageClass: "standard-gp3",
        age: daysAgo(10),
        volumeType: "AWS EBS gp3",
      },
      {
        name: "pv-legacy-reports-01",
        capacity: "200Gi",
        accessModes: ["ReadWriteOnce"],
        reclaimPolicy: "Delete",
        status: "Bound",
        claim: "staging/legacy-reports-pvc",
        storageClass: "standard-gp3",
        age: daysAgo(42),
        volumeType: "AWS EBS gp3",
      },
    ];

    this.persistentVolumeClaims = [
      {
        name: "postgres-data-claim",
        namespace: "production",
        status: "Bound",
        volume: "pv-postgres-data-01",
        capacity: "100Gi",
        accessModes: ["ReadWriteOnce"],
        storageClass: "fast-nvme-ssd",
        age: daysAgo(25),
        usedBy: [],
      },
      {
        name: "redis-data-claim",
        namespace: "production",
        status: "Bound",
        volume: "pv-redis-state-01",
        capacity: "20Gi",
        accessModes: ["ReadWriteOnce"],
        storageClass: "standard-gp3",
        age: daysAgo(20),
        usedBy: [],
      },
      {
        name: "media-assets-pvc",
        namespace: "production",
        status: "Bound",
        volume: "pv-shared-media-volume",
        capacity: "500Gi",
        accessModes: ["ReadWriteMany"],
        storageClass: "shared-nfs-store",
        age: daysAgo(18),
        usedBy: [],
      },
      {
        name: "elasticsearch-pvc",
        namespace: "monitoring",
        status: "Bound",
        volume: "pv-elasticsearch-data-01",
        capacity: "250Gi",
        accessModes: ["ReadWriteOnce"],
        storageClass: "standard-gp3",
        age: daysAgo(30),
        usedBy: [],
      },
      {
        name: "legacy-reports-pvc",
        namespace: "staging",
        status: "Bound",
        volume: "pv-legacy-reports-01",
        capacity: "200Gi",
        accessModes: ["ReadWriteOnce"],
        storageClass: "standard-gp3",
        age: daysAgo(42),
        usedBy: [],
      },
    ];

    // Helm Releases & Catalog
    this.helmReleases = [
      {
        name: "ingress-nginx",
        namespace: "kube-system",
        revision: 3,
        updated: daysAgo(5),
        status: "deployed",
        chart: "ingress-nginx-4.9.0",
        appVersion: "v1.9.4",
        description: "Ingress controller for Kubernetes using NGINX",
      },
      {
        name: "cert-manager",
        namespace: "kube-system",
        revision: 2,
        updated: daysAgo(10),
        status: "deployed",
        chart: "cert-manager-v1.13.3",
        appVersion: "v1.13.3",
        description: "Cloud native certificate management",
      },
      {
        name: "kube-prometheus-stack",
        namespace: "monitoring",
        revision: 5,
        updated: daysAgo(2),
        status: "deployed",
        chart: "kube-prometheus-stack-55.5.0",
        appVersion: "v0.70.0",
        description: "Prometheus operator, Grafana dashboards and alertmanager",
      },
      {
        name: "redis-ha-cluster",
        namespace: "production",
        revision: 1,
        updated: daysAgo(20),
        status: "deployed",
        chart: "redis-ha-4.24.4",
        appVersion: "7.2.3",
        description: "Highly available Redis cluster with Sentinel",
      },
    ];

    this.helmCharts = [
      {
        name: "ingress-nginx",
        version: "4.9.0",
        appVersion: "v1.9.4",
        description: "High-performance HTTP/HTTPS ingress reverse proxy",
        repository: "https://kubernetes.github.io/ingress-nginx",
      },
      {
        name: "cert-manager",
        version: "v1.13.3",
        appVersion: "v1.13.3",
        description: "Automated TLS certificate renewal via Let's Encrypt / Vault",
        repository: "https://charts.jetstack.io",
      },
      {
        name: "kube-prometheus-stack",
        version: "55.5.0",
        appVersion: "v0.70.0",
        description: "Complete Kubernetes monitoring stack with Grafana dashboards",
        repository: "https://prometheus-community.github.io/helm-charts",
      },
      {
        name: "argo-cd",
        version: "5.53.0",
        appVersion: "v2.9.3",
        description: "Declarative GitOps continuous delivery tool for Kubernetes",
        repository: "https://argoproj.github.io/argo-helm",
      },
      {
        name: "vault",
        version: "0.27.0",
        appVersion: "1.15.2",
        description: "HashiCorp Vault secret management and dynamic encryption keys",
        repository: "https://helm.releases.hashicorp.com",
      },
      {
        name: "traefik",
        version: "26.0.0",
        appVersion: "v2.10.7",
        description: "Modern cloud native HTTP reverse proxy and load balancer",
        repository: "https://traefik.github.io/charts",
      },
      {
        name: "rabbitmq",
        version: "12.8.0",
        appVersion: "3.12.12",
        description: "Enterprise AMQP message broker and streaming cluster",
        repository: "https://charts.bitnami.com/bitnami",
      },
      {
        name: "mongodb",
        version: "14.4.0",
        appVersion: "7.0.4",
        description: "Scalable NoSQL document database with replica set support",
        repository: "https://charts.bitnami.com/bitnami",
      },
    ];

    this.gateways = DEMO_GATEWAYS();
    this.httpRoutes = DEMO_ROUTES();
    this.hpas = DEMO_HPAS();

    const daemon = {
      security: { privileged: true, runAsNonRoot: false, allowPrivilegeEscalation: true },
      hostNetwork: true,
    };
    this.templates = {
      "Deployment/api-gateway": {
        cpu: "500m",
        memory: "512Mi",
        cpuLimit: "1",
        memoryLimit: "1Gi",
        cpuUse: 0.58,
        memoryUse: 0.62,
      },
      "Deployment/user-service": {
        cpu: "500m",
        memory: "768Mi",
        cpuLimit: "1",
        memoryLimit: "1Gi",
        cpuUse: 0.41,
        memoryUse: 0.55,
      },
      "Deployment/payment-processor": {
        cpu: "2",
        memory: "4Gi",
        cpuLimit: "4",
        memoryLimit: "8Gi",
        cpuUse: 0.08,
        memoryUse: 0.15,
      },
      "Deployment/payment-service": {
        cpu: "250m",
        memory: "256Mi",
        cpuLimit: "500m",
        memoryLimit: "256Mi",
        container: "payment-gateway",
        cpuUse: 0.5,
        memoryUse: 0.85,
      },
      "Deployment/frontend-web": {
        cpu: "250m",
        memory: "256Mi",
        cpuLimit: "500m",
        memoryLimit: "512Mi",
        cpuUse: 0.88,
        memoryUse: 0.5,
        claims: ["media-assets-pvc"],
        security: { runAsNonRoot: false, allowPrivilegeEscalation: true },
      },
      "Deployment/staging-backend": { cpu: "1", memory: "2Gi", cpuUse: 0.06, memoryUse: 0.18 },
      "Deployment/staging-worker": { cpu: "200m", memory: "256Mi", memoryLimit: "512Mi", cpuUse: 0, memoryUse: 0 },
      "Deployment/prometheus-server": {
        cpu: "1",
        memory: "4Gi",
        cpuLimit: "2",
        memoryLimit: "6Gi",
        cpuUse: 0.45,
        memoryUse: 0.7,
      },
      "Deployment/vllm-llama3-8b": {
        cpu: "8",
        memory: "24Gi",
        memoryLimit: "32Gi",
        gpus: 2,
        cpuUse: 0.5,
        memoryUse: 0.7,
      },
      "Deployment/ollama-deepseek-r1": {
        cpu: "4",
        memory: "12Gi",
        memoryLimit: "16Gi",
        gpus: 1,
        cpuUse: 0.45,
        memoryUse: 0.6,
      },
      "StatefulSet/postgres-cluster": {
        cpu: "1",
        memory: "4Gi",
        cpuLimit: "2",
        memoryLimit: "6Gi",
        cpuUse: 0.52,
        memoryUse: 0.74,
        claims: ["postgres-data-claim"],
      },
      "StatefulSet/redis-ha": {
        cpu: "500m",
        memory: "1Gi",
        cpuLimit: "1",
        memoryLimit: "2Gi",
        cpuUse: 0.44,
        memoryUse: 0.6,
        claims: ["redis-data-claim"],
      },
      "StatefulSet/elasticsearch-data": {
        cpu: "2",
        memory: "8Gi",
        cpuLimit: "4",
        memoryLimit: "10Gi",
        cpuUse: 0.48,
        memoryUse: 0.78,
        claims: ["elasticsearch-pvc"],
      },
      "DaemonSet/node-exporter": {
        cpu: "100m",
        memory: "64Mi",
        memoryLimit: "128Mi",
        cpuUse: 0.4,
        memoryUse: 0.6,
        hostNetwork: true,
      },
      "DaemonSet/fluentbit-collector": {
        cpu: "100m",
        memory: "128Mi",
        memoryLimit: "256Mi",
        cpuUse: 0.5,
        memoryUse: 0.6,
      },
      "DaemonSet/cilium-cni": { cpu: "200m", memory: "512Mi", cpuUse: 0.5, memoryUse: 0.6, ...daemon },
    };

    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
    const infraRepo = "https://github.com/example/k8s-gitops-infra.git";
    const fleetRepo = "https://github.com/example/flux-fleet-infra.git";
    const app = (
      fields: Pick<DemoGitOpsApp, "id" | "name" | "engine" | "kind" | "path" | "currentRevision" | "declared"> &
        Partial<DemoGitOpsApp>,
    ): DemoGitOpsApp => ({
      namespace: fields.engine === "argocd" ? "argocd" : "flux-system",
      repoUrl: fields.engine === "argocd" ? infraRepo : fleetRepo,
      targetRevision: "main",
      syncStatus: "Synced",
      healthStatus: "Healthy",
      syncPolicy: "Automated",
      reconcileInterval: fields.engine === "argocd" ? "3m" : "10m",
      managedResourcesCount: 5,
      canSync: true,
      canSuspend: true,
      ...fields,
    });
    this.gitOpsApps = [
      app({
        id: "argo-payment-platform",
        name: "payment-platform",
        engine: "argocd",
        kind: "Application",
        path: "apps/production/payment-service",
        currentRevision: "a9c2f10",
        syncPolicy: "Manual",
        lastSyncedAt: minutesAgo(95),
        declared: { name: "payment-service", namespace: "production", replicas: 2, memoryLimit: "512Mi" },
      }),
      app({
        id: "argo-user-service",
        name: "user-service-prod",
        engine: "argocd",
        kind: "Application",
        path: "apps/production/user-service",
        currentRevision: "c44b89e",
        lastSyncedAt: minutesAgo(4),
        declared: { name: "user-service", namespace: "production", replicas: 3 },
      }),
      app({
        id: "argo-vllm-inference",
        name: "vllm-inference-pool",
        engine: "argocd",
        kind: "Application",
        path: "manifests/vllm-serving",
        currentRevision: "8f7e21a",
        syncPolicy: "Manual",
        lastSyncedAt: minutesAgo(120),
        declared: { name: "vllm-llama3-8b", namespace: "ai-serving", replicas: 1 },
      }),
      app({
        id: "flux-payment-kustomization",
        name: "payment-kustomization",
        engine: "flux",
        kind: "Kustomization",
        path: "./clusters/production/payment-processor",
        currentRevision: "main@sha1:7bf01c2",
        lastSyncedAt: minutesAgo(1),
        declared: { name: "payment-processor", namespace: "production", replicas: 3 },
      }),
      app({
        id: "flux-prometheus",
        name: "prometheus-telemetry",
        engine: "flux",
        kind: "HelmRelease",
        path: "kube-prometheus-stack",
        currentRevision: "55.5.0",
        targetRevision: "55.x",
        lastSyncedAt: minutesAgo(8),
        declared: { name: "prometheus-server", namespace: "monitoring", replicas: 1 },
      }),
      app({
        id: "flux-fleet-repo",
        name: "flux-fleet-infra",
        engine: "flux",
        kind: "GitRepository",
        path: "-",
        currentRevision: "main@sha1:7bf01c2",
        lastSyncedAt: minutesAgo(1),
        managedResourcesCount: 0,
        declared: undefined,
      }),
    ];
    this.gitOpsHistory = [
      {
        id: "sync-1",
        appName: "payment-kustomization",
        engine: "flux",
        revision: "main@sha1:7bf01c2",
        commitMessage: "chore(payment): bump processor image to 1.21",
        author: "Platform Bot",
        timestamp: minutesAgo(45),
        status: "SUCCESS",
      },
      {
        id: "sync-2",
        appName: "payment-platform",
        engine: "argocd",
        revision: "a9c2f10",
        commitMessage: "fix(payment): raise gateway memory limit to 512Mi",
        author: "Alex Morgan",
        timestamp: minutesAgo(95),
        status: "FAILED",
      },
      {
        id: "sync-3",
        appName: "user-service-prod",
        engine: "argocd",
        revision: "c44b89e",
        commitMessage: "feat(users): enable response compression",
        author: "Elena Park",
        timestamp: minutesAgo(240),
        status: "SUCCESS",
      },
    ];

    this.createInitialPods();
    this.createInitialEvents();
  }

  // --- Pod lifecycle -------------------------------------------------------

  private getTemplate(kind: string, name: string): WorkloadTemplate {
    return this.templates[`${kind}/${name}`] ?? { cpu: "100m", memory: "128Mi", cpuUse: 0.3, memoryUse: 0.5 };
  }

  private pickNode(index: number, gpus = 0): string {
    const candidates = this.nodes.filter(
      (n) => !n.unschedulable && !n.roles.includes("control-plane") && (gpus === 0 || (n.gpu?.count ?? 0) > 0),
    );
    return candidates.length > 0 ? candidates[index % candidates.length].name : "";
  }

  private buildPod(
    owner: { kind: string; name: string } | undefined,
    source: { name: string; namespace: string; images: string[]; labels?: Record<string, string> },
    podName: string,
    node: string,
    createdAt: string,
    index: number,
  ): Pod {
    const template = owner ? this.getTemplate(owner.kind, owner.name) : undefined;
    const resources: ContainerResources = {
      cpuRequest: template?.cpu,
      memoryRequest: template?.memory,
      cpuLimit: template?.cpuLimit,
      memoryLimit: template?.memoryLimit,
      gpus: template?.gpus,
    };
    const containers: PodContainer[] = source.images.map((image, i) => ({
      name:
        i === 0 && template?.container
          ? template.container
          : (image.split("/").pop() ?? "app").split(/[:@]/)[0] || "app",
      image,
      ready: true,
      restartCount: 0,
      state: "Running",
      resources: i === 0 ? resources : { cpuRequest: "50m", memoryRequest: "64Mi", memoryLimit: "128Mi" },
      security: { runAsNonRoot: true, allowPrivilegeEscalation: false, ...template?.security },
    }));
    const pod: Pod = {
      name: podName,
      namespace: source.namespace,
      status: "Running",
      phase: "Running",
      node,
      ip: node ? `10.244.${this.nodes.findIndex((n) => n.name === node) + 1}.${20 + (this.podSequence % 230)}` : "",
      createdAt,
      restarts: 0,
      ready: "",
      containers,
      labels: { ...source.labels },
      owner,
      claims: template?.claims,
      hostNetwork: template?.hostNetwork,
    };
    this.podSequence += 1;

    if (!node) {
      pod.status = "Pending";
      pod.phase = "Pending";
      pod.message = "0/4 nodes are available: no schedulable node matches the pod's requirements.";
      for (const c of containers) Object.assign(c, { ready: false, state: "Waiting" });
    } else if (
      owner?.name === "payment-service" &&
      index === 0 &&
      parseBytes(template?.memoryLimit) < 400 * 1024 ** 2
    ) {
      // Under-provisioned on purpose: raising the memory limit fixes it.
      pod.status = "CrashLoopBackOff";
      Object.assign(containers[0], {
        ready: false,
        restartCount: 14,
        state: "Waiting",
        reason: "OOMKilled",
        exitCode: 137,
        message: "back-off 5m0s restarting failed container",
      });
    } else if (owner?.name === "staging-worker") {
      pod.status = "ImagePullBackOff";
      pod.phase = "Pending";
      Object.assign(containers[0], {
        ready: false,
        state: "Waiting",
        reason: "ImagePullBackOff",
        message: `Back-off pulling image "${source.images[0]}": manifest unknown`,
      });
    }
    pod.restarts = containers.reduce((total, c) => total + c.restartCount, 0);
    pod.ready = `${containers.filter((c) => c.ready).length}/${containers.length}`;
    return pod;
  }

  private ownedPods(kind: string, name: string, namespace: string): Pod[] {
    return this.pods.filter((p) => p.namespace === namespace && p.owner?.kind === kind && p.owner.name === name);
  }

  /** Adds or removes pods until a workload has the pods it asks for. */
  private reconcile(
    kind: "Deployment" | "StatefulSet" | "DaemonSet",
    name: string,
    namespace: string,
    createdAt?: string,
  ) {
    const created = createdAt ?? new Date().toISOString();
    const owner = { kind, name };

    if (kind === "Deployment") {
      const dep = this.deployments.find((d) => d.name === name && d.namespace === namespace);
      if (!dep) return;
      const pods = this.ownedPods(kind, name, namespace);
      for (const extra of pods.slice(dep.replicas)) this.pods = this.pods.filter((p) => p !== extra);
      const template = this.getTemplate(kind, name);
      for (let i = pods.length; i < dep.replicas; i++) {
        const podName = `${name}-${hashOf(`${namespace}/${name}`)}-${randomSuffix()}`;
        const hasFailing = this.ownedPods(kind, name, namespace).some((p) => p.status !== "Running");
        const node = this.pickNode(this.podSequence, template.gpus);
        this.pods.push(this.buildPod(owner, dep, podName, node, created, hasFailing ? 1 : 0));
      }
      const ready = this.ownedPods(kind, name, namespace).filter(isPodReady).length;
      Object.assign(dep, {
        readyReplicas: ready,
        availableReplicas: ready,
        unavailableReplicas: dep.replicas - ready,
      });
      return;
    }

    if (kind === "StatefulSet") {
      const set = this.statefulSets.find((s) => s.name === name && s.namespace === namespace);
      if (!set) return;
      const wanted = Array.from({ length: set.replicas }, (_, i) => `${name}-${i}`);
      this.pods = this.pods.filter((p) => p.owner?.kind !== kind || p.owner.name !== name || wanted.includes(p.name));
      wanted.forEach((podName, i) => {
        if (this.ownedPods(kind, name, namespace).some((p) => p.name === podName)) return;
        this.pods.push(this.buildPod(owner, set, podName, this.pickNode(i), created, i));
      });
      const ready = this.ownedPods(kind, name, namespace).filter(isPodReady).length;
      Object.assign(set, { readyReplicas: ready, currentReplicas: set.replicas });
      return;
    }

    const daemonSet = this.daemonSets.find((d) => d.name === name && d.namespace === namespace);
    if (!daemonSet) return;
    this.nodes.forEach((node, i) => {
      if (this.ownedPods(kind, name, namespace).some((p) => p.node === node.name)) return;
      this.pods.push(this.buildPod(owner, daemonSet, `${name}-${randomSuffix()}`, node.name, created, i));
    });
    const ready = this.ownedPods(kind, name, namespace).filter(isPodReady).length;
    Object.assign(daemonSet, {
      desiredNumberScheduled: this.nodes.length,
      currentNumberScheduled: this.nodes.length,
      numberReady: ready,
      numberAvailable: ready,
    });
  }

  private createInitialPods() {
    for (const d of this.deployments) this.reconcile("Deployment", d.name, d.namespace, d.age);
    for (const s of this.statefulSets) this.reconcile("StatefulSet", s.name, s.namespace, s.age);
    for (const d of this.daemonSets) this.reconcile("DaemonSet", d.name, d.namespace, d.age);
  }

  private createInitialEvents() {
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
    const event = (
      minutes: number,
      type: ResourceEvent["type"],
      reason: string,
      message: string,
      kind: string,
      name: string,
      namespace: string,
    ): ResourceEvent => ({
      id: `evt-${this.eventSequence++}`,
      type,
      reason,
      message,
      involvedObject: { kind, name, namespace },
      timestamp: minutesAgo(minutes),
    });
    for (const pod of this.pods) {
      const container = pod.containers?.find((c) => !c.ready);
      if (!container) continue;
      if (container.reason === "OOMKilled") {
        this.events.push(
          event(
            2,
            "Warning",
            "BackOff",
            `Back-off restarting failed container ${container.name}`,
            "Pod",
            pod.name,
            pod.namespace,
          ),
          event(
            6,
            "Warning",
            "OOMKilled",
            `Container ${container.name} exceeded its memory limit of ${container.resources?.memoryLimit}`,
            "Pod",
            pod.name,
            pod.namespace,
          ),
        );
      } else {
        this.events.push(
          event(3, "Warning", "Failed", container.message ?? "Container failed", "Pod", pod.name, pod.namespace),
        );
      }
    }
    this.events.push(
      event(5, "Normal", "ScalingReplicaSet", "Scaled up replica set to 4", "Deployment", "api-gateway", "production"),
      event(
        20,
        "Normal",
        "NodeReady",
        "Node k8s-worker-node-03 status is now: NodeReady",
        "Node",
        "k8s-worker-node-03",
        "",
      ),
      event(240, "Normal", "Completed", "Job completed", "Job", "database-migration-v2-4", "production"),
    );
  }

  private record(
    type: ResourceEvent["type"],
    reason: string,
    message: string,
    kind: string,
    name: string,
    namespace: string,
  ) {
    this.events.unshift({
      id: `evt-${this.eventSequence++}`,
      type,
      reason,
      message,
      involvedObject: { kind, name, namespace },
      timestamp: new Date().toISOString(),
    });
    this.events = this.events.slice(0, 200);
  }

  // --- Reads ---------------------------------------------------------------

  getClusterInfo(): ClusterInfo {
    const capacity = this.nodes.reduce(
      (total, n) => ({ cpu: total.cpu + parseCpu(n.cpuCapacity), memory: total.memory + parseBytes(n.memoryCapacity) }),
      { cpu: 0, memory: 0 },
    );
    const used = this.getNodeUsage().reduce(
      (total, n) => ({ cpu: total.cpu + n.cpu, memory: total.memory + n.memory }),
      { cpu: 0, memory: 0 },
    );
    return {
      name: "demo-cluster",
      version: "v1.28.2",
      nodes: this.nodes.length,
      pods: this.pods.length,
      services: this.services.length,
      namespaces: this.namespaces.length,
      cpuUsage: Math.round((used.cpu / capacity.cpu) * 1000) / 10,
      memoryUsage: Math.round((used.memory / capacity.memory) * 1000) / 10,
      mode: "demo",
    };
  }

  getPods = (namespace?: string): Pod[] => inNamespace(this.pods, namespace);
  getStatefulSets = (namespace?: string): StatefulSet[] => inNamespace(this.statefulSets, namespace);
  getDaemonSets = (namespace?: string): DaemonSet[] => inNamespace(this.daemonSets, namespace);
  getCronJobs = (namespace?: string): CronJob[] => inNamespace(this.cronJobs, namespace);
  getServices = (namespace?: string): Service[] => inNamespace(this.services, namespace);
  getIngresses = (namespace?: string): Ingress[] => inNamespace(this.ingresses, namespace);
  getConfigMaps = (namespace?: string): ConfigMap[] => inNamespace(this.configMaps, namespace);
  getSecrets = (namespace?: string): Secret[] => inNamespace(this.secrets, namespace);
  getHelmReleases = (namespace?: string): HelmRelease[] => inNamespace(this.helmReleases, namespace);
  getGateways = (namespace?: string) => inNamespace(this.gateways, namespace);
  getHttpRoutes = (namespace?: string) => inNamespace(this.httpRoutes, namespace);
  getNodes = (): Node[] => this.nodes;
  getNamespaces = (): Namespace[] => this.namespaces;
  getPersistentVolumes = (): PersistentVolume[] => this.persistentVolumes;
  getStorageClasses = (): StorageClass[] => this.storageClasses;

  getDeployments(namespace?: string): Deployment[] {
    const apps = this.getGitOpsApps();
    return inNamespace(this.deployments, namespace).map((dep) => {
      const managed = this.gitOpsApps.find(
        (a) => a.declared?.name === dep.name && a.declared.namespace === dep.namespace,
      );
      const app = managed && apps.find((a) => a.id === managed.id);
      return app
        ? { ...dep, gitops: { manager: app.engine, applicationName: app.name, syncStatus: app.syncStatus } }
        : dep;
    });
  }

  getJobs(namespace?: string): Job[] {
    for (const job of this.jobs) {
      const finishesAt = this.runningJobs.get(`${job.namespace}/${job.name}`);
      if (!finishesAt || finishesAt > Date.now()) continue;
      this.runningJobs.delete(`${job.namespace}/${job.name}`);
      const completionTime = new Date(finishesAt).toISOString();
      const duration = formatDuration(finishesAt - new Date(job.startTime).getTime());
      Object.assign(job, { status: "Complete", active: 0, succeeded: 1, completionTime, duration });
      this.record("Normal", "Completed", "Job completed", "Job", job.name, job.namespace);
      const cronJob = this.cronJobs.find((c) => job.name.startsWith(`${c.name}-`) && c.namespace === job.namespace);
      if (cronJob) Object.assign(cronJob, { activeJobs: 0, lastSuccessfulTime: completionTime });
    }
    return inNamespace(this.jobs, namespace);
  }

  getEvents(namespace?: string): ResourceEvent[] {
    return namespace && namespace !== "all"
      ? this.events.filter((e) => e.involvedObject.namespace === namespace)
      : this.events;
  }

  getPersistentVolumeClaims(namespace?: string): PersistentVolumeClaim[] {
    return inNamespace(this.persistentVolumeClaims, namespace).map((claim) => ({
      ...claim,
      usedBy: this.pods
        .filter((p) => p.namespace === claim.namespace && p.claims?.includes(claim.name))
        .map((p) => p.name),
    }));
  }

  getHelmCharts(): HelmChart[] {
    return this.helmCharts.map((chart) => ({
      ...chart,
      installed: this.helmReleases.some((r) => r.chart === `${chart.name}-${chart.version}`),
    }));
  }

  getHpas(namespace?: string): HorizontalPodAutoscalerItem[] {
    return inNamespace(this.hpas, namespace).map((hpa) => {
      const target = this.deployments.find((d) => d.name === hpa.targetName && d.namespace === hpa.namespace);
      const current = target?.replicas ?? 0;
      const desired = target ? Math.min(hpa.maxReplicas, Math.max(hpa.minReplicas, current)) : 0;
      const atMax = current >= hpa.maxReplicas;
      return {
        ...hpa,
        currentReplicas: current,
        desiredReplicas: desired,
        status: !target
          ? "Warning"
          : atMax
            ? "AtMax"
            : desired !== current
              ? "Scaling"
              : current === hpa.minReplicas
                ? "AtMin"
                : "Healthy",
        conditions: target
          ? [
              {
                type: "AbleToScale",
                status: "True",
                reason: "ReadyForNewScale",
                message: "recommended size matches current size",
              },
              {
                type: "ScalingActive",
                status: "True",
                reason: "ValidMetricFound",
                message: "the HPA was able to successfully calculate a replica count",
              },
              {
                type: "ScalingLimited",
                status: atMax ? "True" : "False",
                reason: atMax ? "TooManyReplicas" : "DesiredWithinRange",
                message: atMax
                  ? "the desired replica count is more than the maximum replica count"
                  : "the desired count is within the acceptable range",
              },
            ]
          : [
              {
                type: "AbleToScale",
                status: "False",
                reason: "FailedGetScale",
                message: `deployments "${hpa.targetName}" not found`,
              },
            ],
      };
    });
  }

  /** Simulated metrics-server readings, in cores and bytes. */
  getPodUsage(): { name: string; namespace: string; cpu: number; memory: number }[] {
    const phase = Date.now() / 45000;
    return this.pods
      .filter((p) => p.phase === "Running")
      .map((pod, i) => {
        const template = pod.owner ? this.getTemplate(pod.owner.kind, pod.owner.name) : { cpuUse: 0.2, memoryUse: 0.4 };
        const requested = (pod.containers ?? []).reduce(
          (total, c) => ({
            cpu: total.cpu + parseCpu(c.resources?.cpuRequest ?? "50m"),
            memory: total.memory + parseBytes(c.resources?.memoryRequest ?? "64Mi"),
          }),
          { cpu: 0, memory: 0 },
        );
        return {
          name: pod.name,
          namespace: pod.namespace,
          cpu: requested.cpu * template.cpuUse * (1 + 0.25 * Math.sin(phase + i)),
          memory: requested.memory * template.memoryUse * (1 + 0.04 * Math.sin(phase / 3 + i)),
        };
      });
  }

  getNodeUsage(): { name: string; cpu: number; memory: number }[] {
    const usage = new Map(this.getPodUsage().map((u) => [`${u.namespace}/${u.name}`, u]));
    return this.nodes.map((node) => {
      const pods = this.pods.filter((p) => p.node === node.name);
      const used = pods.flatMap((p) => usage.get(`${p.namespace}/${p.name}`) ?? []);
      // Operating system and kubelet overhead on top of the pods.
      const overhead = { cpu: parseCpu(node.cpuCapacity) * 0.06, memory: parseBytes(node.memoryCapacity) * 0.12 };
      return {
        name: node.name,
        cpu: used.reduce((total, u) => total + u.cpu, overhead.cpu),
        memory: used.reduce((total, u) => total + u.memory, overhead.memory),
      };
    });
  }

  // --- GitOps --------------------------------------------------------------

  getGitOpsApps(): GitOpsApp[] {
    return this.gitOpsApps.map(({ declared, ...app }) => {
      const dep =
        declared && this.deployments.find((d) => d.name === declared.name && d.namespace === declared.namespace);
      if (!declared) return { ...app, drifts: [] };

      const drifts: GitOpsResourceDrift[] = [];
      const drift = (diffField: string, gitDeclared: string, liveCluster: string) =>
        drifts.push({
          kind: "Deployment",
          name: declared.name,
          namespace: declared.namespace,
          diffField,
          gitDeclared,
          liveCluster,
        });
      if (!dep) {
        drift("(resource)", "Present", "Missing from the cluster");
      } else {
        if (dep.replicas !== declared.replicas) drift("spec.replicas", String(declared.replicas), String(dep.replicas));
        const live = this.getTemplate("Deployment", dep.name).memoryLimit;
        if (declared.memoryLimit && live !== declared.memoryLimit) {
          drift("spec.template.spec.containers[0].resources.limits.memory", declared.memoryLimit, live ?? "(unset)");
        }
      }
      const suspended = app.syncPolicy === "Suspended";
      return {
        ...app,
        drifts,
        syncStatus: drifts.length > 0 ? "OutOfSync" : "Synced",
        healthStatus: suspended
          ? "Suspended"
          : !dep
            ? "Missing"
            : dep.readyReplicas < dep.replicas
              ? "Degraded"
              : "Healthy",
      };
    });
  }

  getGitOpsHistory = (): GitOpsSyncHistoryItem[] => this.gitOpsHistory;

  syncGitOpsApp(id: string): GitOpsApp | null {
    const app = this.gitOpsApps.find((a) => a.id === id);
    if (!app) return null;
    const { declared } = app;
    if (declared) {
      const template = this.getTemplate("Deployment", declared.name);
      const dep = this.deployments.find((d) => d.name === declared.name && d.namespace === declared.namespace);
      if (dep && dep.replicas !== declared.replicas)
        this.scale("Deployment", declared.name, declared.namespace, declared.replicas);
      if (dep && declared.memoryLimit && template.memoryLimit !== declared.memoryLimit) {
        this.setResources("Deployment", declared.name, declared.namespace, { memoryLimit: declared.memoryLimit });
      }
    }
    app.lastSyncedAt = new Date().toISOString();
    this.gitOpsHistory.unshift({
      id: `sync-${Date.now()}`,
      appName: app.name,
      engine: app.engine,
      revision: app.currentRevision,
      commitMessage: "Manual sync from the dashboard",
      timestamp: app.lastSyncedAt,
      status: "SUCCESS",
    });
    this.record(
      "Normal",
      "OperationCompleted",
      `Sync to ${app.currentRevision} succeeded`,
      app.kind,
      app.name,
      app.namespace,
    );
    return this.getGitOpsApps().find((a) => a.id === id) ?? null;
  }

  toggleGitOpsSuspend(id: string): GitOpsApp | null {
    const app = this.gitOpsApps.find((a) => a.id === id);
    if (!app) return null;
    if (app.syncPolicy === "Suspended") {
      app.syncPolicy = app.resumePolicy ?? "Manual";
    } else {
      app.resumePolicy = app.syncPolicy;
      app.syncPolicy = "Suspended";
    }
    return this.getGitOpsApps().find((a) => a.id === id) ?? null;
  }

  // --- Helm ----------------------------------------------------------------

  installHelmChart(chartName: string, releaseName: string, namespace: string): HelmRelease | null {
    const chart = this.helmCharts.find((c) => c.name === chartName);
    if (!chart || this.helmReleases.some((r) => r.name === releaseName && r.namespace === namespace)) return null;
    const release: HelmRelease = {
      name: releaseName,
      namespace,
      revision: 1,
      updated: new Date().toISOString(),
      status: "deployed",
      chart: `${chartName}-${chart.version}`,
      appVersion: chart.appVersion,
      description: "Install complete",
    };
    this.helmReleases.unshift(release);
    this.record(
      "Normal",
      "HelmInstall",
      `Installed ${release.chart} as ${releaseName}`,
      "HelmRelease",
      releaseName,
      namespace,
    );
    return release;
  }

  rollbackHelmRelease(releaseName: string, namespace: string, revision: number): boolean {
    const release = this.helmReleases.find((r) => r.name === releaseName && r.namespace === namespace);
    if (!release || revision < 1 || revision >= release.revision) return false;
    Object.assign(release, {
      revision: release.revision + 1,
      updated: new Date().toISOString(),
      status: "deployed",
      description: `Rollback to ${revision}`,
    });
    this.record("Normal", "HelmRollback", `Rolled back to revision ${revision}`, "HelmRelease", releaseName, namespace);
    return true;
  }

  uninstallHelmRelease(releaseName: string, namespace: string): boolean {
    const before = this.helmReleases.length;
    this.helmReleases = this.helmReleases.filter((r) => r.name !== releaseName || r.namespace !== namespace);
    if (this.helmReleases.length === before) return false;
    this.record("Normal", "HelmUninstall", `Uninstalled release ${releaseName}`, "HelmRelease", releaseName, namespace);
    return true;
  }

  // --- Terminal and logs ---------------------------------------------------

  execCommand(
    podName: string,
    namespace: string,
    container: string | undefined,
    cmd: string,
  ): { output: string; exitCode: number } {
    const command = cmd.trim();
    const pod = this.pods.find((p) => p.name === podName && p.namespace === namespace);
    if (!pod) return { output: `Error from server (NotFound): pods "${podName}" not found`, exitCode: 1 };
    const target = pod.containers?.find((c) => c.name === container) ?? pod.containers?.[0];
    if (!target?.ready) {
      return {
        output: `error: unable to upgrade connection: container not running (${target?.name ?? "unknown"})`,
        exitCode: 1,
      };
    }

    const [program, ...args] = command.split(/\s+/);
    const unquote = (text: string) => text.replace(/^(["'])(.*)\1$/, "$2");
    const ok = (output: string) => ({ output, exitCode: 0 });

    switch (program) {
      case "help":
        return ok(
          "Simulated shell. Available commands:\n  ps, top, df -h, env, netstat, uname -a, whoami, hostname, pwd, ls,\n  date, echo <text>, cat /etc/os-release, cat /etc/resolv.conf, curl <url>, clear",
        );
      case "ps":
        return ok(
          "PID   USER     TIME  COMMAND\n    1 app       0:04 /app/server\n   42 app       0:00 /bin/sh\n   57 app       0:00 ps aux",
        );
      case "top":
        return ok(
          "Mem: 248000K used, 512000K free, 8200K shrd, 1420K buff, 124800K cached\nCPU:   2% usr   1% sys   0% nic  97% idle   0% io   0% irq\nLoad average: 0.14 0.08 0.03 2/184 92\n  PID  PPID USER     STAT   VSZ %VSZ CPU %CPU COMMAND\n    1     0 app      S     112m  4.8   0  2.1 /app/server\n   42     1 app      R     8200  0.2   1  0.0 top",
        );
      case "df":
        return ok(
          "Filesystem                Size      Used Available Use% Mounted on\noverlay                 100.0G     24.2G     75.8G  24% /\ntmpfs                    64.0M         0     64.0M   0% /dev\n/dev/nvme0n1p1          100.0G     24.2G     75.8G  24% /etc/hosts",
        );
      case "env":
        return ok(
          `KUBERNETES_SERVICE_HOST=10.96.0.1\nKUBERNETES_SERVICE_PORT=443\nHOSTNAME=${podName}\nPOD_NAMESPACE=${namespace}\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
        );
      case "netstat":
        return ok(
          "Active Internet connections (only servers)\nProto Recv-Q Send-Q Local Address           Foreign Address         State       PID/Program name\ntcp        0      0 0.0.0.0:8080            0.0.0.0:*               LISTEN      1/server",
        );
      case "uname":
        return ok(args[0] === "-a" ? `Linux ${podName} 5.15.0-91-generic #101-Ubuntu SMP x86_64 Linux` : "Linux");
      case "whoami":
        return ok("app");
      case "hostname":
        return ok(podName);
      case "pwd":
        return ok("/app");
      case "date":
        return ok(new Date().toUTCString());
      case "echo":
        return ok(unquote(args.join(" ")));
      case "ls":
        return ok("config  lib  server");
      case "curl":
        return args.length > 0
          ? ok('{"status":"healthy"}')
          : { output: "curl: try 'curl --help' for more information", exitCode: 2 };
      case "cat":
        if (args[0] === "/etc/os-release")
          return ok('NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.20.0\nPRETTY_NAME="Alpine Linux v3.20"');
        if (args[0] === "/etc/resolv.conf") {
          return ok(
            `search ${namespace}.svc.cluster.local svc.cluster.local cluster.local\nnameserver 10.96.0.10\noptions ndots:5`,
          );
        }
        return { output: `cat: can't open '${args[0] ?? ""}': No such file or directory`, exitCode: 1 };
      default:
        return { output: `sh: ${program}: not found`, exitCode: 127 };
    }
  }

  /** Returns null when the pod does not exist. */
  getPodLogs(name: string, namespace: string, container?: string, previous = false): string | null {
    const pod = this.pods.find((p) => p.name === name && p.namespace === namespace);
    if (!pod) return null;
    const target = pod.containers?.find((c) => c.name === container) ?? pod.containers?.[0];
    const at = (offset: number, line: string) => `${new Date(Date.now() - offset * 1000).toISOString()} ${line}`;

    if (target?.reason === "ImagePullBackOff") return "";
    if (target?.reason === "OOMKilled") {
      return [
        at(95, "INFO  Starting payment gateway"),
        at(94, "INFO  Connected to postgres-headless:5432"),
        at(80, "INFO  Warming transaction cache (412000 entries)"),
        at(66, "WARN  Heap usage 221 MiB of 256 MiB limit"),
        at(61, "WARN  GC overhead high: 38% of CPU time spent in garbage collection"),
        at(58, "ERROR Allocation failure while loading transaction cache: out of memory"),
      ].join("\n");
    }
    if (previous) return "";

    // One line every five seconds, derived from the clock so following the log shows new lines arrive.
    const messages = [
      "DEBUG GET /healthz 200 1.2ms",
      "INFO  Handled request path=/api/v1/items status=200 duration=14ms",
      "DEBUG GET /readyz 200 0.9ms",
      "INFO  Handled request path=/api/v1/items/42 status=200 duration=9ms",
      "INFO  Flushed metrics batch size=128",
    ];
    const tick = Math.floor(Date.now() / 5000);
    return Array.from({ length: 60 }, (_, i) => {
      const t = tick - 59 + i;
      return `${new Date(t * 5000).toISOString()} ${messages[t % messages.length]}`;
    }).join("\n");
  }

  // --- Mutations -----------------------------------------------------------

  private workload(kind: string, name: string, namespace: string): Deployment | StatefulSet | DaemonSet | undefined {
    const list: (Deployment | StatefulSet | DaemonSet)[] =
      kind === "Deployment" ? this.deployments : kind === "StatefulSet" ? this.statefulSets : this.daemonSets;
    return list.find((w) => w.name === name && w.namespace === namespace);
  }

  scale(kind: "Deployment" | "StatefulSet", name: string, namespace: string, replicas: number): boolean {
    const target = this.workload(kind, name, namespace) as Deployment | StatefulSet | undefined;
    if (!target) return false;
    target.replicas = replicas;
    this.reconcile(kind, name, namespace);
    this.record(
      "Normal",
      kind === "Deployment" ? "ScalingReplicaSet" : "SuccessfulScale",
      `Scaled to ${replicas} replicas`,
      kind,
      name,
      namespace,
    );
    return true;
  }

  restart(kind: "Deployment" | "StatefulSet" | "DaemonSet", name: string, namespace: string): boolean {
    if (!this.workload(kind, name, namespace)) return false;
    const old = this.ownedPods(kind, name, namespace);
    this.pods = this.pods.filter((p) => !old.includes(p));
    this.reconcile(kind, name, namespace);
    this.record("Normal", "Restarted", "Rolling restart started", kind, name, namespace);
    return true;
  }

  /** Updates a workload's container resources and rolls out its pods. */
  setResources(kind: string, name: string, namespace: string, resources: ContainerResources): boolean {
    if (kind !== "Deployment" && kind !== "StatefulSet" && kind !== "DaemonSet") return false;
    if (!this.workload(kind, name, namespace)) return false;
    const template = this.getTemplate(kind, name);
    const usedCpu = parseCpu(template.cpu) * template.cpuUse;
    const usedMemory = parseBytes(template.memory) * template.memoryUse;
    const cpu = resources.cpuRequest ?? template.cpu;
    const memory = resources.memoryRequest ?? template.memory;
    this.templates[`${kind}/${name}`] = {
      ...template,
      cpu,
      memory,
      cpuLimit: resources.cpuLimit ?? template.cpuLimit,
      memoryLimit: resources.memoryLimit ?? template.memoryLimit,
      // Real consumption does not change when the request does.
      cpuUse: usedCpu / parseCpu(cpu),
      memoryUse: usedMemory / parseBytes(memory),
    };
    return this.restart(kind, name, namespace);
  }

  deletePod(name: string, namespace: string): boolean {
    const pod = this.pods.find((p) => p.name === name && p.namespace === namespace);
    if (!pod) return false;
    this.pods = this.pods.filter((p) => p !== pod);
    this.record("Normal", "Killing", `Stopping container ${pod.containers?.[0]?.name ?? ""}`, "Pod", name, namespace);
    const kind = pod.owner?.kind;
    if (pod.owner && (kind === "Deployment" || kind === "StatefulSet" || kind === "DaemonSet")) {
      this.reconcile(kind, pod.owner.name, namespace);
    }
    return true;
  }

  /** Deletes a resource. Returns false when it does not exist; throws for kinds the demo does not model. */
  deleteResource(kind: string, name: string, namespace: string): boolean {
    if (kind === "Pod") return this.deletePod(name, namespace);

    const remove = <T extends { name: string; namespace?: string }>(list: T[]): [T[], boolean] => {
      const kept = list.filter(
        (item) => item.name !== name || (item.namespace !== undefined && item.namespace !== namespace),
      );
      return [kept, kept.length !== list.length];
    };
    let removed = false;
    switch (kind) {
      case "Deployment":
        [this.deployments, removed] = remove(this.deployments);
        break;
      case "StatefulSet":
        [this.statefulSets, removed] = remove(this.statefulSets);
        break;
      case "DaemonSet":
        [this.daemonSets, removed] = remove(this.daemonSets);
        break;
      case "Job":
        [this.jobs, removed] = remove(this.jobs);
        break;
      case "CronJob":
        [this.cronJobs, removed] = remove(this.cronJobs);
        break;
      case "Service":
        [this.services, removed] = remove(this.services);
        break;
      case "Ingress":
        [this.ingresses, removed] = remove(this.ingresses);
        break;
      case "ConfigMap":
        [this.configMaps, removed] = remove(this.configMaps);
        break;
      case "Secret":
        [this.secrets, removed] = remove(this.secrets);
        break;
      case "PersistentVolumeClaim": {
        const claim = this.persistentVolumeClaims.find((c) => c.name === name && c.namespace === namespace);
        [this.persistentVolumeClaims, removed] = remove(this.persistentVolumeClaims);
        const volume = this.persistentVolumes.find((v) => v.name === claim?.volume);
        if (volume?.reclaimPolicy === "Delete")
          this.persistentVolumes = this.persistentVolumes.filter((v) => v !== volume);
        else if (volume) volume.status = "Released";
        break;
      }
      case "PersistentVolume":
        [this.persistentVolumes, removed] = remove(this.persistentVolumes);
        break;
      case "StorageClass":
        [this.storageClasses, removed] = remove(this.storageClasses);
        break;
      case "Gateway":
        [this.gateways, removed] = remove(this.gateways);
        break;
      case "HTTPRoute":
        [this.httpRoutes, removed] = remove(this.httpRoutes);
        break;
      case "Namespace":
        [this.namespaces, removed] = remove(this.namespaces);
        if (removed) this.emptyNamespace(name);
        break;
      default:
        throw new Error(`Demo mode cannot delete ${kind} resources`);
    }
    if (!removed) return false;
    this.pods = this.pods.filter((p) => p.namespace !== namespace || p.owner?.kind !== kind || p.owner.name !== name);
    this.record("Normal", "Deleted", `Deleted ${kind} ${name}`, kind, name, kind === "Namespace" ? name : namespace);
    return true;
  }

  private emptyNamespace(namespace: string) {
    const outside = <T extends { namespace: string }>(list: T[]) => list.filter((item) => item.namespace !== namespace);
    this.pods = outside(this.pods);
    this.deployments = outside(this.deployments);
    this.statefulSets = outside(this.statefulSets);
    this.daemonSets = outside(this.daemonSets);
    this.jobs = outside(this.jobs);
    this.cronJobs = outside(this.cronJobs);
    this.services = outside(this.services);
    this.ingresses = outside(this.ingresses);
    this.configMaps = outside(this.configMaps);
    this.secrets = outside(this.secrets);
    this.persistentVolumeClaims = outside(this.persistentVolumeClaims);
    this.helmReleases = outside(this.helmReleases);
    this.gateways = outside(this.gateways);
    this.httpRoutes = outside(this.httpRoutes);
    this.hpas = outside(this.hpas);
  }

  triggerCronJob(name: string, namespace: string): Job | null {
    const cronJob = this.cronJobs.find((c) => c.name === name && c.namespace === namespace);
    if (!cronJob) return null;
    const startTime = new Date().toISOString();
    const job: Job = {
      name: `${name}-manual-${Date.now().toString(36)}`,
      namespace,
      completions: 1,
      succeeded: 0,
      failed: 0,
      active: 1,
      startTime,
      status: "Running",
      images: cronJob.images,
      labels: cronJob.labels,
    };
    this.jobs.unshift(job);
    this.runningJobs.set(`${namespace}/${job.name}`, Date.now() + 15000);
    Object.assign(cronJob, { lastScheduleTime: startTime, activeJobs: 1 });
    this.record("Normal", "SuccessfulCreate", `Created job ${job.name}`, "CronJob", name, namespace);
    return job;
  }

  /** Returns the new suspend state, or null when the CronJob does not exist. */
  toggleCronJobSuspend(name: string, namespace: string): boolean | null {
    const cronJob = this.cronJobs.find((c) => c.name === name && c.namespace === namespace);
    if (!cronJob) return null;
    cronJob.suspend = !cronJob.suspend;
    return cronJob.suspend;
  }

  cordonNode(name: string, cordon: boolean): boolean {
    const node = this.nodes.find((n) => n.name === name);
    if (!node) return false;
    Object.assign(node, { unschedulable: cordon, status: cordon ? "SchedulingDisabled" : "Ready" });
    this.record(
      "Normal",
      cordon ? "NodeNotSchedulable" : "NodeSchedulable",
      `Node ${name} ${cordon ? "cordoned" : "uncordoned"}`,
      "Node",
      name,
      "",
    );
    return true;
  }

  /** Cordons the node and moves its pods. Returns how many were evicted, or null for an unknown node. */
  drainNode(name: string): number | null {
    if (!this.cordonNode(name, true)) return null;
    const evicted = this.pods.filter((p) => p.node === name && p.owner?.kind !== "DaemonSet");
    for (const pod of evicted) this.deletePod(pod.name, pod.namespace);
    return evicted.length;
  }

  addDeployment(input: { name: string; namespace: string; image: string; replicas: number }): boolean {
    if (this.workload("Deployment", input.name, input.namespace)) return false;
    this.deployments.unshift({
      name: input.name,
      namespace: input.namespace,
      replicas: input.replicas,
      readyReplicas: 0,
      availableReplicas: 0,
      unavailableReplicas: 0,
      age: new Date().toISOString(),
      images: [input.image],
      labels: { app: input.name, "app.kubernetes.io/managed-by": "kubernetes-dashboard" },
      strategy: "RollingUpdate",
    });
    this.reconcile("Deployment", input.name, input.namespace);
    this.record(
      "Normal",
      "ScalingReplicaSet",
      `Created with ${input.replicas} replicas`,
      "Deployment",
      input.name,
      input.namespace,
    );
    return true;
  }

  addPod(input: { name: string; namespace: string; image: string }): boolean {
    if (this.pods.some((p) => p.name === input.name && p.namespace === input.namespace)) return false;
    const source = { ...input, images: [input.image], labels: { app: input.name } };
    this.pods.unshift(
      this.buildPod(undefined, source, input.name, this.pickNode(this.podSequence), new Date().toISOString(), 0),
    );
    return true;
  }

  addPullSecret(name: string, namespace: string, dockerConfig: string) {
    this.secrets = this.secrets.filter((s) => s.name !== name || s.namespace !== namespace);
    this.secrets.unshift({
      name,
      namespace,
      type: "kubernetes.io/dockerconfigjson",
      data: { ".dockerconfigjson": Buffer.from(dockerConfig).toString("base64") },
      age: new Date().toISOString(),
    });
  }

  // --- Manifests -----------------------------------------------------------

  /** Returns null when the resource does not exist. */
  getYaml(kind: string, name: string, namespace: string): string | null {
    const manifest = this.getManifest(kind, name, namespace);
    // JSON is valid YAML: loading it back turns the timestamps into the typed values dumpYaml expects.
    return manifest
      ? dumpYaml(loadYaml<KubernetesObject>(JSON.stringify(manifest)), { noRefs: true, lineWidth: -1 })
      : null;
  }

  private getManifest(kind: string, name: string, namespace: string): Record<string, unknown> | null {
    const find = <T extends { name: string; namespace?: string }>(list: T[]) =>
      list.find((item) => item.name === name && (item.namespace === undefined || item.namespace === namespace));
    const object = (
      apiVersion: string,
      item: { name: string; namespace?: string; labels?: Record<string, string> },
      created: string | undefined,
      rest: Record<string, unknown>,
    ) => ({
      apiVersion,
      kind,
      metadata: {
        name: item.name,
        ...(item.namespace ? { namespace: item.namespace } : {}),
        ...(item.labels ? { labels: item.labels } : {}),
        ...(created ? { creationTimestamp: created } : {}),
      },
      ...rest,
    });
    const podSpec = (pod: Pod) => ({
      ...(pod.node ? { nodeName: pod.node } : {}),
      containers: (pod.containers ?? []).map((c) => ({
        name: c.name,
        image: c.image,
        resources: {
          requests: compact({ cpu: c.resources?.cpuRequest, memory: c.resources?.memoryRequest }),
          limits: compact({
            cpu: c.resources?.cpuLimit,
            memory: c.resources?.memoryLimit,
            "nvidia.com/gpu": c.resources?.gpus ? String(c.resources.gpus) : undefined,
          }),
        },
        securityContext: compact({ ...c.security }),
      })),
      ...(pod.claims
        ? { volumes: pod.claims.map((claimName) => ({ name: claimName, persistentVolumeClaim: { claimName } })) }
        : {}),
    });
    const template = (owner: Deployment | StatefulSet | DaemonSet) => {
      const pod =
        this.ownedPods(kind, owner.name, owner.namespace)[0] ??
        this.buildPod({ kind, name: owner.name }, owner, "template", "", "", 1);
      return { metadata: { labels: owner.labels }, spec: { ...podSpec(pod), nodeName: undefined } };
    };
    const jobTemplate = (item: Job | CronJob) => ({
      spec: {
        template: {
          spec: {
            restartPolicy: "OnFailure",
            containers: item.images.map((image) => ({ name: item.name.slice(0, 40), image })),
          },
        },
      },
    });

    switch (kind) {
      case "Pod": {
        const pod = find(this.pods);
        return pod
          ? object("v1", pod, pod.createdAt, {
              spec: podSpec(pod),
              status: {
                phase: pod.phase,
                podIP: pod.ip,
                containerStatuses: pod.containers?.map((c) => ({
                  name: c.name,
                  image: c.image,
                  ready: c.ready,
                  restartCount: c.restartCount,
                  ...(c.exitCode !== undefined
                    ? { lastState: { terminated: { exitCode: c.exitCode, reason: c.reason } } }
                    : {}),
                })),
              },
            })
          : null;
      }
      case "Deployment": {
        const dep = find(this.deployments);
        return dep
          ? object("apps/v1", dep, dep.age, {
              spec: {
                replicas: dep.replicas,
                selector: { matchLabels: { app: dep.labels?.app } },
                strategy: { type: dep.strategy },
                template: template(dep),
              },
              status: {
                replicas: dep.replicas,
                readyReplicas: dep.readyReplicas,
                availableReplicas: dep.availableReplicas,
              },
            })
          : null;
      }
      case "StatefulSet": {
        const set = find(this.statefulSets);
        return set
          ? object("apps/v1", set, set.age, {
              spec: {
                replicas: set.replicas,
                serviceName: set.serviceName,
                selector: { matchLabels: set.labels },
                template: template(set),
              },
              status: { replicas: set.replicas, readyReplicas: set.readyReplicas },
            })
          : null;
      }
      case "DaemonSet": {
        const set = find(this.daemonSets);
        return set
          ? object("apps/v1", set, set.age, {
              spec: { selector: { matchLabels: set.labels }, template: template(set) },
              status: { desiredNumberScheduled: set.desiredNumberScheduled, numberReady: set.numberReady },
            })
          : null;
      }
      case "Job": {
        const job = find(this.jobs);
        return job
          ? object("batch/v1", job, job.startTime, {
              spec: { completions: job.completions, ...jobTemplate(job).spec },
              status: {
                active: job.active,
                succeeded: job.succeeded,
                failed: job.failed,
                startTime: job.startTime,
                completionTime: job.completionTime,
              },
            })
          : null;
      }
      case "CronJob": {
        const cron = find(this.cronJobs);
        return cron
          ? object("batch/v1", cron, cron.age, {
              spec: { schedule: cron.schedule, suspend: cron.suspend, jobTemplate: jobTemplate(cron) },
              status: { lastScheduleTime: cron.lastScheduleTime },
            })
          : null;
      }
      case "Service": {
        const svc = find(this.services);
        return svc
          ? object("v1", svc, svc.age, {
              spec: {
                type: svc.type,
                clusterIP: svc.clusterIP,
                selector: svc.selector,
                ports: svc.ports.split(", ").map((text, i) => {
                  const [ports, protocol] = text.split("/");
                  const [port, nodePort] = ports.split(":").map(Number);
                  return { name: `port-${i}`, port, ...(nodePort ? { nodePort } : {}), protocol };
                }),
              },
            })
          : null;
      }
      case "Ingress": {
        const ing = find(this.ingresses);
        return ing
          ? object("networking.k8s.io/v1", ing, ing.age, {
              spec: {
                ...(ing.tls ? { tls: [{ hosts: ing.hosts }] } : {}),
                rules: ing.hosts.map((host) => ({
                  host,
                  http: {
                    paths: ing.paths.map((p) => ({
                      path: p.path,
                      pathType: "Prefix",
                      backend: { service: { name: p.backend, port: { number: p.port } } },
                    })),
                  },
                })),
              },
            })
          : null;
      }
      case "ConfigMap": {
        const map = find(this.configMaps);
        return map ? object("v1", map, map.age, { data: map.data }) : null;
      }
      case "Secret": {
        const secret = find(this.secrets);
        return secret ? object("v1", secret, secret.age, { type: secret.type, data: secret.data }) : null;
      }
      case "Namespace": {
        const ns = find(this.namespaces);
        return ns ? object("v1", ns, ns.age, { status: { phase: ns.status } }) : null;
      }
      case "Node": {
        const node = find(this.nodes);
        return node
          ? object("v1", node, undefined, {
              spec: { unschedulable: node.unschedulable },
              status: {
                capacity: { cpu: node.cpuCapacity, memory: node.memoryCapacity, pods: node.podsCapacity },
                allocatable: { cpu: node.allocatableCPU, memory: node.allocatableMemory },
                nodeInfo: {
                  kubeletVersion: node.version,
                  osImage: node.osImage,
                  containerRuntimeVersion: node.containerRuntime,
                },
              },
            })
          : null;
      }
      case "PersistentVolumeClaim": {
        const claim = find(this.persistentVolumeClaims);
        return claim
          ? object("v1", claim, claim.age, {
              spec: {
                accessModes: claim.accessModes,
                storageClassName: claim.storageClass,
                volumeName: claim.volume,
                resources: { requests: { storage: claim.capacity } },
              },
              status: { phase: claim.status },
            })
          : null;
      }
      case "PersistentVolume": {
        const volume = find(this.persistentVolumes);
        return volume
          ? object("v1", volume, volume.age, {
              spec: {
                capacity: { storage: volume.capacity },
                accessModes: volume.accessModes,
                persistentVolumeReclaimPolicy: volume.reclaimPolicy,
                storageClassName: volume.storageClass,
              },
              status: { phase: volume.status },
            })
          : null;
      }
      case "StorageClass": {
        const sc = find(this.storageClasses);
        return sc
          ? object("storage.k8s.io/v1", sc, sc.age, {
              provisioner: sc.provisioner,
              reclaimPolicy: sc.reclaimPolicy,
              volumeBindingMode: sc.volumeBindingMode,
              allowVolumeExpansion: sc.allowVolumeExpansion,
            })
          : null;
      }
      case "Gateway": {
        const gateway = find(this.gateways);
        return gateway
          ? object("gateway.networking.k8s.io/v1", gateway, gateway.creationTimestamp, {
              spec: {
                gatewayClassName: gateway.gatewayClassName,
                listeners: gateway.listeners.map(({ name: listener, port, protocol }) => ({
                  name: listener,
                  port,
                  protocol,
                })),
              },
              status: { addresses: gateway.addresses.map((value) => ({ type: "IPAddress", value })) },
            })
          : null;
      }
      case "HTTPRoute": {
        const route = find(this.httpRoutes);
        return route
          ? object("gateway.networking.k8s.io/v1", route, route.creationTimestamp, {
              spec: {
                hostnames: route.hostnames,
                parentRefs: route.parentGateways.map((gateway) => ({ name: gateway })),
                rules: route.rules,
              },
            })
          : null;
      }
      case "HorizontalPodAutoscaler": {
        const hpa = find(this.hpas);
        return hpa
          ? object("autoscaling/v2", hpa, hpa.creationTimestamp, {
              spec: {
                scaleTargetRef: { apiVersion: "apps/v1", kind: hpa.targetKind, name: hpa.targetName },
                minReplicas: hpa.minReplicas,
                maxReplicas: hpa.maxReplicas,
              },
            })
          : null;
      }
      default:
        return null;
    }
  }
}

// Kept on the global object so every route handler bundle, and every hot reload, shares one store.
const globalScope = globalThis as typeof globalThis & { __k8s_demo_store__?: K8sStore };
globalScope.__k8s_demo_store__ ??= new K8sStore();

export const k8sStore: K8sStore = globalScope.__k8s_demo_store__;
