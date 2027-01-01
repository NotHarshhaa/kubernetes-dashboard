import { type NextRequest, NextResponse } from "next/server";

import { buildGitOpsData, type GitOpsEngine } from "@/lib/gitops";
import { readGitOps, syncApp, toggleSuspend } from "@/lib/gitops-controllers";
import { errorResponse, getLiveConfig, RequestError } from "@/lib/k8s-client";
import { k8sStore } from "@/lib/k8s-store";

export async function GET(request: NextRequest) {
  const param = request.nextUrl.searchParams.get("engine");
  const engine: GitOpsEngine = param === "argocd" || param === "flux" ? param : "all";
  try {
    const kc = getLiveConfig(request);
    if (!kc) {
      const engines = { argocd: true, flux: true };
      return NextResponse.json(buildGitOpsData(k8sStore.getGitOpsApps(), k8sStore.getGitOpsHistory(), engines, engine));
    }
    const { apps, history, engines } = await readGitOps(kc);
    return NextResponse.json(buildGitOpsData(apps, history, engines, engine));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { action, appId } = (await request.json().catch(() => ({}))) as { action?: string; appId?: string };
    if (!appId) throw new RequestError("appId is required");
    if (action !== "sync" && action !== "toggle-suspend") throw new RequestError("Unknown GitOps action");

    const kc = getLiveConfig(request);
    if (kc) {
      const message = action === "sync" ? await syncApp(kc, appId) : await toggleSuspend(kc, appId);
      return NextResponse.json({ success: true, message });
    }
    const app = action === "sync" ? k8sStore.syncGitOpsApp(appId) : k8sStore.toggleGitOpsSuspend(appId);
    if (!app) throw new RequestError("GitOps application not found", 404);
    const suspended = app.syncPolicy === "Suspended";
    const message = action === "sync" ? `${app.name} synced` : `${app.name} ${suspended ? "suspended" : "resumed"}`;
    return NextResponse.json({ success: true, message });
  } catch (error) {
    return errorResponse(error);
  }
}
