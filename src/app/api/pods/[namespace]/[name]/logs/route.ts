import * as k8s from "@kubernetes/client-node";
import { type NextRequest, NextResponse } from "next/server";

import { errorResponse, getLiveConfig, RequestError } from "@/lib/k8s-client";
import { k8sStore } from "@/lib/k8s-store";

const MAX_TAIL_LINES = 5000;

export async function GET(request: NextRequest, { params }: { params: Promise<{ namespace: string; name: string }> }) {
  const { namespace, name } = await params;
  const { searchParams } = request.nextUrl;
  const container = searchParams.get("container") || undefined;
  const previous = searchParams.get("previous") === "true";
  const requestedLines = Number.parseInt(searchParams.get("tailLines") ?? "", 10);
  const tailLines = Math.min(MAX_TAIL_LINES, requestedLines > 0 ? requestedLines : 250);

  try {
    const kc = getLiveConfig(request);
    if (!kc) {
      const logs = k8sStore.getPodLogs(name, namespace, container, previous);
      if (logs === null) throw new RequestError(`Pod "${name}" not found`, 404);
      return NextResponse.json({ logs: logs.split("\n").slice(-tailLines).join("\n") });
    }
    const logs = await kc
      .makeApiClient(k8s.CoreV1Api)
      .readNamespacedPodLog({ name, namespace, container, previous, tailLines, timestamps: true });
    return NextResponse.json({ logs: typeof logs === "string" ? logs : "" });
  } catch (error) {
    return errorResponse(error);
  }
}
