// Reads and controls ArgoCD and Flux through their custom resources.

import * as k8s from "@kubernetes/client-node";

import type { GitOpsApp, GitOpsHealthStatus, GitOpsKind, GitOpsSyncHistoryItem, GitOpsSyncStatus } from "./gitops";
import { listOptional, mergePatch, RequestError } from "./k8s-client";

interface Resource {
  kind: GitOpsKind;
  group: string;
  version: string;
  plural: string;
}

const RESOURCES: Resource[] = [
  { kind: "Application", group: "argoproj.io", version: "v1alpha1", plural: "applications" },
  { kind: "ApplicationSet", group: "argoproj.io", version: "v1alpha1", plural: "applicationsets" },
  { kind: "Kustomization", group: "kustomize.toolkit.fluxcd.io", version: "v1", plural: "kustomizations" },
  { kind: "GitRepository", group: "source.toolkit.fluxcd.io", version: "v1", plural: "gitrepositories" },
  { kind: "HelmRelease", group: "helm.toolkit.fluxcd.io", version: "v2", plural: "helmreleases" },
];

/** Keeps the automated policy of a suspended Application so that resuming can restore it. */
const SAVED_POLICY = "kubernetes-dashboard/suspended-sync-policy";

interface ArgoSource {
  repoURL?: string;
  targetRevision?: string;
  path?: string;
  chart?: string;
}

interface ArgoApplication {
  metadata?: k8s.V1ObjectMeta;
  spec?: { source?: ArgoSource; sources?: ArgoSource[]; syncPolicy?: { automated?: object } };
  status?: {
    sync?: { status?: string; revision?: string; revisions?: string[] };
    health?: { status?: string; message?: string };
    conditions?: { type: string; message?: string }[];
    resources?: {
      kind: string;
      name: string;
      namespace?: string;
      status?: string;
      health?: { status?: string };
    }[];
    operationState?: { phase?: string; finishedAt?: string; message?: string };
    history?: { id?: number; revision?: string; deployedAt?: string }[];
  };
}

interface FluxObject {
  metadata?: k8s.V1ObjectMeta;
  spec?: {
    suspend?: boolean;
    interval?: string;
    path?: string;
    url?: string;
    ref?: { branch?: string; tag?: string; semver?: string; commit?: string };
    sourceRef?: { kind?: string; name?: string; namespace?: string };
    chart?: { spec?: { chart?: string; version?: string; sourceRef?: { name?: string } } };
  };
  status?: {
    conditions?: { type: string; status: string; reason?: string; message?: string; lastTransitionTime?: string }[];
    lastAppliedRevision?: string;
    lastAttemptedRevision?: string;
    artifact?: { revision?: string; lastUpdateTime?: string };
    inventory?: { entries?: unknown[] };
    history?: { chartVersion?: string; lastDeployed?: string; version?: number; status?: string }[];
  };
}

const HEALTH = new Set<string>(["Healthy", "Progressing", "Degraded", "Suspended", "Missing"]);
const toHealth = (status?: string) => (status && HEALTH.has(status) ? (status as GitOpsHealthStatus) : "Unknown");
const toSync = (status?: string): GitOpsSyncStatus =>
  status === "Synced" || status === "OutOfSync" ? status : "Unknown";

const toId = (kind: string, metadata?: k8s.V1ObjectMeta) => `${kind}/${metadata?.namespace}/${metadata?.name}`;

function mapApplication(app: ArgoApplication): GitOpsApp {
  const { metadata, spec, status } = app;
  const source = spec?.source ?? spec?.sources?.[0];
  const resources = status?.resources ?? [];
  const isSuspended = metadata?.annotations?.[SAVED_POLICY] !== undefined;
  const failed = status?.operationState?.phase === "Failed" || status?.operationState?.phase === "Error";
  return {
    id: toId("Application", metadata),
    name: metadata?.name ?? "",
    namespace: metadata?.namespace ?? "",
    engine: "argocd",
    kind: "Application",
    repoUrl: source?.repoURL ?? "",
    targetRevision: source?.targetRevision ?? "HEAD",
    currentRevision: status?.sync?.revision ?? status?.sync?.revisions?.[0] ?? "",
    path: source?.path ?? source?.chart ?? "-",
    syncStatus: toSync(status?.sync?.status),
    healthStatus: toHealth(status?.health?.status),
    message:
      status?.conditions?.find((c) => c.type.endsWith("Error"))?.message ??
      (failed ? status?.operationState?.message : undefined) ??
      status?.health?.message,
    lastSyncedAt: status?.operationState?.finishedAt ?? status?.history?.at(-1)?.deployedAt,
    syncPolicy: isSuspended ? "Suspended" : spec?.syncPolicy?.automated ? "Automated" : "Manual",
    reconcileInterval: "-",
    managedResourcesCount: resources.length,
    drifts: resources
      .filter((r) => r.status === "OutOfSync")
      .map((r) => ({
        kind: r.kind,
        name: r.name,
        namespace: r.namespace ?? "",
        diffField: "resource",
        gitDeclared: "Synced",
        liveCluster: r.health?.status === "Missing" ? "Missing" : "OutOfSync",
      })),
    canSync: true,
    // Only automated sync can be paused; a manual Application never syncs by itself.
    canSuspend: isSuspended || spec?.syncPolicy?.automated !== undefined,
  };
}

