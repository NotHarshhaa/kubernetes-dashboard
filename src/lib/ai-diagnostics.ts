// AI diagnostics settings, and the rule-based analysis used when no model is configured.

export type AiProvider = "openai" | "gemini" | "anthropic" | "custom";

export interface AiSettings {
  enabled: boolean;
  provider: AiProvider;
  apiKey: string;
  model: string;
  customEndpoint?: string;
}

export interface DiagnosticRequest {
  podName: string;
  namespace: string;
  container?: string;
  status?: string;
  phase?: string;
  exitCode?: number;
  reason?: string;
  message?: string;
  logs?: string;
  events?: string;
  userQuery?: string;
  /** Controller to change when the fix belongs in the pod template. */
  owner?: { kind: string; name: string };
  memoryLimit?: string;
}

export interface DiagnosticResult {
  summary: string;
  rootCause: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  impact: string;
  recommendedActions: string[];
  remediationCommands: string[];
  isAiGenerated: boolean;
  providerUsed: string;
  modelUsed?: string;
  /** Why the configured model was not used. */
  warning?: string;
}

/** Used when the model field is left empty. */
export const DEFAULT_MODELS: Record<AiProvider, string> = {
  openai: "gpt-6-luna",
  gemini: "gemini-3.8-flash",
  anthropic: "claude-opus-5-6",
  custom: "",
};

export const PROVIDER_NAMES: Record<AiProvider, string> = {
  openai: "OpenAI",
  gemini: "Google Gemini",
  anthropic: "Anthropic Claude",
  custom: "Custom endpoint",
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: true,
  provider: "openai",
  apiKey: "",
  model: "",
  customEndpoint: "",
};

const AI_SETTINGS_STORAGE_KEY = "k8s-ai-copilot-settings";

/** Settings are remembered in the browser; the API key only for the browser session. */
export function getClientAiSettings(): AiSettings {
  if (typeof window === "undefined") return DEFAULT_AI_SETTINGS;
  try {
    const stored = JSON.parse(window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY) ?? "{}") as Partial<AiSettings>;
    if (stored.apiKey) {
      // Written by an earlier version that kept the key permanently.
      window.sessionStorage.setItem(AI_SETTINGS_STORAGE_KEY, stored.apiKey);
      window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify({ ...stored, apiKey: undefined }));
    }
    const apiKey = window.sessionStorage.getItem(AI_SETTINGS_STORAGE_KEY) ?? "";
    return { ...DEFAULT_AI_SETTINGS, ...stored, apiKey };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveClientAiSettings(settings: AiSettings) {
  const { apiKey, ...rest } = settings;
  window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(rest));
  window.sessionStorage.setItem(AI_SETTINGS_STORAGE_KEY, apiKey);
}

type Finding = Omit<DiagnosticResult, "isAiGenerated" | "providerUsed">;

/** Doubles a memory quantity for a suggested limit, for example 256Mi to 512Mi. */
function doubleMemory(limit?: string): string {
  const match = limit?.match(/^(\d+)([A-Za-z]*)$/);
  return match ? `${Number(match[1]) * 2}${match[2]}` : "1Gi";
}

