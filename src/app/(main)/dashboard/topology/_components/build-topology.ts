import type { DaemonSet, Deployment, Ingress, Job, Node, Pod, Service, StatefulSet } from "@/lib/api-client";

export type TopologyKind = "Ingress" | "Service" | "Workload" | "Pod" | "Node";
export type TopologyStatus = "healthy" | "warning" | "error";

export interface TopologyNode {
  id: string;
  kind: TopologyKind;
  /** Kubernetes kind, which for workloads is more specific than the layer. */
  resourceKind: string;
  name: string;
  namespace: string;
  status: TopologyStatus;
  detail: string;
  targetIds: string[];
}

interface ClusterResources {
  ingresses: Ingress[];
  services: Service[];
  deployments: Deployment[];
  statefulSets: StatefulSet[];
  daemonSets: DaemonSet[];
  jobs: Job[];
  pods: Pod[];
  nodes: Node[];
}

const idOf = (kind: string, namespace: string, name: string) => `${kind}/${namespace}/${name}`;
const unique = (ids: string[]) => [...new Set(ids)];

function replicaStatus(ready: number, desired: number): TopologyStatus {
  if (ready >= desired) return "healthy";
  return ready === 0 ? "error" : "warning";
}

function podStatus(pod: Pod): TopologyStatus {
  if (pod.phase === "Succeeded") return "healthy";
  if (pod.status === "Running") {
    const [ready, total] = pod.ready.split("/");
    return ready === total ? "healthy" : "warning";
  }
  return pod.status === "Pending" || pod.status === "ContainerCreating" ? "warning" : "error";
}

/** Links resources the way Kubernetes does: services by selector, workloads by ownership, pods by node. */
export function buildTopology(resources: ClusterResources): TopologyNode[] {
  const { ingresses, services, deployments, statefulSets, daemonSets, jobs, pods, nodes } = resources;

  const workloads = [
    ...deployments.map((w) => ({ kind: "Deployment", ready: w.readyReplicas, desired: w.replicas, ...w })),
    ...statefulSets.map((w) => ({ kind: "StatefulSet", ready: w.readyReplicas, desired: w.replicas, ...w })),
    ...daemonSets.map((w) => ({ kind: "DaemonSet", ready: w.numberReady, desired: w.desiredNumberScheduled, ...w })),
  ].map((w) => ({
    kind: w.kind,
    name: w.name,
    namespace: w.namespace,
    status: replicaStatus(w.ready, w.desired),
    detail: `${w.ready} of ${w.desired} replicas ready. Image: ${w.images[0] ?? "-"}`,
  }));
  const jobWorkloads = jobs.map((job) => ({
    kind: "Job",
    name: job.name,
    namespace: job.namespace,
    status: job.status === "Failed" ? ("error" as const) : ("healthy" as const),
    detail: `${job.status}, ${job.succeeded} of ${job.completions} completions`,
  }));
  const allWorkloads = [...workloads, ...jobWorkloads];
  const workloadIds = new Set(allWorkloads.map((w) => idOf(w.kind, w.namespace, w.name)));

  const podId = (pod: Pod) => idOf("Pod", pod.namespace, pod.name);
  const ownerId = (pod: Pod) => (pod.owner ? idOf(pod.owner.kind, pod.namespace, pod.owner.name) : undefined);

  return [
    ...ingresses.map((ingress): TopologyNode => {
      const backends = unique(ingress.paths.map((path) => path.backend));
      const missing = backends.filter(
        (name) => !services.some((s) => s.namespace === ingress.namespace && s.name === name),
      );
      return {
        id: idOf("Ingress", ingress.namespace, ingress.name),
        kind: "Ingress",
        resourceKind: "Ingress",
        name: ingress.name,
        namespace: ingress.namespace,
        status: missing.length > 0 ? "error" : "healthy",
        detail:
          missing.length > 0
            ? `Points to missing services: ${missing.join(", ")}`
            : `Hosts: ${ingress.hosts.join(", ") || "any"}`,
        targetIds: backends.map((name) => idOf("Service", ingress.namespace, name)),
      };
    }),

    ...services.map((service): TopologyNode => {
      const selector = Object.entries(service.selector ?? {});
      const selected =
        selector.length === 0
          ? []
          : pods.filter(
              (pod) =>
                pod.namespace === service.namespace && selector.every(([key, value]) => pod.labels?.[key] === value),
            );
      const hasNoPods = selector.length > 0 && selected.length === 0;
      return {
        id: idOf("Service", service.namespace, service.name),
        kind: "Service",
        resourceKind: "Service",
        name: service.name,
        namespace: service.namespace,
        status: hasNoPods ? "warning" : "healthy",
        detail: hasNoPods
          ? "Its selector matches no pods"
          : `${service.type}${service.ports ? `, ports ${service.ports}` : ""}`,
        // Pods without a listed workload are linked directly.
        targetIds: unique(
          selected.map((pod) => {
            const owner = ownerId(pod);
            return owner && workloadIds.has(owner) ? owner : podId(pod);
          }),
        ),
      };
    }),

    ...allWorkloads.map((workload): TopologyNode => {
      const id = idOf(workload.kind, workload.namespace, workload.name);
      return {
        ...workload,
        id,
        kind: "Workload",
        resourceKind: workload.kind,
        targetIds: pods.filter((pod) => ownerId(pod) === id).map(podId),
      };
    }),

    ...pods.map(
      (pod): TopologyNode => ({
        id: podId(pod),
        kind: "Pod",
        resourceKind: "Pod",
        name: pod.name,
        namespace: pod.namespace,
        status: podStatus(pod),
        detail: `${pod.status}, ${pod.ready} containers ready${pod.ip ? `. IP: ${pod.ip}` : ""}`,
        targetIds: pod.node ? [idOf("Node", "", pod.node)] : [],
      }),
    ),

    ...nodes.map(
      (node): TopologyNode => ({
        id: idOf("Node", "", node.name),
        kind: "Node",
        resourceKind: "Node",
        name: node.name,
        namespace: "",
        status: node.status === "Ready" ? "healthy" : node.status === "NotReady" ? "error" : "warning",
        detail: `${node.status}. ${node.cpuCapacity} CPU, ${node.memoryCapacity} memory, ${node.osImage}`,
        targetIds: [],
      }),
    ),
  ];
}

/** Ids of everything upstream and downstream of a resource, itself included. */
export function findConnected(nodes: TopologyNode[], startId: string): Set<string> {
  const targets = new Map(nodes.map((node) => [node.id, node.targetIds]));
  const sources = new Map<string, string[]>();
  for (const node of nodes) {
    for (const target of node.targetIds) sources.set(target, [...(sources.get(target) ?? []), node.id]);
  }

  const connected = new Set([startId]);
  for (const links of [targets, sources]) {
    const queue = [startId];
    const visited = new Set(queue);
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      connected.add(id);
      for (const next of links.get(id) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return connected;
}