function mapApplicationSet(set: ArgoApplication): GitOpsApp {
  const error = set.status?.conditions?.find((c) => c.type === "ErrorOccurred") as
    | { status?: string; message?: string }
    | undefined;
  const hasError = error?.status === "True";
  return {
    id: toId("ApplicationSet", set.metadata),
    name: set.metadata?.name ?? "",
    namespace: set.metadata?.namespace ?? "",
    engine: "argocd",
    kind: "ApplicationSet",
    repoUrl: "",
    targetRevision: "-",
    currentRevision: "",
    path: "-",
    syncStatus: hasError ? "OutOfSync" : "Synced",
    healthStatus: hasError ? "Degraded" : "Healthy",
    message: hasError ? error.message : undefined,
    syncPolicy: "Automated",
    reconcileInterval: "-",
    managedResourcesCount: set.status?.resources?.length ?? 0,
    drifts: [],
    canSync: false,
    canSuspend: false,
  };
}

function mapFlux(kind: GitOpsKind, object: FluxObject, repositories: Map<string, string>): GitOpsApp {
  const { metadata, spec, status } = object;
  const ready = status?.conditions?.find((c) => c.type === "Ready");
  const isSuspended = spec?.suspend === true;
  const ref = spec?.ref;
  const sourceKey = `${spec?.sourceRef?.namespace ?? metadata?.namespace}/${spec?.sourceRef?.name}`;
  const release = status?.history?.[0];
  const chart = spec?.chart?.spec;
  return {
    id: toId(kind, metadata),
    name: metadata?.name ?? "",
    namespace: metadata?.namespace ?? "",
    engine: "flux",
    kind,
    repoUrl: spec?.url ?? repositories.get(sourceKey) ?? chart?.sourceRef?.name ?? spec?.sourceRef?.name ?? "",
    targetRevision: ref?.tag ?? ref?.semver ?? ref?.commit ?? ref?.branch ?? chart?.version ?? "-",
    currentRevision:
      status?.lastAppliedRevision ??
      status?.artifact?.revision ??
      release?.chartVersion ??
      status?.lastAttemptedRevision ??
      "",
    path: spec?.path ?? chart?.chart ?? "-",
    syncStatus: ready?.status === "True" ? "Synced" : ready?.status === "False" ? "OutOfSync" : "Unknown",
    healthStatus: isSuspended
      ? "Suspended"
      : ready?.status === "True"
        ? "Healthy"
        : ready?.status === "False"
          ? "Degraded"
          : ready
            ? "Progressing"
            : "Unknown",
    message: ready?.status === "True" ? undefined : ready?.message,
    lastSyncedAt: release?.lastDeployed ?? status?.artifact?.lastUpdateTime ?? ready?.lastTransitionTime,
    syncPolicy: isSuspended ? "Suspended" : "Automated",
    reconcileInterval: spec?.interval ?? "-",
    managedResourcesCount: status?.inventory?.entries?.length ?? 0,
    drifts: [],
    canSync: !isSuspended,
    canSuspend: true,
  };
}

function getHistory(applications: ArgoApplication[], releases: FluxObject[]): GitOpsSyncHistoryItem[] {
  const argo = applications.flatMap(({ metadata, status }) =>
    (status?.history ?? []).slice(-10).map((entry) => ({
      id: `${toId("Application", metadata)}/${entry.id}`,
      appName: metadata?.name ?? "",
      engine: "argocd" as const,
      revision: entry.revision ?? "",
      timestamp: entry.deployedAt ?? "",
      // ArgoCD only records deployments that succeeded.
      status: "SUCCESS" as const,
    })),
  );
  const flux = releases.flatMap(({ metadata, status }) =>
    (status?.history ?? []).map((entry) => ({
      id: `${toId("HelmRelease", metadata)}/${entry.version}`,
      appName: metadata?.name ?? "",
      engine: "flux" as const,
      revision: entry.chartVersion ?? "",
      timestamp: entry.lastDeployed ?? "",
      status: entry.status === "failed" ? ("FAILED" as const) : ("SUCCESS" as const),
    })),
  );
  return [...argo, ...flux]
    .filter((h) => h.timestamp)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 50);
}

