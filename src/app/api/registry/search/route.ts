import { type NextRequest, NextResponse } from "next/server";

import type { RegistrySearchResponse } from "@/lib/api-client";
import { CURATED_DOCKER_IMAGES, type DockerHubRepository } from "@/lib/docker-registry";
import { errorResponse, RequestError } from "@/lib/k8s-client";

const HUB = "https://hub.docker.com/v2";

interface HubRepository {
  name: string;
  namespace?: string;
  description?: string;
  star_count?: number;
  pull_count?: number;
  is_private?: boolean;
  last_updated?: string;
}

interface HubSearchResult {
  repo_name: string;
  short_description?: string;
  star_count?: number;
  pull_count?: number;
  is_official?: boolean;
  is_automated?: boolean;
  repo_owner?: string;
}

interface HubPage<T> {
  count?: number;
  results?: T[];
}

/** Returns null for anything that does not exist, and throws when Docker Hub cannot answer. */
async function hubGet<T>(path: string, token?: string | null): Promise<T | null> {
  const response = await fetch(`${HUB}${path}`, {
    headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(10_000),
    // Answers for a signed-in account must never end up in a cache shared with other people.
    ...(token ? { cache: "no-store" as const } : { next: { revalidate: 120 } }),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Docker Hub returned HTTP ${response.status}`);
  return (await response.json()) as T;
}

const toRepository = (repo: HubRepository, owner: string): DockerHubRepository => ({
  repoName: `${repo.namespace || owner}/${repo.name}`,
  shortDescription: repo.description || "No description",
  starCount: repo.star_count ?? 0,
  pullCount: repo.pull_count ?? 0,
  isOfficial: false,
  publisher: repo.namespace || owner,
  categories: [repo.is_private ? "Private" : "Public"],
  updatedAt: repo.last_updated,
});

async function getOwnRepositories(username: string, token: string): Promise<RegistrySearchResponse> {
  const path = `/repositories/${encodeURIComponent(username)}/?page_size=100`;
  const page = await hubGet<HubPage<HubRepository>>(path, token);
  const results = (page?.results ?? []).map((repo) => toRepository(repo, username));
  return { results, total: page?.count ?? results.length, source: "user-repositories" };
}

async function searchHub(
  query: string,
  username: string | null,
  token: string | null,
): Promise<RegistrySearchResponse> {
  const [owner, name, ...rest] = query.split("/");
  const isNamespace = !name && !query.includes(" ");
  // The token only widens what is visible in the signed-in account's own namespace.
  const ownToken = username && owner.toLowerCase() === username.toLowerCase() ? token : null;

  const [namespacePage, exact, search] = await Promise.all([
    isNamespace
      ? hubGet<HubPage<HubRepository>>(`/repositories/${encodeURIComponent(query)}/?page_size=50`, ownToken).catch(
          () => null,
        )
      : null,
    name && rest.length === 0
      ? hubGet<HubRepository>(
          `/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/`,
          ownToken,
        ).catch(() => null)
      : null,
    hubGet<HubPage<HubSearchResult>>(`/search/repositories/?query=${encodeURIComponent(query)}&page_size=50`),
  ]);

  const found = new Map<string, DockerHubRepository>();
  const add = (repo: DockerHubRepository) => {
    if (!found.has(repo.repoName)) found.set(repo.repoName, repo);
  };
  if (exact) add(toRepository(exact, owner));
  const keyword = (search?.results ?? []).map(
    (item): DockerHubRepository => ({
      repoName: item.repo_name,
      shortDescription: item.short_description || "No description",
      starCount: item.star_count ?? 0,
      pullCount: item.pull_count ?? 0,
      isOfficial: Boolean(item.is_official),
      isAutomated: Boolean(item.is_automated),
      publisher: item.is_official
        ? "Docker Official"
        : item.repo_owner || (item.repo_name.includes("/") ? item.repo_name.split("/")[0] : "Community"),
      categories: [item.is_official ? "Official Image" : "Community"],
    }),
  );
  // "nginx" is both an official image and an organization: show the image first.
  for (const repo of keyword.filter((r) => r.isOfficial && r.repoName === query)) add(repo);
  for (const repo of namespacePage?.results ?? []) add(toRepository(repo, query));
  for (const repo of keyword) add(repo);

  return {
    results: [...found.values()],
    total: found.size,
    source: "docker-hub",
    matchedNamespace: namespacePage?.results?.length ? query : undefined,
  };
}

function browseCurated(query: string): RegistrySearchResponse {
  const text = query.toLowerCase();
  const results = CURATED_DOCKER_IMAGES.filter(
    (item) => item.repoName.toLowerCase().includes(text) || item.shortDescription.toLowerCase().includes(text),
  );
  return { results, total: results.length, source: "curated" };
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const query = (searchParams.get("q") ?? "").trim().replace(/^@/, "").replace(/\/$/, "");
  const filter = searchParams.get("filter") ?? "all";
  const category = searchParams.get("category") ?? "all";
  const token = request.headers.get("x-docker-token");
  const username = request.headers.get("x-docker-username");

  try {
    let response: RegistrySearchResponse;
    if (filter === "mine") {
      if (!username || !token) throw new RequestError("Connect your Docker Hub account to see your repositories", 401);
      try {
        response = await getOwnRepositories(username, token);
      } catch {
        throw new RequestError(
          "Could not load your repositories. Your Docker Hub session may have expired: reconnect.",
          502,
        );
      }
      const text = query.toLowerCase();
      response.results = response.results.filter((r) => r.repoName.toLowerCase().includes(text));
    } else if (query) {
      try {
        response = await searchHub(query, username, token);
      } catch (error) {
        console.warn("Docker Hub search failed:", error instanceof Error ? error.message : error);
        response = {
          ...browseCurated(query),
          warning: "Docker Hub could not be reached. Showing matches from the built-in list.",
        };
      }
    } else {
      response = browseCurated("");
    }

    let { results } = response;
    if (filter === "official") results = results.filter((r) => r.isOfficial);
    if (filter === "community") results = results.filter((r) => !r.isOfficial);
    // Docker Hub's search has no categories, so they only narrow the built-in list.
    if (category !== "all" && response.source === "curated") {
      results = results.filter((r) => r.categories?.some((c) => c.toLowerCase() === category.toLowerCase()));
    }
    return NextResponse.json({ ...response, results, total: results.length });
  } catch (error) {
    return errorResponse(error);
  }
}
