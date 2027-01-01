import * as k8s from "@kubernetes/client-node";
import { NextResponse } from "next/server";

export interface ClusterContextInfo {
  name: string;
  cluster: string;
  user: string;
  namespace?: string;
  isCurrent: boolean;
}

export const DEMO_CONTEXT = "demo-cluster";

// Searches the entries because the build evaluates process.env.NEXT_PUBLIC_* itself, even through an alias or a
// function, and then removes the branch. Containers set this flag when they start.
function isDemoForced(): boolean {
  return Object.entries(process.env).some(([name, value]) => name === "NEXT_PUBLIC_DEMO_MODE" && value === "true");
}

// The server client-node falls back to when it finds no configuration at all.
const PLACEHOLDER_SERVER = "http://localhost:8080";

function loadKubeConfig(): { kc: k8s.KubeConfig; isAvailable: boolean; error?: string } {
  const kc = new k8s.KubeConfig();
  try {
    kc.loadFromDefault();
  } catch (err) {
    return { kc, isAvailable: false, error: err instanceof Error ? err.message : "No kubeconfig found" };
  }
  const clusters = kc.getClusters();
  const isPlaceholder = clusters.length === 1 && clusters[0].server === PLACEHOLDER_SERVER;
  if (clusters.length === 0 || isPlaceholder) {
    return { kc, isAvailable: false, error: "No kubeconfig found" };
  }
  return { kc, isAvailable: true };
}

function getRequestedContext(req: Request): string | undefined {
  const header = req.headers.get("x-k8s-context");
  if (header) return header;
  const match = req.headers.get("cookie")?.match(/(?:^|;\s*)k8s-context=([^;]+)/);
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return undefined;
  }
}

export function getKubeConfig(req?: Request): {
  kc: k8s.KubeConfig;
  isAvailable: boolean;
  currentContext: string;
  error?: string;
} {
  const { kc, isAvailable, error } = loadKubeConfig();
  const requested = isAvailable && req ? getRequestedContext(req) : undefined;
  if (requested && kc.getContexts().some((c) => c.name === requested)) {
    kc.setCurrentContext(requested);
  }
  return { kc, isAvailable, currentContext: isAvailable ? (kc.getCurrentContext() ?? "") : "", error };
}

/**
 * Returns the kubeconfig for the request's context, or null when the dashboard runs on demo data.
 * Demo data is used only when it is switched on or when there is no kubeconfig at all: a cluster that
 * is configured but failing must surface its error instead of showing sample resources.
 */
export function getLiveConfig(req: Request): k8s.KubeConfig | null {
  if (isDemoForced()) return null;
  const { kc, isAvailable } = getKubeConfig(req);
  return isAvailable ? kc : null;
}

/** True when the dashboard shows its built-in sample data. */
export function isDemoMode(): boolean {
  return isDemoForced() || !loadKubeConfig().isAvailable;
}

export function getAvailableContexts(): ClusterContextInfo[] {
  if (isDemoMode()) {
    return [
      { name: DEMO_CONTEXT, cluster: "built-in sample data", user: "demo", namespace: "default", isCurrent: true },
    ];
  }
  const { kc } = loadKubeConfig();
  const current = kc.getCurrentContext();
  return kc.getContexts().map((c) => ({
    name: c.name,
    cluster: c.cluster,
    user: c.user,
    namespace: c.namespace ?? "default",
    isCurrent: c.name === current,
  }));
}

/** An error whose message is safe and useful to show to the person using the dashboard. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export function getErrorCode(error: unknown): number | undefined {
  return error instanceof k8s.ApiException ? error.code : undefined;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof k8s.ApiException) {
    let body: unknown = error.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return body ? String(body).slice(0, 300) : `Kubernetes API returned HTTP ${error.code}`;
      }
    }
    const message = (body as { message?: string } | undefined)?.message;
    return message || `Kubernetes API returned HTTP ${error.code}`;
  }
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ECONNREFUSED" || code === "ENOTFOUND" || code === "ETIMEDOUT" || code === "ECONNRESET") {
      return `Cannot reach the Kubernetes API server (${code}). Check that the cluster is running and the selected context is correct.`;
    }
    // client-node's wording when the kubeconfig has no current-context.
    if (error.message === "No active cluster!") {
      return "No cluster is selected in the kubeconfig. Choose one from the cluster menu at the top of the page.";
    }
    return error.message;
  }
  return "Unexpected error";
}

export function errorResponse(error: unknown): NextResponse {
  const message = getErrorMessage(error);
  if (error instanceof RequestError) {
    return NextResponse.json({ success: false, error: message, message }, { status: error.status });
  }
  const code = getErrorCode(error);
  if (!code) console.error("Kubernetes request failed:", message);
  // Anything that is not an API server answer is a connection or credential problem upstream.
  const status = code && code >= 400 && code < 600 ? code : 502;
  return NextResponse.json({ success: false, error: message, message }, { status });
}

/** Lists an optional API (CRD or addon). A cluster that does not serve it has no items. */
export async function listOptional<T>(request: Promise<{ items?: T[] }>): Promise<T[]> {
  try {
    return (await request).items ?? [];
  } catch (error) {
    if (getErrorCode(error) === 404) return [];
    throw error;
  }
}

export const mergePatch = () => k8s.setHeaderOptions("Content-Type", k8s.PatchStrategy.MergePatch);
export const strategicMergePatch = () => k8s.setHeaderOptions("Content-Type", k8s.PatchStrategy.StrategicMergePatch);

/** Namespace filter of a list request; undefined means every namespace. */
export function getNamespaceParam(req: Request): string | undefined {
  const namespace = new URL(req.url).searchParams.get("namespace");
  return namespace && namespace !== "all" ? namespace : undefined;
}
