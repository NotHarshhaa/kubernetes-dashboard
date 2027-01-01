"use client";

import { Copy, Eye, EyeOff, FolderKey } from "lucide-react";
import { useEffect, useState } from "react";

import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useLastValue } from "@/hooks/use-last-value";
import { apiClient } from "@/lib/api-client";
import { copyText } from "@/lib/browser";

export interface ConfigTarget {
  kind: "ConfigMap" | "Secret";
  name: string;
  namespace: string;
  /** Values of a ConfigMap. The values of a Secret are only loaded when it is opened. */
  data?: Record<string, string>;
}

/** Decodes a secret value. Returns null for binary data, which has no readable text. */
function decodeBase64(value: string): string | null {
  try {
    const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function ConfigDataDialog({ target, onClose }: { target: ConfigTarget | null; onClose: () => void }) {
  const shown = useLastValue(target);
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
        {/* Unmounted on close, so that secret values do not stay in memory. */}
        {target && <ConfigData key={`${target.kind}/${target.namespace}/${target.name}`} target={target} />}
        {!target && shown && <DialogTitle className="text-base">{shown.name}</DialogTitle>}
      </DialogContent>
    </Dialog>
  );
}

function ConfigData({ target }: { target: ConfigTarget }) {
  const { kind, name, namespace } = target;
  const isSecret = kind === "Secret";
  const [values, setValues] = useState<Record<string, string | null> | null>(target.data ?? null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [revealed, setRevealed] = useState<string[]>([]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt loads the secret again
  useEffect(() => {
    if (!isSecret) return;
    let isCurrent = true;
    setError(null);
    apiClient
      .getSecretData(name, namespace)
      .then((data) => {
        if (!isCurrent) return;
        setValues(Object.fromEntries(Object.entries(data).map(([key, value]) => [key, decodeBase64(value)])));
      })
      .catch((err) => isCurrent && setError(err instanceof Error ? err.message : "The secret could not be read"));
    return () => {
      isCurrent = false;
    };
  }, [isSecret, name, namespace, attempt]);

  const entries = Object.entries(values ?? {});

  return (
    <>
      <DialogHeader className="pr-8">
        <DialogTitle className="flex items-center gap-2 text-base">
          <FolderKey className="text-primary size-4 shrink-0" />
          <span className="break-all">{name}</span>
        </DialogTitle>
        <DialogDescription className="text-xs">
          {kind} in {namespace}
        </DialogDescription>
      </DialogHeader>
      <LoadError error={error} onRetry={() => setAttempt((n) => n + 1)} />
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        {values === null && !error && <Skeleton className="h-24 w-full" />}
        {values !== null && entries.length === 0 && (
          <p className="text-muted-foreground py-6 text-center text-xs">No data</p>
        )}
        {entries.map(([key, value]) => {
          const isHidden = isSecret && !revealed.includes(key);
          return (
            <section key={key} className="rounded-xl bg-foreground/5">
              <div className="bg-muted/30 flex items-center justify-between gap-2 border-b px-3 py-1.5">
                <h3 className="truncate text-xs font-semibold">{key}</h3>
                <div className="flex shrink-0 gap-1">
                  {isSecret && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={`${isHidden ? "Show" : "Hide"} ${key}`}
                      onClick={() => setRevealed((keys) => (isHidden ? [...keys, key] : keys.filter((k) => k !== key)))}
                    >
                      {isHidden ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    aria-label={`Copy ${key}`}
                    disabled={value === null}
                    onClick={() => copyText(value ?? "", `${key} copied`)}
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>
              </div>
              <pre className="max-h-64 overflow-auto p-3 font-mono text-xs break-all whitespace-pre-wrap">
                {isHidden ? "••••••••" : (value ?? "Binary data")}
              </pre>
            </section>
          );
        })}
      </div>
    </>
  );
}
