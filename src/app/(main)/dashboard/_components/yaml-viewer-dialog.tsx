"use client";

import { Check, CircleAlert, Copy, Download, FileCode2, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLastValue } from "@/hooks/use-last-value";
import { apiClient } from "@/lib/api-client";
import { copyText, downloadText } from "@/lib/browser";

export interface YamlTarget {
  kind: string;
  name: string;
  /** Left out for cluster-scoped resources. */
  namespace?: string;
}

interface YamlViewerDialogProps {
  target: YamlTarget | null;
  onClose: () => void;
}

export function YamlViewerDialog({ target, onClose }: YamlViewerDialogProps) {
  const shown = useLastValue(target);
  const [yaml, setYaml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!target) return;
    let isCurrent = true;
    setYaml(null);
    setError(null);
    apiClient
      .getResourceYaml(target.kind, target.name, target.namespace ?? "")
      .then((text) => isCurrent && setYaml(text))
      .catch((err) => isCurrent && setError(err instanceof Error ? err.message : "The manifest could not be loaded"));
    return () => {
      isCurrent = false;
    };
  }, [target]);

  const handleCopy = async () => {
    if (!(await copyText(yaml ?? "", "Manifest copied to clipboard"))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col p-5 sm:max-w-3xl">
        <DialogHeader className="border-b pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <div className="min-w-0">
              <DialogTitle className="flex items-center gap-2 text-base font-medium">
                <FileCode2 className="text-primary size-4.5 shrink-0" />
                <span className="break-all">{shown?.name}</span>
              </DialogTitle>
              <DialogDescription className="mt-1 flex items-center gap-2 text-xs">
                <Badge variant="outline" className="h-4.5 px-1.5 text-[10px]">
                  {shown?.kind}
                </Badge>
                {shown?.namespace && <span>{shown.namespace}</span>}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={handleCopy} disabled={!yaml}>
                {copied ? <Check className="text-lime-600" /> : <Copy />}
                Copy
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!yaml}
                onClick={() =>
                  downloadText(`${shown?.kind.toLowerCase()}-${shown?.name}.yaml`, yaml ?? "", "text/yaml")
                }
              >
                <Download />
                Download
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="min-h-80 flex-1 overflow-auto rounded-xl bg-neutral-950 p-4 font-mono text-xs text-neutral-200">
          {error ? (
            <div className="flex h-72 flex-col items-center justify-center gap-2 text-center text-neutral-400">
              <CircleAlert className="size-6 text-lime-300" />
              <p>{error}</p>
            </div>
          ) : yaml === null ? (
            <div className="flex h-72 flex-col items-center justify-center gap-2 text-neutral-400">
              <Loader2 className="size-6 animate-spin" />
              <p>Loading manifest...</p>
            </div>
          ) : (
            <pre className="leading-relaxed select-text">{yaml}</pre>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
