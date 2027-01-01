"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Info,
  Lightbulb,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sparkles,
  Terminal,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLastValue } from "@/hooks/use-last-value";
import { type DiagnosticRequest, type DiagnosticResult, getClientAiSettings } from "@/lib/ai-diagnostics";
import { apiClient, type Pod } from "@/lib/api-client";
import { copyText } from "@/lib/browser";

interface AiDiagnosticsDialogProps {
  request: DiagnosticRequest | null;
  onClose: () => void;
}

/** Describes a pod for a diagnosis, looking at its failing container unless another one is named. */
export function toDiagnosticRequest(pod: Pod, containerName?: string): DiagnosticRequest {
  const containers = pod.containers ?? [];
  const container = containers.find((c) => (containerName ? c.name === containerName : !c.ready)) ?? containers[0];
  return {
    podName: pod.name,
    namespace: pod.namespace,
    container: container?.name,
    status: pod.status,
    phase: pod.phase,
    reason: container?.reason,
    exitCode: container?.exitCode,
    message: container?.message ?? pod.message,
    owner: pod.owner,
    memoryLimit: container?.resources?.memoryLimit,
  };
}

/** Adds the evidence a diagnosis needs. Whatever cannot be read is left out. */
async function collectEvidence(request: DiagnosticRequest): Promise<DiagnosticRequest> {
  const { namespace, podName, container } = request;
  const hasFailed = request.exitCode !== undefined && request.exitCode !== 0;
  const [logs, events] = await Promise.all([
    request.logs ||
      apiClient
        .getPodLogs(namespace, podName, container, { previous: hasFailed })
        .catch(() => apiClient.getPodLogs(namespace, podName, container))
        .catch(() => undefined),
    apiClient.getEvents(namespace).catch(() => []),
  ]);
  const podEvents = events
    .filter((event) => event.involvedObject.name === podName)
    .map((event) => `${event.type} ${event.reason}: ${event.message}`);
  return { ...request, logs, events: podEvents.join("\n") };
}

