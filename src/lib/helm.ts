// Helm releases: read from the cluster, changed through the helm CLI.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";

import * as k8s from "@kubernetes/client-node";

import { RequestError } from "./k8s-client";
import { toIso } from "./k8s-mappers";
import type { HelmChart, HelmRelease } from "./k8s-store";

const run = promisify(execFile);
const TIMEOUT_MS = 120_000;

interface ReleasePayload {
  name?: string;
  namespace?: string;
  version?: number;
  info?: { status?: string; last_deployed?: string; description?: string };
  chart?: { metadata?: { name?: string; version?: string; appVersion?: string } };
}

/** Helm stores a release as base64 of gzipped JSON; Kubernetes adds its own base64 on top. */
function decodeRelease(data: string): ReleasePayload {
  const payload = Buffer.from(Buffer.from(data, "base64").toString("utf8"), "base64");
  const json = payload[0] === 0x1f && payload[1] === 0x8b ? gunzipSync(payload) : payload;
  return JSON.parse(json.toString("utf8")) as ReleasePayload;
}

export async function listReleases(kc: k8s.KubeConfig, namespace?: string): Promise<HelmRelease[]> {
  const api = kc.makeApiClient(k8s.CoreV1Api);
  const labelSelector = "owner=helm";
  const { items } = namespace
    ? await api.listNamespacedSecret({ namespace, labelSelector })
    : await api.listSecretForAllNamespaces({ labelSelector });

  // One secret per revision: keep the newest of each release.
  const latest = new Map<string, k8s.V1Secret>();
  const revisionOf = (secret?: k8s.V1Secret) => Number(secret?.metadata?.labels?.version ?? 0);
  for (const secret of items) {
    const key = `${secret.metadata?.namespace}/${secret.metadata?.labels?.name}`;
    if (!latest.has(key) || revisionOf(secret) > revisionOf(latest.get(key))) latest.set(key, secret);
  }
  return [...latest.values()].flatMap((secret) => {
    if (!secret.data?.release) return [];
    const release = decodeRelease(secret.data.release);
    const chart = release.chart?.metadata;
    return {
      name: release.name ?? secret.metadata?.labels?.name ?? "",
      namespace: release.namespace ?? secret.metadata?.namespace ?? "",
      revision: release.version ?? revisionOf(secret),
      updated: toIso(release.info?.last_deployed) ?? toIso(secret.metadata?.creationTimestamp) ?? "",
      status: release.info?.status ?? secret.metadata?.labels?.status ?? "unknown",
      chart: `${chart?.name ?? "unknown"}-${chart?.version ?? "0"}`,
      appVersion: chart?.appVersion ?? "",
      description: release.info?.description ?? "",
    };
  });
}

async function helm(kc: k8s.KubeConfig, args: string[]): Promise<void> {
  const context = kc.getCurrentContext();
  // Inside a pod helm finds the service account by itself, and there is no such named context.
  const full = context === "inClusterContext" ? args : [...args, "--kube-context", context];
  try {
    await run("helm", full, { timeout: TIMEOUT_MS, windowsHide: true });
  } catch (error) {
    const { code, stderr, killed } = error as { code?: string | number; stderr?: string; killed?: boolean };
    if (code === "ENOENT") {
      throw new RequestError(
        `The helm CLI is not installed where the dashboard runs. Run this yourself: helm ${full.join(" ")}`,
        501,
      );
    }
    if (killed) throw new RequestError(`helm did not finish within ${TIMEOUT_MS / 1000} seconds`, 504);
    throw new RequestError(stderr?.trim().replace(/^Error: /, "") || "helm failed", 502);
  }
}

export const installRelease = (kc: k8s.KubeConfig, chart: HelmChart, release: string, namespace: string) =>
  helm(kc, [
    "install",
    release,
    chart.name,
    "--repo",
    chart.repository,
    "--version",
    chart.version,
    "--namespace",
    namespace,
    "--create-namespace",
  ]);

export const rollbackRelease = (kc: k8s.KubeConfig, release: string, namespace: string, revision: number) =>
  helm(kc, ["rollback", release, String(revision), "--namespace", namespace]);

export const uninstallRelease = (kc: k8s.KubeConfig, release: string, namespace: string) =>
  helm(kc, ["uninstall", release, "--namespace", namespace]);