function diagnose(req: DiagnosticRequest): Finding {
  const { podName, namespace, status = "", exitCode, reason = "", message = "", owner } = req;
  const ns = `-n ${namespace}`;
  const containerName = req.container ? `Container ${req.container}` : "The container";
  const containerFlag = req.container ? ` -c ${req.container}` : "";
  const workload = owner && ["Deployment", "StatefulSet", "DaemonSet"].includes(owner.kind) ? owner : undefined;
  const target = workload ? `${workload.kind.toLowerCase()}/${workload.name}` : `pod/${podName}`;
  const logs = (req.logs ?? "").toLowerCase();
  const state = `${status} ${reason}`.toLowerCase();
  const describe = `kubectl describe pod ${podName} ${ns}`;
  const previousLogs = `kubectl logs ${podName} ${ns}${containerFlag} --previous --tail=100`;
  const events = `kubectl get events ${ns} --field-selector involvedObject.name=${podName}`;

  if (state.includes("oomkilled") || /out of memory|outofmemoryerror|heap out of memory/.test(logs)) {
    const limit = req.memoryLimit ? ` of ${req.memoryLimit}` : "";
    return {
      summary: `${containerName} in ${podName} was killed for using more memory than its limit${limit}.`,
      rootCause:
        "The process went over resources.limits.memory, so the kernel's OOM killer stopped it with exit code 137. Either the limit is too low for normal load, or memory grows without bound.",
      severity: "CRITICAL",
      impact: "The container restarts repeatedly with growing delays, and requests it was serving are lost.",
      recommendedActions: [
        "Raise the memory limit if the usage is expected for this workload.",
        "Set the runtime's heap below the limit, for example with --max-old-space-size or -XX:MaxRAMPercentage.",
        "If memory keeps growing at a steady load, profile the application for a leak.",
      ],
      remediationCommands: [
        ...(workload
          ? [`kubectl set resources ${target} ${ns}${containerFlag} --limits=memory=${doubleMemory(req.memoryLimit)}`]
          : []),
        describe,
        previousLogs,
      ],
    };
  }

  if (
    /imagepull|errimage|invalidimagename|imageinspect/.test(state) ||
    /manifest unknown|pull access denied/.test(logs)
  ) {
    return {
      summary: `The image for ${podName} cannot be pulled.`,
      rootCause:
        message ||
        "The registry does not have this image or tag, or the pod has no valid credentials (imagePullSecrets) for it.",
      severity: "HIGH",
      impact: "The container cannot start until the image can be pulled.",
      recommendedActions: [
        "Check that the image name and tag exist in the registry.",
        "For a private registry, create a docker-registry secret and reference it in imagePullSecrets.",
        "Check that the nodes can reach the registry.",
      ],
      remediationCommands: [
        describe,
        ...(workload ? [`kubectl get ${target} ${ns} -o jsonpath='{.spec.template.spec.containers[*].image}'`] : []),
        `kubectl get secrets ${ns} --field-selector type=kubernetes.io/dockerconfigjson`,
      ],
    };
  }

  if (state.includes("createcontainerconfigerror") || state.includes("createcontainererror")) {
    return {
      summary: `Kubernetes could not create the container for ${podName}.`,
      rootCause: message || "The pod refers to a ConfigMap, Secret or key that does not exist in its namespace.",
      severity: "HIGH",
      impact: "The container cannot start until the missing configuration exists.",
      recommendedActions: [
        "Read the pod's events for the name of the missing object or key.",
        "Create it, or correct the reference in the pod template.",
      ],
      remediationCommands: [describe, `kubectl get configmaps,secrets ${ns}`],
    };
  }

  if (status === "Pending" || reason === "Unschedulable") {
    return {
      summary: `${podName} has not been scheduled onto a node.`,
      rootCause:
        message || "No node satisfies the pod's resource requests, node selector, tolerations or volume requirements.",
      severity: "HIGH",
      impact: "The pod does not run, so the workload has less capacity than requested.",
      recommendedActions: [
        "Read the FailedScheduling event: it says how many nodes failed each requirement.",
        "Lower the requests, add nodes, or uncordon nodes that are out of service.",
        "Check that the pod's PersistentVolumeClaims are bound.",
      ],
      remediationCommands: [describe, "kubectl get nodes", `kubectl get pvc ${ns}`],
    };
  }

  if (exitCode === 126 || exitCode === 127 || /executable file not found|no such file or directory.*exec/.test(logs)) {
    return {
      summary: `${containerName} in ${podName} could not run its command.`,
      rootCause:
        exitCode === 126
          ? "The command exists in the image but is not executable (exit code 126)."
          : "The command does not exist in the image (exit code 127). This is common with minimal images that have no shell.",
      severity: "HIGH",
      impact: "The container exits as soon as it starts.",
      recommendedActions: [
        "Compare command and args in the pod template with the image's ENTRYPOINT and CMD.",
        "Check the file's path and its executable permission in the image.",
      ],
      remediationCommands: [
        `kubectl get pod ${podName} ${ns} -o jsonpath='{.spec.containers[*].command}{.spec.containers[*].args}'`,
        previousLogs,
      ],
    };
  }

  if (/econnrefused|connection refused|etimedout|i\/o timeout|no such host|enotfound/.test(logs)) {
    return {
      summary: `${podName} cannot reach a service it depends on.`,
      rootCause:
        "Its logs show refused or timed out connections. The target may not be running, may have no ready endpoints, or may be blocked by a NetworkPolicy.",
      severity: "HIGH",
      impact: "Requests that need the dependency fail, and the pod may fail its readiness probe.",
      recommendedActions: [
        "Check that the dependency's pods are ready and its Service has endpoints.",
        "Check the host name and port the application is configured with.",
        "Look for a NetworkPolicy that blocks the connection.",
      ],
      remediationCommands: [
        `kubectl get pods,services,endpointslices ${ns}`,
        `kubectl get networkpolicies ${ns}`,
        `kubectl logs ${podName} ${ns}${containerFlag} --tail=100`,
      ],
    };
  }

  const failed = (exitCode !== undefined && exitCode !== 0) || /crashloop|error|failed|evicted/.test(state);
  if (failed) {
    return {
      summary: `${containerName} in ${podName} keeps failing${exitCode !== undefined ? ` with exit code ${exitCode}` : ""}.`,
      rootCause:
        exitCode === 137
          ? "The process was killed with SIGKILL. Without an OOMKilled reason, this usually means a failed liveness probe or a shutdown that took too long."
          : message || "The application stops with an error. Its last log lines before the exit should show why.",
      severity: "HIGH",
      impact: "Kubernetes restarts the container with growing delays, so the workload runs below capacity.",
      recommendedActions: [
        "Read the logs of the previous run.",
        "Compare the time of the first failure with recent deployments and configuration changes.",
        "If the container is killed while starting, give its probes more time.",
      ],
      remediationCommands: [
        previousLogs,
        describe,
        ...(workload ? [`kubectl rollout history ${target} ${ns}`, `kubectl rollout undo ${target} ${ns}`] : []),
      ],
    };
  }

  return {
    summary: `No failure found in ${podName} (${status || "unknown status"}).`,
    rootCause: "Its status, exit code and recent logs match none of the known failure patterns.",
    severity: "LOW",
    impact: "None detected.",
    recommendedActions: [
      "If something still looks wrong, check the pod's events and resource usage.",
      "Configure an AI provider in Settings to have the logs analyzed in more depth.",
    ],
    remediationCommands: [describe, events, `kubectl top pod ${podName} ${ns}`],
  };
}

export function analyzeKubernetesErrorHeuristically(req: DiagnosticRequest): DiagnosticResult {
  return { ...diagnose(req), isAiGenerated: false, providerUsed: "Built-in rules" };
}
