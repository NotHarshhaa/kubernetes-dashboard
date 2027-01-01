// Generic read, delete and export of Kubernetes objects by kind.

import * as k8s from "@kubernetes/client-node";

import { getLiveConfig, listOptional, RequestError } from "./k8s-client";
import { k8sStore } from "./k8s-store";

/** Kinds the dashboard links to, with the API version used to address them. */
const API_VERSIONS: Record<string, string> = {
  Pod: "v1",
  Service: "v1",
  ConfigMap: "v1",
  Secret: "v1",
  Namespace: "v1",
  Node: "v1",
  ServiceAccount: "v1",
  PersistentVolume: "v1",
  PersistentVolumeClaim: "v1",
  Deployment: "apps/v1",
  StatefulSet: "apps/v1",
  DaemonSet: "apps/v1",
  ReplicaSet: "apps/v1",
  Job: "batch/v1",
  CronJob: "batch/v1",
  Ingress: "networking.k8s.io/v1",
  StorageClass: "storage.k8s.io/v1",
  HorizontalPodAutoscaler: "autoscaling/v2",
  ClusterRoleBinding: "rbac.authorization.k8s.io/v1",
  CustomResourceDefinition: "apiextensions.k8s.io/v1",
  Gateway: "gateway.networking.k8s.io/v1",
  HTTPRoute: "gateway.networking.k8s.io/v1",
  Application: "argoproj.io/v1alpha1",
  ApplicationSet: "argoproj.io/v1alpha1",
  Kustomization: "kustomize.toolkit.fluxcd.io/v1",
  GitRepository: "source.toolkit.fluxcd.io/v1",
  HelmRelease: "helm.toolkit.fluxcd.io/v2",
};

const CLUSTER_SCOPED = new Set([
  "Namespace",
  "Node",
  "PersistentVolume",
  "StorageClass",
  "ClusterRoleBinding",
  "CustomResourceDefinition",
]);

export const isClusterScoped = (kind: string): boolean => CLUSTER_SCOPED.has(kind);

const DELETABLE = new Set([
  "Pod",
  "Service",
  "ConfigMap",
  "Secret",
  "Namespace",
  "PersistentVolume",
  "PersistentVolumeClaim",
  "Deployment",
  "StatefulSet",
  "DaemonSet",
  "Job",
  "CronJob",
  "Ingress",
  "StorageClass",
  "Gateway",
  "HTTPRoute",
]);

const PROTECTED_NAMESPACES = new Set(["default", "kube-system", "kube-public", "kube-node-lease"]);

export interface ResourceRef {
  kind: string;
  name: string;
  namespace: string;
  /** Needed only for custom resources that are not in the built-in list. */
  apiVersion?: string;
}

function toHeader({ kind, name, namespace, apiVersion }: ResourceRef) {
  const version = apiVersion || API_VERSIONS[kind];
  if (!version) throw new RequestError(`Unsupported resource kind: ${kind}`);
  const metadata = CLUSTER_SCOPED.has(kind) || !namespace ? { name } : { name, namespace };
  return { apiVersion: version, kind, metadata };
}

const YAML_OPTIONS = { noRefs: true, lineWidth: -1 };

export async function readResourceYaml(req: Request, ref: ResourceRef): Promise<string> {
  const kc = getLiveConfig(req);
  if (!kc) {
    const yaml = k8sStore.getYaml(ref.kind, ref.name, ref.namespace);
    if (!yaml) throw new RequestError(`Demo mode has no manifest for ${ref.kind} "${ref.name}"`, 404);
    return yaml;
  }
  const object = await k8s.KubernetesObjectApi.makeApiClient(kc).read(toHeader(ref));
  if (object.metadata) object.metadata.managedFields = undefined;
  return k8s.dumpYaml(object, YAML_OPTIONS);
}

export async function deleteResource(req: Request, ref: ResourceRef): Promise<void> {
  const { kind, name, namespace } = ref;
  if (!DELETABLE.has(kind)) throw new RequestError(`The dashboard cannot delete ${kind} resources`);
  if (kind === "Namespace" && PROTECTED_NAMESPACES.has(name)) {
    throw new RequestError(`Namespace "${name}" is required by the cluster and cannot be deleted`, 403);
  }
  const kc = getLiveConfig(req);
  if (!kc) {
    if (!k8sStore.deleteResource(kind, name, namespace)) throw new RequestError(`${kind} "${name}" not found`, 404);
    return;
  }
  // Background propagation also removes dependents; the API would otherwise orphan a Job's pods.
  await k8s.KubernetesObjectApi.makeApiClient(kc).delete(
    toHeader(ref),
    undefined,
    undefined,
    undefined,
    undefined,
    "Background",
  );
}

/** Multi-document YAML of the cluster's workloads and configuration. Secrets are left out on purpose. */
export async function exportManifests(req: Request): Promise<{ yaml: string; count: number }> {
  const kc = getLiveConfig(req);
  if (!kc) {
    const refs = [
      ...k8sStore.getNamespaces().map((r) => ({ kind: "Namespace", name: r.name, namespace: "" })),
      ...k8sStore.getConfigMaps().map((r) => ({ kind: "ConfigMap", ...r })),
      ...k8sStore.getPersistentVolumeClaims().map((r) => ({ kind: "PersistentVolumeClaim", ...r })),
      ...k8sStore.getDeployments().map((r) => ({ kind: "Deployment", ...r })),
      ...k8sStore.getStatefulSets().map((r) => ({ kind: "StatefulSet", ...r })),
      ...k8sStore.getDaemonSets().map((r) => ({ kind: "DaemonSet", ...r })),
      ...k8sStore.getCronJobs().map((r) => ({ kind: "CronJob", ...r })),
      ...k8sStore.getServices().map((r) => ({ kind: "Service", ...r })),
      ...k8sStore.getIngresses().map((r) => ({ kind: "Ingress", ...r })),
    ];
    const documents = refs.flatMap((r) => k8sStore.getYaml(r.kind, r.name, r.namespace) ?? []);
    return { yaml: documents.join("---\n"), count: documents.length };
  }

  const api = k8s.KubernetesObjectApi.makeApiClient(kc);
  const kinds = [
    "Namespace",
    "ConfigMap",
    "PersistentVolumeClaim",
    "Deployment",
    "StatefulSet",
    "DaemonSet",
    "CronJob",
    "Service",
    "Ingress",
  ];
  const lists = await Promise.all(kinds.map((kind) => listOptional(api.list(API_VERSIONS[kind], kind))));
  const documents = lists.flatMap((items, i) =>
    items.map((item) => {
      // Drop what the API server fills in, so that the export can be applied to another cluster.
      const { status: _status, ...object } = item as k8s.KubernetesObject & { status?: unknown };
      const { name, namespace, labels, annotations } = item.metadata ?? {};
      return k8s.dumpYaml(
        {
          ...object,
          apiVersion: API_VERSIONS[kinds[i]],
          kind: kinds[i],
          metadata: { name, namespace, labels, annotations },
        },
        YAML_OPTIONS,
      );
    }),
  );
  return { yaml: documents.join("---\n"), count: documents.length };
}
