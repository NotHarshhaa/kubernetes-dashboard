"use client";

import { ArrowUp, ShipWheel, Sparkles } from "lucide-react";
import { useState } from "react";

import { AiDiagnosticsDialog, toDiagnosticRequest } from "@/app/(main)/dashboard/_components/ai-diagnostics-dialog";
import { getClusterUsage } from "@/app/(main)/dashboard/_components/use-node-usage";
import { useAuth } from "@/contexts/auth-context";
import type { DiagnosticRequest } from "@/lib/ai-diagnostics";
import type { NodeResources, Pod } from "@/lib/api-client";

interface HeroCardProps {
  usage: NodeResources | undefined;
  /** Pods that need attention. Undefined while loading. */
  failingPods: Pod[] | undefined;
  isUnreachable: boolean;
}

export function HeroCard({ usage, failingPods, isUnreachable }: HeroCardProps) {
  const { user } = useAuth();
  const [request, setRequest] = useState<DiagnosticRequest | null>(null);
  const totals = usage && getClusterUsage(usage);
  const pod = failingPods?.[0];
  const kind = usage?.source === "requests" ? "reserved" : "in use";

  return (
    <section
      aria-label="Cluster state"
      className="relative isolate flex min-h-112 flex-col justify-between overflow-hidden rounded-2xl bg-neutral-950 p-4.5 text-white"
    >
      {/* Artwork: a glass orb with the Kubernetes wheel, over a lime glow. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-radial-[at_65%_30%] from-lime-300 from-30% via-lime-500 via-55% to-neutral-950 to-85%" />
        <div className="absolute top-8 -right-10 size-72 rounded-full bg-radial-[at_35%_25%] from-white/90 via-lime-300/50 via-35% to-lime-700/70 shadow-2xl inset-ring-2 inset-ring-white/50">
          <ShipWheel className="absolute inset-8 size-56 text-lime-950/45" strokeWidth={0.75} />
          <div className="absolute top-7 left-12 h-10 w-20 -rotate-30 rounded-full bg-white/70 blur-md" />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-neutral-950 from-35% to-transparent" />
      </div>

      <dl className="flex flex-col gap-3 text-neutral-950">
        {[
          [`CPU ${kind}`, totals?.cpu],
          [`Memory ${kind}`, totals?.memory],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-medium">{label}</dt>
            <dd className="text-4xl font-light tracking-tight">
              {value === undefined ? "--" : `${Math.round(Number(value))}%`}
            </dd>
          </div>
        ))}
      </dl>

      <div>
        <p className="text-sm text-white/80">{user ? `Hello, ${user.name}!` : "Hello!"}</p>
        <p className="mt-1 mb-4 text-2xl leading-tight font-light text-balance">
          {isUnreachable
            ? "Your cluster cannot be reached"
            : failingPods === undefined
              ? "Checking on your cluster"
              : pod
                ? `${failingPods.length} ${failingPods.length === 1 ? "pod needs" : "pods need"} your attention`
                : "Everything is running smoothly today"}
        </p>
        {pod && (
          <button
            type="button"
            onClick={() => setRequest(toDiagnosticRequest(pod))}
            className="group flex w-full items-center gap-2.5 rounded-full bg-white/15 p-1.5 pl-4 text-left text-sm backdrop-blur-md transition-colors outline-none hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-lime-300/60"
          >
            <Sparkles className="size-4 shrink-0 text-lime-300" />
            <span className="min-w-0 flex-1 truncate">Diagnose {pod.name}</span>
            <span className="bg-highlight text-highlight-foreground flex size-9 shrink-0 items-center justify-center rounded-full">
              <ArrowUp className="size-4" />
            </span>
          </button>
        )}
      </div>
      <AiDiagnosticsDialog request={request} onClose={() => setRequest(null)} />
    </section>
  );
}
