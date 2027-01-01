"use client";

import { Activity, Box, CircleAlert, Clock, Container, Layers, Network, RefreshCw, Server } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ClusterData } from "@/hooks/use-cluster-data";
import type { ResourceEvent } from "@/lib/api-client";
import { formatDateTime, formatTimeAgo } from "@/lib/k8s-format";

const KIND_ICONS: Record<string, React.ElementType> = {
  Pod: Container,
  Service: Network,
  Ingress: Network,
  Deployment: Layers,
  ReplicaSet: Layers,
  StatefulSet: Layers,
  DaemonSet: Layers,
  Node: Server,
};

export function ActivityFeed({ events: source }: { events: ClusterData<ResourceEvent[]> }) {
  const { data: events, error, loading, refreshing, refresh } = source;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">Cluster Events</CardTitle>
        <CardDescription>Latest events reported by Kubernetes</CardDescription>
        <CardAction>
          <Button
            variant="ghost"
            size="icon"
            onClick={refresh}
            disabled={refreshing}
            className="size-8 shrink-0"
            aria-label="Refresh events"
          >
            <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
          {loading ? (
            Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)
          ) : error && !events ? (
            <div className="text-muted-foreground flex h-32 flex-col items-center justify-center gap-1.5 text-center text-xs">
              <CircleAlert className="text-destructive size-5" />
              {error}
            </div>
          ) : !events?.length ? (
            <div className="text-muted-foreground flex h-32 flex-col items-center justify-center gap-1.5 text-xs">
              <Activity className="size-5 opacity-50" />
              No recent events
            </div>
          ) : (
            events.slice(0, 50).map((event) => {
              const Icon = KIND_ICONS[event.involvedObject.kind] ?? Box;
              const isWarning = event.type === "Warning";
              return (
                <div key={event.id} className="bg-surface flex items-start gap-3 rounded-2xl p-3">
                  <div className="bg-foreground/6 mt-0.5 shrink-0 rounded-full p-2.5">
                    <Icon className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={
                          isWarning
                            ? "bg-highlight text-highlight-foreground h-4.5 border-transparent px-1.5 text-[10px]"
                            : "h-4.5 px-1.5 text-[10px]"
                        }
                      >
                        {event.reason}
                      </Badge>
                      <span className="text-muted-foreground text-[10px]">
                        {event.involvedObject.namespace || "cluster"}
                      </span>
                      <span
                        className="text-muted-foreground ml-auto flex items-center gap-1 text-[10px]"
                        title={formatDateTime(event.timestamp)}
                      >
                        <Clock className="size-3" />
                        {formatTimeAgo(event.timestamp)}
                      </span>
                    </div>
                    <p className="truncate text-xs font-semibold" title={event.involvedObject.name}>
                      {event.involvedObject.kind}/{event.involvedObject.name}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-[11px] leading-tight break-words">
                      {event.message}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}
