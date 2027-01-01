// GitOps types and summaries shared by the ArgoCD/Flux reader, the demo data and the GitOps screen.

export type GitOpsEngine = "argocd" | "flux" | "all";
export type GitOpsSyncStatus = "Synced" | "OutOfSync" | "Unknown";
export type GitOpsHealthStatus = "Healthy" | "Progressing" | "Degraded" | "Suspended" | "Missing" | "Unknown";
export type GitOpsKind = "Application" | "ApplicationSet" | "Kustomization" | "GitRepository" | "HelmRelease";

export interface GitOpsResourceDrift {
  kind: string;
  name: string;
  namespace: string;
  diffField: string;
  gitDeclared: string;
  liveCluster: string;
}

export interface GitOpsApp {
  id: string;
  name: string;
  namespace: string;
  engine: "argocd" | "flux";
  kind: GitOpsKind;
  repoUrl: string;
  targetRevision: string;
  currentRevision: string;
  path: string;
  syncStatus: GitOpsSyncStatus;
  healthStatus: GitOpsHealthStatus;
  /** Controller message explaining a failed or pending reconciliation. */
  message?: string;
  /** ISO timestamp of the last reconciliation, when the controller reports one. */
  lastSyncedAt?: string;
  syncPolicy: "Automated" | "Manual" | "Suspended";
  reconcileInterval: string;
  managedResourcesCount: number;
  drifts: GitOpsResourceDrift[];
  canSync: boolean;
  canSuspend: boolean;
}

export interface GitOpsSyncHistoryItem {
  id: string;
  appName: string;
  engine: "argocd" | "flux";
  revision: string;
  commitMessage?: string;
  author?: string;
  timestamp: string;
  status: "SUCCESS" | "FAILED";
}

export interface GitOpsSummary {
  totalApps: number;
  syncedCount: number;
  outOfSyncCount: number;
  healthyCount: number;
  degradedCount: number;
  argoAppsCount: number;
  fluxAppsCount: number;
  driftCount: number;
  lastReconciliation?: string;
}

export interface GitOpsData {
  summary: GitOpsSummary;
  apps: GitOpsApp[];
  syncHistory: GitOpsSyncHistoryItem[];
  /** Which controllers' APIs the cluster serves. */
  engines: { argocd: boolean; flux: boolean };
}

export function buildGitOpsData(
  allApps: GitOpsApp[],
  allHistory: GitOpsSyncHistoryItem[],
  engines: GitOpsData["engines"],
  engineFilter: GitOpsEngine = "all",
): GitOpsData {
  const inEngine = (item: { engine: "argocd" | "flux" }) => engineFilter === "all" || item.engine === engineFilter;
  const apps = allApps.filter(inEngine);
  const syncHistory = allHistory.filter(inEngine).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const syncTimes = apps.flatMap((app) => app.lastSyncedAt ?? []).sort();

  return {
    summary: {
      totalApps: apps.length,
      syncedCount: apps.filter((a) => a.syncStatus === "Synced").length,
      outOfSyncCount: apps.filter((a) => a.syncStatus === "OutOfSync").length,
      healthyCount: apps.filter((a) => a.healthStatus === "Healthy").length,
      degradedCount: apps.filter((a) => a.healthStatus === "Degraded" || a.healthStatus === "Missing").length,
      argoAppsCount: apps.filter((a) => a.engine === "argocd").length,
      fluxAppsCount: apps.filter((a) => a.engine === "flux").length,
      driftCount: apps.reduce((total, a) => total + a.drifts.length, 0),
      lastReconciliation: syncTimes.at(-1),
    },
    apps,
    syncHistory,
    engines,
  };
}