export async function readGitOps(kc: k8s.KubeConfig) {
  const api = kc.makeApiClient(k8s.CustomObjectsApi);
  const installed = { argocd: false, flux: false };
  const lists = await Promise.all(
    RESOURCES.map(({ group, version, plural }) =>
      listOptional<unknown>(
        api.listClusterCustomObject({ group, version, plural }).then((list) => {
          // Reached only when the cluster serves this API.
          installed[group === "argoproj.io" ? "argocd" : "flux"] = true;
          return list as { items?: unknown[] };
        }),
      ),
    ),
  );
  const [applications, applicationSets] = lists as ArgoApplication[][];
  const [, , kustomizations, gitRepositories, helmReleases] = lists as FluxObject[][];
  const repositories = new Map(
    gitRepositories.map((r) => [`${r.metadata?.namespace}/${r.metadata?.name}`, r.spec?.url ?? ""]),
  );
  return {
    apps: [
      ...applications.map(mapApplication),
      ...applicationSets.map(mapApplicationSet),
      ...kustomizations.map((o) => mapFlux("Kustomization", o, repositories)),
      ...gitRepositories.map((o) => mapFlux("GitRepository", o, repositories)),
      ...helmReleases.map((o) => mapFlux("HelmRelease", o, repositories)),
    ],
    history: getHistory(applications, helmReleases),
    engines: installed,
  };
}

function resolve(appId: string) {
  const [kind, namespace, name] = appId.split("/");
  const resource = RESOURCES.find((r) => r.kind === kind);
  if (!resource || !namespace || !name) throw new RequestError("Unknown GitOps application", 404);
  const { group, version, plural } = resource;
  return { kind: resource.kind, target: { group, version, plural, namespace, name } };
}

export async function syncApp(kc: k8s.KubeConfig, appId: string): Promise<string> {
  const { kind, target } = resolve(appId);
  const api = kc.makeApiClient(k8s.CustomObjectsApi);
  if (kind === "ApplicationSet") throw new RequestError("Sync the Applications that this ApplicationSet generates");
  if (kind !== "Application") {
    const annotations = { "reconcile.fluxcd.io/requestedAt": new Date().toISOString() };
    await api.patchNamespacedCustomObject({ ...target, body: { metadata: { annotations } } }, mergePatch());
    return `Reconciliation of ${target.name} requested`;
  }
  const app = (await api.getNamespacedCustomObject(target)) as { operation?: unknown; spec?: ArgoApplication["spec"] };
  if (app.operation) throw new RequestError(`${target.name} is already syncing`, 409);
  const operation = {
    initiatedBy: { username: "kubernetes-dashboard" },
    sync: { syncOptions: (app.spec?.syncPolicy as { syncOptions?: string[] } | undefined)?.syncOptions },
  };
  await api.patchNamespacedCustomObject({ ...target, body: { operation } }, mergePatch());
  return `Sync of ${target.name} started`;
}

export async function toggleSuspend(kc: k8s.KubeConfig, appId: string): Promise<string> {
  const { kind, target } = resolve(appId);
  const api = kc.makeApiClient(k8s.CustomObjectsApi);
  if (kind === "ApplicationSet") throw new RequestError("An ApplicationSet cannot be suspended");
  const object = (await api.getNamespacedCustomObject(target)) as ArgoApplication & FluxObject;
  const patch = (body: object) => api.patchNamespacedCustomObject({ ...target, body }, mergePatch());

  if (kind !== "Application") {
    const suspend = !object.spec?.suspend;
    await patch({ spec: { suspend } });
    return `${target.name} ${suspend ? "suspended" : "resumed"}`;
  }
  const saved = object.metadata?.annotations?.[SAVED_POLICY];
  if (saved !== undefined) {
    await patch({
      metadata: { annotations: { [SAVED_POLICY]: null } },
      spec: { syncPolicy: { automated: JSON.parse(saved) as object } },
    });
    return `Automated sync of ${target.name} resumed`;
  }
  const automated = object.spec?.syncPolicy?.automated;
  if (!automated) throw new RequestError(`${target.name} syncs manually, so there is nothing to suspend`);
  await patch({
    metadata: { annotations: { [SAVED_POLICY]: JSON.stringify(automated) } },
    spec: { syncPolicy: { automated: null } },
  });
  return `Automated sync of ${target.name} suspended`;
}
