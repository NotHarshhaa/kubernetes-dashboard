// Configuration checks based on the CIS Kubernetes Benchmark and the Pod Security Standards.

import * as k8s from "@kubernetes/client-node";

import { listIngresses, listNamespaces, listPods, listServices } from "./cluster-data";
import { getLiveConfig } from "./k8s-client";
import type { Ingress, Pod, PodContainer, SecurityFinding, SecurityReport, Service } from "./k8s-store";

interface ScanInput {
  pods: Pod[];
  services: Service[];
  ingresses: Ingress[];
  namespaces: string[];
  /** Namespaces covered by at least one NetworkPolicy. */
  isolatedNamespaces: Set<string>;
  clusterAdminBindings: { name: string; subjects: string[] }[];
}

const SYSTEM_NAMESPACES = new Set(["kube-system", "kube-public", "kube-node-lease"]);
const SEVERITY_ORDER = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const;
const SEVERITY_WEIGHT = { CRITICAL: 10, HIGH: 5, MEDIUM: 3, LOW: 1 } as const;

type Category = SecurityFinding["category"];
type Check = Omit<SecurityFinding, "id" | "resourceKind" | "resourceName" | "namespace">;

const CONTAINER_CHECKS: (Check & { fails: (container: PodContainer) => boolean })[] = [
  {
    category: "Workload",
    severity: "CRITICAL",
    title: "Container runs in privileged mode",
    remediation: "Set securityContext.privileged to false and add only the capabilities the container needs",
    impact: "A privileged container has the same access to the node as root on the host.",
    fails: (c) => c.security?.privileged === true,
  },
  {
    category: "Workload",
    severity: "HIGH",
    title: "Container has no memory limit",
    remediation: "Set resources.limits.memory in the container spec",
    impact: "A leak can exhaust the node's memory and get neighbouring pods killed.",
    fails: (c) => !c.resources?.memoryLimit,
  },
  {
    category: "Workload",
    severity: "MEDIUM",
    title: "Container may run as root",
    remediation: "Set securityContext.runAsNonRoot to true",
    impact: "A compromised root process has far more room to attack the node.",
    fails: (c) => c.security?.runAsNonRoot !== true,
  },
  {
    category: "Workload",
    severity: "MEDIUM",
    title: "Privilege escalation is allowed",
    remediation: "Set securityContext.allowPrivilegeEscalation to false",
    impact: "Processes can gain more privileges than their parent, for example through setuid binaries.",
    fails: (c) => c.security?.allowPrivilegeEscalation !== false,
  },
  {
    category: "Configuration",
    severity: "LOW",
    title: "Container has no resource requests",
    remediation: "Set resources.requests.cpu and resources.requests.memory",
    impact: "The scheduler cannot place the pod sensibly, and it is evicted first under pressure.",
    fails: (c) => !c.resources?.cpuRequest || !c.resources.memoryRequest,
  },
  {
    category: "Configuration",
    severity: "LOW",
    title: "Image is not pinned to a version",
    remediation: "Use a fixed version tag or a digest instead of latest",
    impact: "The same manifest can start different code after a restart.",
    fails: (c) => {
      const image = c.image.split("/").pop() ?? "";
      return !image.includes("@") && (!image.includes(":") || image.endsWith(":latest"));
    },
  },
];

const getGrade = (score: number): SecurityReport["grade"] =>
  score >= 95 ? "A+" : score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";