export function AiDiagnosticsDialog({ request: openRequest, onClose }: AiDiagnosticsDialogProps) {
  const request = useLastValue(openRequest);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const loading = openRequest !== null && result === null && error === null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt runs the same request again
  useEffect(() => {
    if (!openRequest) return;
    let isCurrent = true;
    setResult(null);
    setError(null);
    collectEvidence(openRequest)
      .then((evidence) => apiClient.diagnoseWithAi(evidence, getClientAiSettings()))
      .then((diagnosis) => isCurrent && setResult(diagnosis))
      .catch((err) => isCurrent && setError(err instanceof Error ? err.message : "The diagnosis failed"));
    return () => {
      isCurrent = false;
    };
  }, [openRequest, attempt]);

  const handleCopyCommand = async (cmd: string, index: number) => {
    if (!(await copyText(cmd, "Command copied to clipboard"))) return;
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const getSeverityBadge = (severity: DiagnosticResult["severity"]) => {
    switch (severity) {
      case "CRITICAL":
        return (
          <Badge variant="destructive" className="text-[10px]">
            CRITICAL
          </Badge>
        );
      case "HIGH":
        return <Badge className="text-[10px] border-transparent bg-highlight text-highlight-foreground">HIGH</Badge>;
      case "MEDIUM":
        return <Badge className="text-[10px] border-transparent bg-foreground/8 text-foreground">MEDIUM</Badge>;
      default:
        return (
          <Badge variant="outline" className="text-[10px]">
            LOW
          </Badge>
        );
    }
  };

  return (
    <Dialog open={openRequest !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88vh] flex-col p-5 sm:max-w-3xl overflow-hidden">
        <DialogHeader className="border-b pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <div className="space-y-1">
              <DialogTitle className="flex items-center gap-2 text-base font-medium">
                <div className="flex size-7 items-center justify-center rounded-full bg-highlight text-highlight-foreground">
                  <Sparkles className="size-4" />
                </div>
                <span>Pod Diagnosis</span>
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span>
                  Pod: <strong className="text-foreground">{request?.podName}</strong>
                </span>
                <span>•</span>
                <span>
                  Namespace: <strong className="text-foreground">{request?.namespace}</strong>
                </span>
                {request?.container && (
                  <>
                    <span>•</span>
                    <span>
                      Container: <strong className="text-foreground">{request.container}</strong>
                    </span>
                  </>
                )}
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAttempt((n) => n + 1)}
                disabled={loading}
                className="h-8 gap-1.5 text-xs"
              >
                <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
                Re-diagnose
              </Button>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full relative flex size-14 items-center justify-center text-primary bg-foreground/8">
              <Sparkles className="size-7 animate-pulse" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-semibold">Diagnosing...</h4>
              <p className="text-muted-foreground text-xs max-w-sm">Reading the pod's status, logs and events.</p>
            </div>
          </div>
        ) : result ? (
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto pr-1 text-xs">
            {/* Provider banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-2.5 bg-foreground/5">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="gap-1 text-[10px] border-transparent bg-foreground/8 text-foreground"
                >
                  <Bot className="size-3" />
                  {result.providerUsed}
                  {result.modelUsed ? ` · ${result.modelUsed}` : ""}
                </Badge>
                {getSeverityBadge(result.severity)}
              </div>

              {!result.isAiGenerated && (
                <div className="flex items-center gap-1.5 text-muted-foreground text-[11px]">
                  <Info className="size-3.5" />
                  <span>
                    {result.warning ? "Check the AI provider in" : "For a deeper analysis, add an AI provider in"}
                  </span>
                  <Link
                    href="/dashboard/settings"
                    onClick={() => onClose()}
                    className="flex items-center gap-1 text-primary hover:underline font-medium"
                  >
                    Settings <Settings className="size-3" />
                  </Link>
                </div>
              )}
            </div>

            {result.warning && (
              <p className="rounded-xl p-3 break-words border-transparent bg-highlight text-highlight-foreground">
                {result.warning}. Showing the built-in analysis instead.
              </p>
            )}

            {/* Summary Banner */}
            <div className="rounded-xl p-3.5 bg-foreground/5">
              <p className="text-foreground text-xs font-medium leading-relaxed">{result.summary}</p>
            </div>

            {/* Root Cause & Impact */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl p-3 space-y-1.5 bg-foreground/5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                  <ShieldAlert className="size-3.5 text-destructive" />
                  <span>Root Cause</span>
                </div>
                <p className="text-muted-foreground text-[11px] leading-relaxed">{result.rootCause}</p>
              </div>

              <div className="rounded-xl p-3 space-y-1.5 bg-foreground/5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                  <AlertTriangle className="size-3.5" />
                  <span>Impact</span>
                </div>
                <p className="text-muted-foreground text-[11px] leading-relaxed">{result.impact}</p>
              </div>
            </div>

            {/* Recommended Actions */}
            <div className="rounded-xl p-3.5 space-y-2 bg-foreground/5">
              <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                <Lightbulb className="size-3.5" />
                <span>Recommended Actions</span>
              </div>
              <ul className="space-y-1.5 pl-1">
                {result.recommendedActions.map((action, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground leading-normal">
                    <ChevronRight className="size-3 text-primary mt-0.5 shrink-0" />
                    <span>{action}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Remediation Commands */}
            {result.remediationCommands.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                    <Terminal className="size-3.5 text-primary" />
                    <span>Commands</span>
                  </div>
                  <Link
                    href="/dashboard/terminal"
                    onClick={() => onClose()}
                    className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    Open Terminal <ExternalLink className="size-3" />
                  </Link>
                </div>

                <div className="space-y-2">
                  {result.remediationCommands.map((cmd, idx) => (
                    <div
                      key={idx}
                      className="group flex items-center justify-between rounded-xl bg-neutral-950 p-2 font-mono text-xs text-neutral-100"
                    >
                      <span className="min-w-0 pr-2 break-all text-neutral-200 select-all">{cmd}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleCopyCommand(cmd, idx)}
                        className="size-6 text-neutral-400 hover:text-white hover:bg-neutral-800"
                        aria-label="Copy command"
                      >
                        {copiedIndex === idx ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-36 flex-col items-center justify-center gap-2 text-center text-xs">
            <AlertTriangle className="text-destructive size-6" />
            <p>{error}</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
