import { type NextRequest, NextResponse } from "next/server";

import { getNodeResources } from "@/lib/cluster-data";
import { errorResponse, RequestError } from "@/lib/k8s-client";
import { deleteResource, exportManifests, isClusterScoped, readResourceYaml } from "@/lib/k8s-resources";

const yamlResponse = (yaml: string, headers?: Record<string, string>) =>
  new NextResponse(yaml, { headers: { "Content-Type": "application/yaml; charset=utf-8", ...headers } });

// Without parameters: node telemetry. With kind and name: that object's YAML. With export: all manifests.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  try {
    if (searchParams.get("export") === "true") {
      const { yaml, count } = await exportManifests(request);
      return yamlResponse(yaml, { "X-Resource-Count": String(count) });
    }
    const kind = searchParams.get("kind");
    if (!kind) return NextResponse.json(await getNodeResources(request));

    const name = searchParams.get("name");
    if (!name) throw new RequestError("name is required");
    const yaml = await readResourceYaml(request, {
      kind,
      name,
      namespace: searchParams.get("namespace") ?? "",
      apiVersion: searchParams.get("apiVersion") ?? undefined,
    });
    return yamlResponse(yaml);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { kind, name, namespace = "" } = body ?? {};
    if (typeof kind !== "string" || typeof name !== "string" || typeof namespace !== "string" || !kind || !name) {
      throw new RequestError("kind and name are required");
    }
    if (!namespace && !isClusterScoped(kind)) throw new RequestError("namespace is required");
    await deleteResource(request, { kind, name, namespace });
    return NextResponse.json({ success: true, message: `${kind} ${name} deleted` });
  } catch (error) {
    return errorResponse(error);
  }
}
