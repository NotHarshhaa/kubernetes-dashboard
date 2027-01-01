import { type NextRequest, NextResponse } from "next/server";

import type { AiClusterData, AiWorkloadItem } from "@/lib/api-client";
import { getRequests, listNodes, listPods } from "@/lib/cluster-data";
import { errorResponse } from "@/lib/k8s-client";
import type { Pod } from "@/lib/k8s-store";

const FRAMEWORKS: { pattern: RegExp; name: string; taskType: string }[] = [
  { pattern: /vllm/, name: "vLLM", taskType: "LLM Inference" },
  { pattern: /ollama/, name: "Ollama", taskType: "LLM Inference" },
  { pattern: /text-generation-inference/, name: "HuggingFace TGI", taskType: "LLM Inference" },
  { pattern: /text-embeddings-inference/, name: "HuggingFace TEI", taskType: "Embedding" },
  { pattern: /sglang/, name: "SGLang", taskType: "LLM Inference" },
  { pattern: /triton/, name: "NVIDIA Triton", taskType: "Model Inference" },
  { pattern: /(^|\/)ray(-ml|-llm)?[:@]|rayproject/, name: "Ray", taskType: "Distributed Compute" },
  { pattern: /pytorch/, name: "PyTorch", taskType: "Training" },
  { pattern: /tensorflow/, name: "TensorFlow", taskType: "Training" },
];

const getFramework = (pod: Pod) =>
  FRAMEWORKS.find((f) => pod.containers?.some((c) => f.pattern.test(c.image.toLowerCase())));

const usesGpu = (pod: Pod) => pod.containers?.some((c) => (c.resources?.gpus ?? 0) > 0) ?? false;

function toWorkload(pods: Pod[]): AiWorkloadItem {
  const [first] = pods;
  const { kind, name } = first.owner ?? { kind: "Pod", name: first.name };
  const framework = getFramework(first);
  const taskType = framework?.taskType ?? "GPU Workload";
  const ready = pods.filter((p) => p.containers?.every((c) => c.ready)).length;
  const isActive = pods.some((p) => p.status === "Running");
  const isStarting = pods.some((p) => ["Pending", "ContainerCreating", "PodInitializing"].includes(p.status));
  return {
    id: `${first.namespace}/${kind}/${name}`,
    name,
    kind,
    namespace: first.namespace,
    framework: framework?.name ?? "Custom",
    modelName: first.labels?.["ai.model"] ?? first.containers?.find((c) => c.model)?.model,
    taskType,
    replicas: pods.length,
    readyReplicas: ready,
    gpusAllocated: getRequests(pods.filter((p) => p.node)).gpus,
    status: isActive ? (taskType === "Training" ? "Training" : "Serving") : isStarting ? "Pending" : "Failed",
    nodeNames: [...new Set(pods.map((p) => p.node).filter(Boolean))],
    creationTimestamp: pods.map((p) => p.createdAt).sort()[0],
  };
}

export async function GET(request: NextRequest) {
  try {
    const [nodes, pods] = await Promise.all([listNodes(request), listPods(request, undefined)]);
    const cards = nodes
      .filter((n) => n.gpu)
      .map((node) => ({
        model: node.gpu?.model ?? "GPU",
        count: node.gpu?.count ?? 0,
        vramPerCardGb: node.gpu?.memoryGb,
        nodeName: node.name,
        allocatedGpus: getRequests(pods.filter((p) => p.node === node.name)).gpus,
      }));
    const total = cards.reduce((sum, c) => sum + c.count, 0);
    const allocated = cards.reduce((sum, c) => sum + c.allocatedGpus, 0);

    const groups = new Map<string, Pod[]>();
    for (const pod of pods) {
      if (pod.phase === "Succeeded" || (!usesGpu(pod) && !getFramework(pod))) continue;
      const key = `${pod.namespace}/${pod.owner?.kind ?? "Pod"}/${pod.owner?.name ?? pod.name}`;
      groups.set(key, [...(groups.get(key) ?? []), pod]);
    }
    return NextResponse.json<AiClusterData>({
      inventory: {
        totalGpus: total,
        allocatedGpus: allocated,
        freeGpus: Math.max(0, total - allocated),
        totalVramGb: cards.every((c) => c.vramPerCardGb !== undefined)
          ? cards.reduce((sum, c) => sum + c.count * (c.vramPerCardGb ?? 0), 0)
          : undefined,
        allocationPct: total > 0 ? Math.round((allocated / total) * 100) : 0,
      },
      cards,
      workloads: [...groups.values()].map(toWorkload).sort((a, b) => b.gpusAllocated - a.gpusAllocated),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
