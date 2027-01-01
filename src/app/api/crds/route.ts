import * as k8s from "@kubernetes/client-node";
import { type NextRequest, NextResponse } from "next/server";

import type { CustomResourceDefinitionItem } from "@/lib/api-client";
import { getDemoCrds } from "@/lib/demo-crds";
import { errorResponse, getLiveConfig } from "@/lib/k8s-client";
import { toIso } from "@/lib/k8s-mappers";

const COUNT_CONCURRENCY = 20;

async function countInstances(api: k8s.CustomObjectsApi, crd: k8s.V1CustomResourceDefinition, version: string) {
  try {
    // One item is enough: the API server reports how many more there are.
    const list = (await api.listClusterCustomObject({
      group: crd.spec.group,
      version,
      plural: crd.spec.names.plural,
      limit: 1,
    })) as { items?: unknown[]; metadata?: { remainingItemCount?: number } };
    return (list.items?.length ?? 0) + (list.metadata?.remainingItemCount ?? 0);
  } catch {
    return undefined;
  }
}

export async function GET(request: NextRequest) {
  const kc = getLiveConfig(request);
  if (!kc) return NextResponse.json(getDemoCrds());
  try {
    const { items } = await kc.makeApiClient(k8s.ApiextensionsV1Api).listCustomResourceDefinition();
    const customObjects = kc.makeApiClient(k8s.CustomObjectsApi);
    const crds: CustomResourceDefinitionItem[] = [];
    for (let start = 0; start < items.length; start += COUNT_CONCURRENCY) {
      const batch = items.slice(start, start + COUNT_CONCURRENCY).map(async (crd) => {
        const { spec } = crd;
        const version = (spec.versions.find((v) => v.served && v.storage) ?? spec.versions.find((v) => v.served))?.name;
        return {
          name: crd.metadata?.name ?? "",
          group: spec.group,
          version: version ?? "-",
          kind: spec.names.kind,
          singularName: spec.names.singular ?? spec.names.kind.toLowerCase(),
          scope: spec.scope === "Namespaced" ? ("Namespaced" as const) : ("Cluster" as const),
          established: crd.status?.conditions?.some((c) => c.type === "Established" && c.status === "True") ?? false,
          categories: spec.names.categories ?? [],
          creationTimestamp: toIso(crd.metadata?.creationTimestamp) ?? "",
          instanceCount: version ? await countInstances(customObjects, crd, version) : undefined,
        };
      });
      crds.push(...(await Promise.all(batch)));
    }
    return NextResponse.json(crds);
  } catch (error) {
    return errorResponse(error);
  }
}