export function scan(input: ScanInput): SecurityReport {
  const findings: SecurityFinding[] = [];
  const totals: Record<Category, { passed: number; failed: number; weight: number; lost: number }> = {
    Workload: { passed: 0, failed: 0, weight: 0, lost: 0 },
    Network: { passed: 0, failed: 0, weight: 0, lost: 0 },
    RBAC: { passed: 0, failed: 0, weight: 0, lost: 0 },
    Configuration: { passed: 0, failed: 0, weight: 0, lost: 0 },
  };
  const check = (failed: boolean, rule: Check, resourceKind: string, resourceName: string, namespace: string) => {
    const total = totals[rule.category];
    const weight = SEVERITY_WEIGHT[rule.severity];
    total.weight += weight;
    if (!failed) {
      total.passed += 1;
      return;
    }
    total.failed += 1;
    total.lost += weight;
    const { category, severity, title, remediation, impact } = rule;
    const id = `${title}/${resourceKind}/${namespace}/${resourceName}`;
    findings.push({ id, category, severity, title, remediation, impact, resourceKind, resourceName, namespace });
  };

  // Pods of one controller share a template, so check each controller once.
  const workloads = new Map<string, { kind: string; name: string; pod: Pod }>();
  for (const pod of input.pods) {
    const { kind, name } = pod.owner ?? { kind: "Pod", name: pod.name };
    workloads.set(`${pod.namespace}/${kind}/${name}`, { kind, name, pod });
  }
  for (const { kind, name, pod } of workloads.values()) {
    for (const rule of CONTAINER_CHECKS) {
      check((pod.containers ?? []).some(rule.fails), rule, kind, name, pod.namespace);
    }
    check(
      pod.hostNetwork === true,
      {
        category: "Network",
        severity: "HIGH",
        title: "Pod uses the host network",
        remediation: "Remove hostNetwork unless the workload is a network plugin or node agent",
        impact: "The pod bypasses NetworkPolicies and can reach services bound to the node's loopback.",
      },
      kind,
      name,
      pod.namespace,
    );
  }

  for (const ingress of input.ingresses) {
    check(
      !ingress.tls,
      {
        category: "Network",
        severity: "MEDIUM",
        title: "Ingress does not terminate TLS",
        remediation: "Add a certificate under spec.tls",
        impact: "Traffic, including credentials and cookies, travels in plain text.",
      },
      "Ingress",
      ingress.name,
      ingress.namespace,
    );
  }
  for (const service of input.services) {
    check(
      service.type === "NodePort",
      {
        category: "Network",
        severity: "LOW",
        title: "Service is exposed on every node",
        remediation: "Use ClusterIP with an Ingress or Gateway unless node access is intended",
        impact: "Anyone who can reach a node can reach the service.",
      },
      "Service",
      service.name,
      service.namespace,
    );
  }
  const usedNamespaces = new Set(input.pods.map((p) => p.namespace));
  for (const namespace of input.namespaces) {
    if (SYSTEM_NAMESPACES.has(namespace) || !usedNamespaces.has(namespace)) continue;
    check(
      !input.isolatedNamespaces.has(namespace),
      {
        category: "Network",
        severity: "MEDIUM",
        title: "Namespace has no NetworkPolicy",
        remediation: "Add a default-deny NetworkPolicy, then allow the traffic the workloads need",
        impact: "Every pod in the cluster can connect to every pod in this namespace.",
      },
      "Namespace",
      namespace,
      namespace,
    );
  }
  for (const binding of input.clusterAdminBindings) {
    check(
      binding.subjects.some((s) => s !== "Group system:masters"),
      {
        category: "RBAC",
        severity: "HIGH",
        title: "cluster-admin is granted outside system:masters",
        remediation: `Bind ${binding.subjects.join(", ") || "the subjects"} to a role with only the permissions needed`,
        impact: "These subjects can read every secret and change everything in the cluster.",
      },
      "ClusterRoleBinding",
      binding.name,
      "",
    );
  }

  const all = Object.values(totals);
  const sum = (key: "passed" | "failed" | "weight" | "lost") => all.reduce((total, t) => total + t[key], 0);
  const score = (weight: number, lost: number) => (weight === 0 ? 100 : Math.round(((weight - lost) / weight) * 100));
  const overallScore = score(sum("weight"), sum("lost"));
  return {
    overallScore,
    grade: getGrade(overallScore),
    scannedResources:
      workloads.size + input.ingresses.length + input.services.length + input.clusterAdminBindings.length,
    passedChecks: sum("passed"),
    failedChecks: sum("failed"),
    findings: findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]),
    categoryScores: {
      workload: score(totals.Workload.weight, totals.Workload.lost),
      network: score(totals.Network.weight, totals.Network.lost),
      rbac: score(totals.RBAC.weight, totals.RBAC.lost),
      config: score(totals.Configuration.weight, totals.Configuration.lost),
    },
  };
}

export async function runSecurityScan(req: Request): Promise<SecurityReport> {
  const [pods, services, ingresses, namespaces] = await Promise.all([
    listPods(req, undefined),
    listServices(req, undefined),
    listIngresses(req, undefined),
    listNamespaces(req),
  ]);
  const names = namespaces.map((n) => n.name);
  const kc = getLiveConfig(req);
  if (!kc) {
    return scan({
      pods,
      services,
      ingresses,
      namespaces: names,
      isolatedNamespaces: new Set(["production"]),
      clusterAdminBindings: [
        { name: "cluster-admin", subjects: ["Group system:masters"] },
        { name: "ci-deployer-admin", subjects: ["ServiceAccount staging/ci-deployer"] },
      ],
    });
  }
  const [policies, bindings] = await Promise.all([
    kc.makeApiClient(k8s.NetworkingV1Api).listNetworkPolicyForAllNamespaces(),
    kc.makeApiClient(k8s.RbacAuthorizationV1Api).listClusterRoleBinding(),
  ]);
  return scan({
    pods,
    services,
    ingresses,
    namespaces: names,
    isolatedNamespaces: new Set(policies.items.flatMap((p) => p.metadata?.namespace ?? [])),
    clusterAdminBindings: bindings.items
      .filter((b) => b.roleRef.name === "cluster-admin")
      .map((b) => ({
        name: b.metadata?.name ?? "",
        subjects: (b.subjects ?? []).map((s) => `${s.kind} ${s.namespace ? `${s.namespace}/` : ""}${s.name}`),
      })),
  });
}
