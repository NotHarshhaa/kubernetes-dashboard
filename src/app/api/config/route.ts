import { type NextRequest, NextResponse } from "next/server";

import { listConfigMaps, listSecrets, readSecretData } from "@/lib/cluster-data";
import { errorResponse, getNamespaceParam, RequestError } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind") ?? "configmaps";
  const name = request.nextUrl.searchParams.get("name");
  const namespace = getNamespaceParam(request);
  try {
    if (kind === "configmaps") return NextResponse.json(await listConfigMaps(request, namespace));
    if (kind !== "secrets") throw new RequestError("kind must be configmaps or secrets");
    if (!name) return NextResponse.json(await listSecrets(request, namespace));

    if (!namespace) throw new RequestError("namespace is required to read a secret");
    const data = await readSecretData(request, namespace, name);
    if (!data) throw new RequestError(`Secret "${name}" not found`, 404);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
