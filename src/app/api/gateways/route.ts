import * as k8s from "@kubernetes/client-node";
import { type NextRequest, NextResponse } from "next/server";

import type { GatewayItem, HTTPRouteItem } from "@/lib/api-client";
import { errorResponse, getLiveConfig, getNamespaceParam, listOptional } from "@/lib/k8s-client";
import { toIso } from "@/lib/k8s-mappers";
import { k8sStore } from "@/lib/k8s-store";

interface Condition {
  type: string;
  status: string;
}

interface GatewayObject {
  metadata?: k8s.V1ObjectMeta;
  spec?: { gatewayClassName?: string; listeners?: { name: string; port: number; protocol: string }[] };
  status?: {
    addresses?: { value: string }[];
    conditions?: Condition[];
    listeners?: { name: string; attachedRoutes?: number }[];
  };
}

interface HTTPRouteObject {
  metadata?: k8s.V1ObjectMeta;
  spec?: {
    hostnames?: string[];
    parentRefs?: { name: string }[];
    rules?: {
      matches?: { path?: { type: string; value: string } }[];
      backendRefs?: { name: string; port?: number; weight?: number }[];
    }[];
  };
  status?: { parents?: { conditions?: Condition[] }[] };
}

const has = (conditions: Condition[] | undefined, type: string, status: string) =>
  conditions?.some((c) => c.type === type && c.status === status) ?? false;

function mapGateway({ metadata, spec, status }: GatewayObject): GatewayItem {
  const conditions = status?.conditions;
  return {
    name: metadata?.name ?? "",
    namespace: metadata?.namespace ?? "",
    gatewayClassName: spec?.gatewayClassName ?? "",
    listeners: (spec?.listeners ?? []).map(({ name, port, protocol }) => ({
      name,
      port,
      protocol,
      routesCount: status?.listeners?.find((l) => l.name === name)?.attachedRoutes ?? 0,
    })),
    addresses: status?.addresses?.map((a) => a.value) ?? [],
    status: has(conditions, "Programmed", "True")
      ? "Programmed"
      : has(conditions, "Accepted", "False")
        ? "Error"
        : has(conditions, "Accepted", "True")
          ? "Accepted"
          : "Pending",
    creationTimestamp: toIso(metadata?.creationTimestamp) ?? "",
  };
}

function mapRoute({ metadata, spec, status }: HTTPRouteObject): HTTPRouteItem {
  const parents = status?.parents ?? [];
  const isBroken = parents.some(
    (p) => has(p.conditions, "Accepted", "False") || has(p.conditions, "ResolvedRefs", "False"),
  );
  return {
    name: metadata?.name ?? "",
    namespace: metadata?.namespace ?? "",
    hostnames: spec?.hostnames ?? [],
    parentGateways: spec?.parentRefs?.map((p) => p.name) ?? [],
    rules: (spec?.rules ?? []).map((rule) => ({
      matches: rule.matches,
      backendRefs: (rule.backendRefs ?? []).map(({ name, port, weight }) => ({ name, port: port ?? 0, weight })),
    })),
    status: isBroken ? "Degraded" : parents.some((p) => has(p.conditions, "Accepted", "True")) ? "Accepted" : "Pending",
    creationTimestamp: toIso(metadata?.creationTimestamp) ?? "",
  };
}

export async function GET(request: NextRequest) {
  const wantsRoutes = request.nextUrl.searchParams.get("type") === "routes";
  const namespace = getNamespaceParam(request);
  try {
    const kc = getLiveConfig(request);
    if (!kc) {
      return NextResponse.json(wantsRoutes ? k8sStore.getHttpRoutes(namespace) : k8sStore.getGateways(namespace));
    }
    const api = kc.makeApiClient(k8s.CustomObjectsApi);
    const target = {
      group: "gateway.networking.k8s.io",
      version: "v1",
      plural: wantsRoutes ? "httproutes" : "gateways",
    };
    const items = await listOptional<GatewayObject | HTTPRouteObject>(
      namespace ? api.listNamespacedCustomObject({ ...target, namespace }) : api.listClusterCustomObject(target),
    );
    return NextResponse.json(
      wantsRoutes ? items.map((i) => mapRoute(i as HTTPRouteObject)) : items.map((i) => mapGateway(i as GatewayObject)),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
