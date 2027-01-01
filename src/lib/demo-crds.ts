// Demo custom resource definitions.

import type { CustomResourceDefinitionItem } from "./api-client";

type Row = [name: string, kind: string, version: string, scope: "Namespaced" | "Cluster", days: number, count: number];

const ROWS: Row[] = [
  ["certificates.cert-manager.io", "Certificate", "v1", "Namespaced", 24, 14],
  ["issuers.cert-manager.io", "Issuer", "v1", "Namespaced", 24, 4],
  ["virtualservices.networking.istio.io", "VirtualService", "v1beta1", "Namespaced", 18, 8],
  ["destinationrules.networking.istio.io", "DestinationRule", "v1beta1", "Namespaced", 18, 6],
  ["servicemonitors.monitoring.coreos.com", "ServiceMonitor", "v1", "Namespaced", 30, 22],
  ["prometheuses.monitoring.coreos.com", "Prometheus", "v1", "Namespaced", 30, 2],
  ["nodepools.karpenter.sh", "NodePool", "v1", "Cluster", 12, 3],
  ["clusterpolicies.kyverno.io", "ClusterPolicy", "v1", "Cluster", 40, 19],
  ["sealedsecrets.bitnami.com", "SealedSecret", "v1alpha1", "Namespaced", 15, 11],
];

export const getDemoCrds = (): CustomResourceDefinitionItem[] =>
  ROWS.map(([name, kind, version, scope, days, instanceCount]) => {
    const group = name.slice(name.indexOf(".") + 1);
    return {
      name,
      group,
      version,
      kind,
      singularName: kind.toLowerCase(),
      scope,
      established: true,
      categories: [group.split(".")[0]],
      creationTimestamp: new Date(Date.now() - days * 86400000).toISOString(),
      instanceCount,
    };
  });
