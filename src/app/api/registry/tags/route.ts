import { type NextRequest, NextResponse } from "next/server";

import type { DockerImageTag } from "@/lib/docker-registry";
import { errorResponse, RequestError } from "@/lib/k8s-client";

interface HubTag {
  name: string;
  full_size?: number;
  digest?: string;
  last_updated?: string;
  images?: { architecture?: string; os?: string; size?: number }[];
}

// Attestation manifests are listed as platform "unknown".
const unique = (values: (string | undefined)[] = []): string[] => [
  ...new Set(values.filter((v): v is string => Boolean(v) && v !== "unknown")),
];

export async function GET(request: NextRequest) {
  const image = request.nextUrl.searchParams.get("image")?.trim() ?? "";
  const token = request.headers.get("x-docker-token");
  const username = request.headers.get("x-docker-username");
  try {
    if (!image) throw new RequestError("image is required");
    const [first, ...rest] = image.split("/");
    const [namespace, repository] = rest.length > 0 ? [first, rest.join("/")] : ["library", image];
    const ownToken = username?.toLowerCase() === namespace.toLowerCase() ? token : null;

    let response: Response;
    try {
      response = await fetch(
        `https://hub.docker.com/v2/repositories/${encodeURIComponent(namespace)}/${encodeURIComponent(repository)}/tags/?page_size=50`,
        {
          headers: { Accept: "application/json", ...(ownToken ? { Authorization: `Bearer ${ownToken}` } : {}) },
          signal: AbortSignal.timeout(10_000),
          ...(ownToken ? { cache: "no-store" as const } : { next: { revalidate: 300 } }),
        },
      );
    } catch {
      throw new RequestError("Could not reach Docker Hub to list tags", 502);
    }
    if (response.status === 404) throw new RequestError(`${image} was not found on Docker Hub`, 404);
    if (!response.ok) throw new RequestError(`Docker Hub returned HTTP ${response.status}`, 502);

    const data = (await response.json()) as { count?: number; results?: HubTag[] };
    // Signatures and attestations are stored as tags too, but cannot be run.
    const runnable = (data.results ?? []).filter((tag) => !/^sha256-[0-9a-f]{64}/.test(tag.name));
    const tags = runnable.map(
      (tag): DockerImageTag => ({
        name: tag.name,
        size: tag.full_size || tag.images?.[0]?.size || 0,
        digest: tag.digest ?? "",
        lastUpdated: tag.last_updated ?? "",
        architectures: unique(tag.images?.map((i) => i.architecture)),
        os: unique(tag.images?.map((i) => i.os)),
      }),
    );
    return NextResponse.json({ image, tags, total: data.count ?? tags.length });
  } catch (error) {
    return errorResponse(error);
  }
}
