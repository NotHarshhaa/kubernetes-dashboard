"use client";

import { Check, CircleAlert, Copy, Download, Loader2, RefreshCw, Search, Sparkles, Terminal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useLastValue } from "@/hooks/use-last-value";
import type { DiagnosticRequest } from "@/lib/ai-diagnostics";
import { apiClient, type Pod } from "@/lib/api-client";
import { copyText, downloadText } from "@/lib/browser";

import { AiDiagnosticsDialog, toDiagnosticRequest } from "./ai-diagnostics-dialog";
import { ContainerSelect } from "./container-select";

const FOLLOW_INTERVAL_MS = 3000;
const LINE_COUNTS = ["250", "1000", "5000"];

interface PodLogsDialogProps {
  pod: Pod | null;
  onClose: () => void;
}

export function PodLogsDialog({ pod, onClose }: PodLogsDialogProps) {
  const shown = useLastValue(pod);
  return (
    <Dialog open={pod !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col p-5 sm:max-w-4xl">
        {shown && <PodLogs key={`${shown.namespace}/${shown.name}`} pod={shown} />}
      </DialogContent>
    </Dialog>
  );
}

function PodLogs({ pod }: { pod: Pod }) {
  const containers = pod.containers ?? [];
  const [container, setContainer] = useState((containers.find((c) => !c.ready) ?? containers[0])?.name ?? "");
  const [previous, setPrevious] = useState(false);
  const [tailLines, setTailLines] = useState(LINE_COUNTS[0]);
  const [follow, setFollow] = useState(true);
  const [logs, setLogs] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [copied, setCopied] = useState(false);
  const [diagnosis, setDiagnosis] = useState<DiagnosticRequest | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToEnd = useRef(true);

  const hasRestarted = (containers.find((c) => c.name === container)?.restartCount ?? 0) > 0;

  // Start over when the source of the logs changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: these are what selects the log
  useEffect(() => {
    setLogs(null);
    setError(null);
    stickToEnd.current = true;
  }, [container, previous, tailLines]);

  useEffect(() => {
    let isCurrent = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const text = await apiClient.getPodLogs(pod.namespace, pod.name, container, {
          previous,
          tailLines: Number(tailLines),
        });
        if (!isCurrent) return;
        setLogs(text);
        setError(null);
      } catch (err) {
        if (isCurrent) setError(err instanceof Error ? err.message : "The logs could not be loaded");
      }
      // The logs of a finished run do not change any more.
      if (isCurrent && follow && !previous) timer = setTimeout(load, FOLLOW_INTERVAL_MS);
    };
    void load();
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [pod.namespace, pod.name, container, previous, tailLines, follow]);

  const lines = (logs ?? "").split("\n").filter((line) => line !== "");
  const visibleLines = filter ? lines.filter((line) => line.toLowerCase().includes(filter.toLowerCase())) : lines;
  const visibleText = visibleLines.join("\n");

  // Keep the newest line in view, unless the user scrolled up to read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when new text has been rendered
  useEffect(() => {
    const element = scrollRef.current;
    if (element && stickToEnd.current) element.scrollTop = element.scrollHeight;
  }, [visibleText]);

  const handleCopy = async () => {
    if (!(await copyText(visibleText, "Logs copied to clipboard"))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <DialogHeader className="border-b pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
          <div className="min-w-0">
            <DialogTitle className="flex items-center gap-2 text-base font-medium">
              <Terminal className="text-primary size-4.5 shrink-0" />
              <span className="break-all">{pod.name}</span>
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs">Container logs from {pod.namespace}</DialogDescription>
          </div>
          <ContainerSelect containers={containers} value={container} onValueChange={setContainer} />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <div className="relative min-w-48 flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
            <Input
              placeholder="Filter lines..."
              aria-label="Filter log lines"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-7 pl-8 text-xs"
            />
          </div>
          <Select value={tailLines} onValueChange={setTailLines}>
            <SelectTrigger size="sm" className="text-xs" aria-label="Number of lines">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LINE_COUNTS.map((count) => (
                <SelectItem key={count} value={count} className="text-xs">
                  Last {count} lines
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDiagnosis({ ...toDiagnosticRequest(pod, container), logs: lines.join("\n") })}
          >
            <Sparkles />
            Diagnose
          </Button>
          <Button variant="outline" size="sm" onClick={handleCopy} disabled={visibleLines.length === 0}>
            {copied ? <Check /> : <Copy />}
            Copy
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={visibleLines.length === 0}
            onClick={() => downloadText(`${pod.namespace}-${pod.name}-${container}.log`, visibleText)}
          >
            <Download />
            Download
          </Button>
        </div>
      </DialogHeader>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const { scrollHeight, scrollTop, clientHeight } = e.currentTarget;
          stickToEnd.current = scrollHeight - scrollTop - clientHeight < 24;
        }}
        className="min-h-80 flex-1 overflow-auto rounded-xl bg-neutral-950 p-4 font-mono text-xs text-neutral-200"
      >
        {visibleLines.length > 0 ? (
          <pre className="leading-relaxed break-all whitespace-pre-wrap select-text">{visibleText}</pre>
        ) : (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-center text-neutral-400">
            {error ? (
              <CircleAlert className="size-6" />
            ) : logs === null ? (
              <Loader2 className="size-6 animate-spin" />
            ) : (
              <Terminal className="size-6" />
            )}
            <p>
              {error ??
                (logs === null
                  ? "Loading logs..."
                  : filter
                    ? "No lines match the filter"
                    : "The container has not written any output")}
            </p>
          </div>
        )}
      </div>

      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="tabular-nums">
          {filter ? `${visibleLines.length} of ${lines.length} lines` : `${lines.length} lines`}
          {error && lines.length > 0 && <span className="text-destructive ml-2">{error}</span>}
        </span>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Switch
              id="logs-previous"
              size="sm"
              checked={previous}
              onCheckedChange={setPrevious}
              disabled={!hasRestarted}
            />
            <Label htmlFor="logs-previous" className="text-xs font-normal">
              Previous run
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="logs-follow"
              size="sm"
              checked={follow && !previous}
              onCheckedChange={setFollow}
              disabled={previous}
            />
            <Label htmlFor="logs-follow" className="text-xs font-normal">
              <RefreshCw className={`size-3 ${follow && !previous ? "animate-spin" : ""}`} />
              Follow
            </Label>
          </div>
        </div>
      </div>

      <AiDiagnosticsDialog request={diagnosis} onClose={() => setDiagnosis(null)} />
    </>
  );
}
