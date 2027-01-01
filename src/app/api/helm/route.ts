import { type NextRequest, NextResponse } from "next/server";

import { installRelease, listReleases, rollbackRelease, uninstallRelease } from "@/lib/helm";
import { errorResponse, getLiveConfig, getNamespaceParam, RequestError } from "@/lib/k8s-client";
import { isDnsLabel } from "@/lib/k8s-format";
import { k8sStore } from "@/lib/k8s-store";

const MAX_RELEASE_NAME = 53;

interface HelmRequest {
  action?: "install" | "rollback" | "uninstall";
  chartName?: string;
  releaseName?: string;
  namespace?: string;
  revision?: number;
}

export async function GET(request: NextRequest) {
  const wantsCharts = request.nextUrl.searchParams.get("action") === "charts";
  const namespace = getNamespaceParam(request);
  try {
    const kc = getLiveConfig(request);
    if (!kc) {
      return NextResponse.json(wantsCharts ? k8sStore.getHelmCharts() : k8sStore.getHelmReleases(namespace));
    }
    const releases = await listReleases(kc, wantsCharts ? undefined : namespace);
    if (!wantsCharts) return NextResponse.json(releases);
    return NextResponse.json(
      k8sStore.getHelmCharts().map((chart) => ({
        ...chart,
        installed: releases.some((r) => r.chart === `${chart.name}-${chart.version}`),
      })),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as HelmRequest;
    const { action, chartName, releaseName = "", namespace = "", revision } = body;
    // These become helm arguments, so nothing that could read as a flag may pass.
    if (!isDnsLabel(releaseName) || releaseName.length > MAX_RELEASE_NAME) {
      throw new RequestError(
        `Release names use lowercase letters, numbers and dashes, up to ${MAX_RELEASE_NAME} characters`,
      );
    }
    if (!isDnsLabel(namespace)) throw new RequestError("A valid namespace is required");
    const kc = getLiveConfig(request);

    if (action === "install") {
      const chart = k8sStore.getHelmCharts().find((c) => c.name === chartName);
      if (!chart) throw new RequestError(`Chart "${chartName}" is not in the catalog`, 404);
      if (kc) await installRelease(kc, chart, releaseName, namespace);
      else if (!k8sStore.installHelmChart(chart.name, releaseName, namespace)) {
        throw new RequestError(`Release "${releaseName}" already exists in ${namespace}`, 409);
      }
      return NextResponse.json({ success: true, message: `${chart.name} installed as ${releaseName}` });
    }
    if (action === "rollback") {
      if (!Number.isInteger(revision) || !revision || revision < 1) throw new RequestError("A revision is required");
      if (kc) await rollbackRelease(kc, releaseName, namespace, revision);
      else if (!k8sStore.rollbackHelmRelease(releaseName, namespace, revision)) {
        throw new RequestError(`Release "${releaseName}" has no earlier revision ${revision}`, 404);
      }
      return NextResponse.json({ success: true, message: `${releaseName} rolled back to revision ${revision}` });
    }
    if (action === "uninstall") {
      if (kc) await uninstallRelease(kc, releaseName, namespace);
      else if (!k8sStore.uninstallHelmRelease(releaseName, namespace)) {
        throw new RequestError(`Release "${releaseName}" not found`, 404);
      }
      return NextResponse.json({ success: true, message: `${releaseName} uninstalled` });
    }
    throw new RequestError("Unknown Helm action");
  } catch (error) {
    return errorResponse(error);
  }
}
