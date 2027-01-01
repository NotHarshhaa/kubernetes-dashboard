import * as k8s from "@kubernetes/client-node";
import { type NextRequest, NextResponse } from "next/server";

import { type DeployImageRequest, type DeployImageResponse, toImageReference } from "@/lib/docker-registry";
import { errorResponse, getErrorCode, getLiveConfig, RequestError } from "@/lib/k8s-client";
import { isDnsLabel } from "@/lib/k8s-format";
import { k8sStore } from "@/lib/k8s-store";

const MAX_REPLICAS = 100;
const ENV_NAME = /^[-._a-zA-Z][-._a-zA-Z0-9]*$/;

function validate(body: Partial<DeployImageRequest>) {
  const { image, tag, name = "", namespace = "default", workloadType = "deployment", port, secretName } = body;
  if (!image) throw new RequestError("An image is required");
  if (!isDnsLabel(name)) {
    throw new RequestError("Workload names use lowercase letters, numbers and dashes, up to 63 characters");
  }
  if (!isDnsLabel(namespace)) throw new RequestError("A valid namespace is required");
  const replicas = Number(body.replicas ?? 1);
  if (!Number.isInteger(replicas) || replicas < 0 || replicas > MAX_REPLICAS) {
    throw new RequestError(`Replicas must be a whole number between 0 and ${MAX_REPLICAS}`);
  }
  if (port && (!Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535)) {
    throw new RequestError("The container port must be between 1 and 65535");
  }
  const env = (body.env ?? []).map((e) => ({ name: e.name.trim(), value: e.value ?? "" })).filter((e) => e.name);
  const invalid = env.find((e) => !ENV_NAME.test(e.name));
  if (invalid) throw new RequestError(`"${invalid.name}" is not a valid environment variable name`);
  if (body.useImagePullSecret && !isDnsLabel(secretName ?? "")) {
    throw new RequestError("A valid name for the image pull secret is required");
  }
  return {
    image: toImageReference(image, tag, body.registryCredentials?.server),
    name,
    namespace,
    workloadType,
    replicas,
    env,
    port: port ? Number(port) : undefined,
    pullSecret: body.useImagePullSecret ? secretName : undefined,
    credentials: body.useImagePullSecret ? body.registryCredentials : undefined,
  };
}

const toDockerConfig = ({ server, username, password }: NonNullable<DeployImageRequest["registryCredentials"]>) =>
  JSON.stringify({
    auths: { [server]: { username, password, auth: Buffer.from(`${username}:${password}`).toString("base64") } },
  });

async function savePullSecret(api: k8s.CoreV1Api, name: string, namespace: string, dockerConfig: string) {
  const body: k8s.V1Secret = {
    apiVersion: "v1",
    kind: "Secret",
    metadata: { name, namespace, labels: { "app.kubernetes.io/managed-by": "kubernetes-dashboard" } },
    type: "kubernetes.io/dockerconfigjson",
    stringData: { ".dockerconfigjson": dockerConfig },
  };
  try {
    await api.createNamespacedSecret({ namespace, body });
  } catch (error) {
    if (getErrorCode(error) !== 409) throw error;
    const existing = await api.readNamespacedSecret({ name, namespace });
    if (existing.type !== body.type) {
      throw new RequestError(`Secret "${name}" already exists and is not an image pull secret. Use another name.`, 409);
    }
    await api.replaceNamespacedSecret({ name, namespace, body });
  }
}

export async function POST(request: NextRequest) {
  try {
    const input = validate((await request.json().catch(() => ({}))) as Partial<DeployImageRequest>);
    const { image, name, namespace, workloadType, replicas, env, port, pullSecret, credentials } = input;
    const kind = workloadType === "pod" ? "Pod" : "Deployment";
    const kc = getLiveConfig(request);

    if (!kc) {
      const created =
        kind === "Pod"
          ? k8sStore.addPod({ name, namespace, image })
          : k8sStore.addDeployment({ name, namespace, image, replicas });
      if (!created) throw new RequestError(`${kind} "${name}" already exists in ${namespace}`, 409);
      if (pullSecret && credentials) k8sStore.addPullSecret(pullSecret, namespace, toDockerConfig(credentials));
    } else {
      const core = kc.makeApiClient(k8s.CoreV1Api);
      if (pullSecret && credentials) await savePullSecret(core, pullSecret, namespace, toDockerConfig(credentials));

      const labels = { app: name, "app.kubernetes.io/managed-by": "kubernetes-dashboard" };
      const spec: k8s.V1PodSpec = {
        containers: [
          {
            name,
            image,
            ports: port ? [{ containerPort: port }] : undefined,
            env: env.length > 0 ? env : undefined,
          },
        ],
        imagePullSecrets: pullSecret ? [{ name: pullSecret }] : undefined,
      };
      const metadata = { name, namespace, labels };
      if (kind === "Pod") {
        await core.createNamespacedPod({ namespace, body: { apiVersion: "v1", kind, metadata, spec } });
      } else {
        await kc.makeApiClient(k8s.AppsV1Api).createNamespacedDeployment({
          namespace,
          body: {
            apiVersion: "apps/v1",
            kind,
            metadata,
            spec: {
              replicas,
              selector: { matchLabels: { app: name } },
              template: { metadata: { labels: { app: name } }, spec },
            },
          },
        });
      }
    }
    return NextResponse.json<DeployImageResponse>({
      success: true,
      message: `${kind} ${name} created in ${namespace} with ${image}`,
      workloadType,
      name,
      namespace,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
