import { PassThrough } from "node:stream";

import * as k8s from "@kubernetes/client-node";
import { type NextRequest, NextResponse } from "next/server";

import { errorResponse, getLiveConfig, RequestError } from "@/lib/k8s-client";
import { k8sStore } from "@/lib/k8s-store";

const TIMEOUT_MS = 30_000;
const MAX_OUTPUT = 512 * 1024;

interface ExecRequest {
  podName?: string;
  namespace?: string;
  container?: string;
  command?: string;
}

function getExitCode(status: k8s.V1Status): number {
  if (status.status === "Success") return 0;
  const cause = status.details?.causes?.find((c) => c.reason === "ExitCode");
  return Number.parseInt(cause?.message ?? "", 10) || 1;
}

async function execInPod(kc: k8s.KubeConfig, namespace: string, podName: string, container: string, command: string) {
  const output = new PassThrough();
  let text = "";
  // Both streams write here so that the output keeps the order a terminal would show.
  output.on("data", (chunk: Buffer) => {
    if (text.length < MAX_OUTPUT) text += chunk.toString();
  });

  return new Promise<{ output: string; exitCode: number }>((resolve, reject) => {
    let socket: { close: () => void } | undefined;
    const finish = (exitCode: number, note = "") => {
      clearTimeout(timer);
      socket?.close();
      // Let output that arrived with the exit status reach the listener first.
      setImmediate(() => resolve({ output: text + note, exitCode }));
    };
    const timer = setTimeout(
      () => finish(124, `\nStopped waiting after ${TIMEOUT_MS / 1000}s. Commands that keep running are not supported.`),
      TIMEOUT_MS,
    );
    new k8s.Exec(kc)
      .exec(namespace, podName, container, ["/bin/sh", "-c", command], output, output, null, false, (status) => {
        const exitCode = getExitCode(status);
        finish(exitCode, exitCode !== 0 && !text ? (status.message ?? "") : "");
      })
      .then((ws) => {
        socket = ws;
        ws.addEventListener("close", () => finish(1));
      })
      .catch((error: unknown) => {
        clearTimeout(timer);
        const message = error instanceof Error ? error.message : (error as { message?: string })?.message;
        reject(new RequestError(message || "Could not open a shell in the container", 502));
      });
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as ExecRequest;
    const { podName, namespace, container, command } = body;
    if (!podName || !namespace || !command?.trim()) {
      throw new RequestError("podName, namespace and command are required");
    }
    const kc = getLiveConfig(request);
    if (!kc) return NextResponse.json(k8sStore.execCommand(podName, namespace, container, command));

    let target = container;
    if (!target) {
      const pod = await kc.makeApiClient(k8s.CoreV1Api).readNamespacedPod({ name: podName, namespace });
      target =
        pod.metadata?.annotations?.["kubectl.kubernetes.io/default-container"] ?? pod.spec?.containers[0]?.name ?? "";
    }
    return NextResponse.json(await execInPod(kc, namespace, podName, target, command));
  } catch (error) {
    return errorResponse(error);
  }
}
