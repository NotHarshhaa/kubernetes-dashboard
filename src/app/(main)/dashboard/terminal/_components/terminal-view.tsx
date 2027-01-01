"use client";

import { RefreshCw, SquareTerminal } from "lucide-react";
import { useState } from "react";
import { LazyTerminal } from "@/app/(main)/dashboard/_components/lazy-terminal";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";

interface FieldProps {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

function TargetSelect({ label, value, options, onChange }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full text-xs" aria-label={label}>
          <SelectValue placeholder={`Select ${label.toLowerCase()}`} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option} className="text-xs">
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function TerminalView() {
  // A refresh in the background could replace the pod behind a session in use, so it is manual here.
  const { data, error, loading, refreshing, refresh } = useClusterData(() => apiClient.getPods(), { auto: false });
  const [chosen, setChosen] = useState<{ namespace?: string; pod?: string; container?: string }>({});

  // Only running pods can run commands.
  const pods = (data ?? []).filter((pod) => pod.phase === "Running");
  const namespaces = [...new Set(pods.map((pod) => pod.namespace))].sort();
  const namespace = namespaces.includes(chosen.namespace ?? "") ? chosen.namespace : pods[0]?.namespace;
  const podsInNamespace = pods.filter((pod) => pod.namespace === namespace);
  const pod = podsInNamespace.find((p) => p.name === chosen.pod) ?? podsInNamespace[0];
  const containers = (pod?.containers ?? []).map((c) => c.name);
  const container = containers.includes(chosen.container ?? "") ? chosen.container : containers[0];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Web Terminal" description="Run commands inside a running container">
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
          Refresh pods
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Target</CardTitle>
          <CardDescription className="text-xs">The container needs a shell at /bin/sh</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          {loading ? (
            Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-13" />)
          ) : (
            <>
              <TargetSelect
                label="Namespace"
                value={namespace ?? ""}
                options={namespaces}
                onChange={(value) => setChosen({ namespace: value })}
              />
              <TargetSelect
                label="Pod"
                value={pod?.name ?? ""}
                options={podsInNamespace.map((p) => p.name)}
                onChange={(value) => setChosen({ namespace, pod: value })}
              />
              <TargetSelect
                label="Container"
                value={container ?? ""}
                options={containers}
                onChange={(value) => setChosen({ namespace, pod: pod?.name, container: value })}
              />
            </>
          )}
        </CardContent>
      </Card>

      {pod && container ? (
        <LazyTerminal
          key={`${pod.namespace}/${pod.name}/${container}`}
          podName={pod.name}
          namespace={pod.namespace}
          container={container}
          height="480px"
        />
      ) : (
        data && (
          <Card>
            <CardContent className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-xs">
              <SquareTerminal className="size-6 opacity-50" />
              No running pods
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
}
