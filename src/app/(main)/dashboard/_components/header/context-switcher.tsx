"use client";

import { cn } from "cn";
import { Check, Loader2, Server } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient, type ContextItem } from "@/lib/api-client";

export function ContextSwitcher() {
  const [contexts, setContexts] = useState<ContextItem[]>([]);
  const [currentContext, setCurrentContext] = useState("");
  const [switching, setSwitching] = useState(false);
  const { data: cluster, error } = useClusterData(apiClient.getClusterInfo);

  useEffect(() => {
    apiClient
      .getContexts()
      .then((res) => {
        setContexts(res.contexts);
        setCurrentContext(res.currentContext);
      })
      .catch(() => {
        // The status dot already shows that the dashboard server does not answer.
      });
  }, []);

  const handleContextChange = async (newContext: string) => {
    if (newContext === currentContext || switching) return;
    setSwitching(true);
    try {
      await apiClient.switchContext(newContext);
      // Everything on screen belongs to the previous cluster.
      window.location.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Could not switch to ${newContext}`);
      setSwitching(false);
    }
  };

  const active = contexts.find((c) => c.name === currentContext);
  const status = error ? "Not reachable" : cluster ? "Connected" : "Connecting";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={switching}
        aria-label={`Cluster context ${currentContext || "unknown"}: ${status}`}
        className="bg-card hover:bg-surface focus-visible:ring-ring/50 flex h-9 max-w-36 items-center gap-2 rounded-full px-3.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 sm:max-w-56 lg:max-w-44"
      >
        {switching ? (
          <Loader2 className="text-muted-foreground size-3.5 shrink-0 animate-spin" />
        ) : (
          <Server className="text-muted-foreground hidden size-3.5 shrink-0 sm:block" />
        )}
        <span className="truncate">{currentContext || "No context"}</span>
        <span
          title={status}
          className={cn(
            "size-2 shrink-0 rounded-full",
            error ? "bg-destructive" : cluster ? "bg-lime-500" : "bg-muted-foreground/40",
          )}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-muted-foreground text-xs">Kubeconfig contexts</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {contexts.map((ctx) => (
          <DropdownMenuItem key={ctx.name} onSelect={() => handleContextChange(ctx.name)}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-xs font-medium">{ctx.name}</span>
              <span className="text-muted-foreground truncate text-[11px]">{ctx.cluster}</span>
            </span>
            {ctx.name === currentContext && <Check aria-label="Active" />}
          </DropdownMenuItem>
        ))}
        {contexts.length > 0 && <DropdownMenuSeparator />}
        <div className="text-muted-foreground px-2 py-1.5 text-[11px] break-words">
          {error ??
            (active ? `${status}, default namespace ${active.namespace || "default"}` : "No contexts available")}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
