import * as k8s from "@kubernetes/client-node";
import { type NextRequest, NextResponse } from "next/server";

import { getPodUsage, getStorage, listNodes, listPods } from "@/lib/cluster-data";
import { analyzeCosts, CLOUD_PRICING_PROFILES, type CloudProvider, type CostRecommendation } from "@/lib/finops";
import { drainNode } from "@/lib/k8s-actions";
import { errorResponse, getLiveConfig, RequestError, strategicMergePatch } from "@/lib/k8s-client";
import { deleteResource } from "@/lib/k8s-resources";
import { k8sStore } from "@/lib/k8s-store";

async function analyze(req: Request, provider: CloudProvider) {
  const [nodes, pods, usage] = await Promise.all([listNodes(req), listPods(req, undefined), getPodUsage(req)]);
  const storage = await getStorage(req, undefined, pods);
  return analyzeCosts(provider, {
    nodes,
    pods,
    usage,
    claims: storage.persistentVolumeClaims,
    volumes: storage.persistentVolumes,
  });
}

async function applyRecommendation(req: Request, recommendation: CostRecommendation): Promise<string> {
  const { resourceKind: kind, resourceName: name, namespace, patch, type } = recommendation;
  if (type === "ORPHANED_STORAGE") {
    await deleteResource(req, { kind, name, namespace });
    return `${kind} ${name} deleted`;
  }
  if (type === "NODE_CONSOLIDATION" || type === "IDLE_GPU") {
    return `${await drainNode(req, name)}. Remove the node from its node pool to stop paying for it.`;
  }
  if (!patch) throw new RequestError("This recommendation cannot be applied automatically");

  const kc = getLiveConfig(req);
  if (!kc) {
    const requests = { cpuRequest: patch.cpu, memoryRequest: patch.memory };
    if (!k8sStore.setResources(kind, name, namespace, requests))
      throw new RequestError(`${kind} ${name} not found`, 404);
  } else {
    const api = kc.makeApiClient(k8s.AppsV1Api);
    const containers = [{ name: patch.container, resources: { requests: { cpu: patch.cpu, memory: patch.memory } } }];
    const request = { name, namespace, body: { spec: { template: { spec: { containers } } } } };
    if (kind === "Deployment") await api.patchNamespacedDeployment(request, strategicMergePatch());
    else await api.patchNamespacedStatefulSet(request, strategicMergePatch());
  }
  return `${kind} ${name} now requests ${patch.cpu} CPU and ${patch.memory}. Its pods are being replaced.`;
}

export async function GET(request: NextRequest) {
  const provider = request.nextUrl.searchParams.get("provider") ?? "aws";
  try {
    if (!Object.hasOwn(CLOUD_PRICING_PROFILES, provider)) throw new RequestError(`Unknown provider: ${provider}`);
    return NextResponse.json(await analyze(request, provider as CloudProvider));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { action?: string; recommendationId?: string };
    if (body.action !== "apply-recommendation" || !body.recommendationId) {
      throw new RequestError("action and recommendationId are required");
    }
    // Work from a fresh analysis: the cluster may have changed since the page was loaded.
    const { recommendations } = await analyze(request, "aws");
    const recommendation = recommendations.find((r) => r.id === body.recommendationId);
    if (!recommendation) throw new RequestError("This recommendation no longer applies. Refresh the page.", 409);
    return NextResponse.json({ success: true, message: await applyRecommendation(request, recommendation) });
  } catch (error) {
    return errorResponse(error);
  }
}
