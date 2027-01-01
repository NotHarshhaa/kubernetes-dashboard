import { type NextRequest, NextResponse } from "next/server";

import { DOCKER_HUB_REGISTRY, isDockerHub } from "@/lib/docker-registry";
import { errorResponse, RequestError } from "@/lib/k8s-client";

interface AuthRequest {
  username?: string;
  tokenOrPassword?: string;
  registryUrl?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as AuthRequest;
    const username = body.username?.trim();
    const secret = body.tokenOrPassword?.trim();
    const registryUrl = body.registryUrl?.trim() || DOCKER_HUB_REGISTRY;
    if (!username || !secret) throw new RequestError("Username and access token are required");

    const connectedAt = new Date().toISOString();
    if (!isDockerHub(registryUrl)) {
      // Not contacted from here: the cluster's nodes are what pulls from it.
      return NextResponse.json({
        success: true,
        message: `Credentials for ${registryUrl} saved for this session. They are checked when a node first pulls an image.`,
        username,
        registryUrl,
        connectedAt,
      });
    }

    let response: Response;
    try {
      response = await fetch("https://hub.docker.com/v2/users/login/", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ username, password: secret }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new RequestError("Could not reach Docker Hub. Check the network connection of the dashboard.", 502);
    }
    const data = (await response.json().catch(() => ({}))) as { token?: string; message?: string; detail?: string };
    if (!response.ok || !data.token) {
      const reason = data.message || data.detail || "Check your username and personal access token.";
      throw new RequestError(`Docker Hub rejected the sign-in: ${reason}`, 401);
    }
    return NextResponse.json({
      success: true,
      message: `Connected to Docker Hub as ${username}`,
      token: data.token,
      username,
      registryUrl: DOCKER_HUB_REGISTRY,
      connectedAt,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
