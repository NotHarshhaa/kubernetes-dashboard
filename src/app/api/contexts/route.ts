import { type NextRequest, NextResponse } from "next/server";

import { errorResponse, getAvailableContexts, getKubeConfig, isDemoMode, RequestError } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  const { currentContext } = getKubeConfig(request);
  const available = getAvailableContexts();
  // In demo mode the only context is the demo one, whatever the kubeconfig says.
  const active = available.find((c) => c.name === currentContext) ?? available.find((c) => c.isCurrent) ?? available[0];
  return NextResponse.json({
    currentContext: active?.name ?? "",
    demo: isDemoMode(),
    contexts: available.map((c) => ({ ...c, isCurrent: c === active })),
  });
}

export async function POST(request: NextRequest) {
  try {
    const { context } = (await request.json().catch(() => ({}))) as { context?: string };
    if (!context) throw new RequestError("Context name is required");
    if (!getAvailableContexts().some((c) => c.name === context)) {
      throw new RequestError(`Context "${context}" is not in the kubeconfig`, 404);
    }
    const response = NextResponse.json({
      success: true,
      currentContext: context,
      message: `Switched to context ${context}`,
    });
    // Covers requests that do not send the context header.
    response.cookies.set("k8s-context", context, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
