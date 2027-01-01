"use client";

import { Container, Database, Globe, Network, RefreshCw, Search, Server } from "lucide-react";
import { useState } from "react";
import { LoadError } from "@/app/(main)/dashboard/_components/load-error";
import { PageHeader } from "@/app/(main)/dashboard/_components/page-header";
import { useNamespaces } from "@/app/(main)/dashboard/_components/use-namespaces";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";

import {
  buildTopology,
  findConnected,
  type TopologyKind,
  type TopologyNode,
  type TopologyStatus,
} from "./build-topology";

const kindIcon: Record<TopologyKind, React.ElementType> = {
  Ingress: Globe,
  Service: Network,
  Workload: Database,
  Pod: Container,
  Node: Server,
};

const statusClass: Record<TopologyStatus, string> = {
  healthy: "border-transparent bg-surface",
  warning: "border-muted-foreground/60 border-dashed bg-surface",
  error: "border-highlight bg-highlight/20",
};

const statusDot: Record<TopologyStatus, string> = {
  healthy: "bg-foreground",
  warning: "bg-muted-foreground",
  error: "bg-highlight",
};

const LAYERS: { kind: TopologyKind; label: string }[] = [
  { kind: "Ingress", label: "Ingress" },
  { kind: "Service", label: "Services" },
  { kind: "Workload", label: "Workloads" },
  { kind: "Pod", label: "Pods" },
  { kind: "Node", label: "Nodes" },
];

export function TopologyView() {
  const namespaces = useNamespaces();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedNamespace, setSelectedNamespace] = useState("all");

  const { data, error, loading, refreshing, refresh } = useClusterData(
    async () => {
      const [ingresses, services, workloads, nodes] = await Promise.all([
        apiClient.getIngresses(selectedNamespace),
        apiClient.getServices(selectedNamespace),
        apiClient.getWorkloads(selectedNamespace),
        apiClient.getNodes(),
      ]);
      return buildTopology({ ingresses, services, nodes, ...workloads });
    },
    { key: selectedNamespace },
  );

  const nodes = data ?? [];
  const selectedNode = nodes.find((node) => node.id === selectedId);
  const connected = selectedNode && findConnected(nodes, selectedNode.id);
  const matches = (node: TopologyNode) => node.name.toLowerCase().includes(searchTerm.trim().toLowerCase());

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <PageHeader title="Topology" description="Select a resource to see what it depends on and what depends on it">
        <div className="relative">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
          <Input
            placeholder="Filter resources..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 w-52 pl-8 text-xs"
          />
        </div>
        <Select value={selectedNamespace} onValueChange={setSelectedNamespace}>
          <SelectTrigger size="sm" className="w-60">
            <span className="text-muted-foreground">Namespace:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            <SelectItem value="all">All namespaces</SelectItem>
            {namespaces.map((ns) => (
              <SelectItem key={ns} value={ns} className="text-xs">
                {ns}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={refreshing ? "animate-spin" : ""} />
          Refresh
        </Button>
      </PageHeader>

      <LoadError error={error} onRetry={refresh} retrying={refreshing} />

      {/* Layer columns */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {LAYERS.map((layer) => {
          const layerNodes = nodes
            .filter((n) => n.kind === layer.kind && matches(n))
            // Bring the connected resources of a selection to the top.
            .sort((a, b) => Number(connected?.has(b.id) ?? 0) - Number(connected?.has(a.id) ?? 0));
          const Icon = kindIcon[layer.kind];
          return (
            <Card key={layer.kind} className="min-h-48 min-w-0">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-xs font-semibold">
                  <Icon className="text-primary size-3.5" />
                  {layer.label}
                  <Badge variant="outline" className="ml-auto text-[10px]">
                    {layerNodes.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex max-h-96 flex-col gap-2 overflow-y-auto py-1">
                {loading ? (
                  Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-11 shrink-0" />)
                ) : layerNodes.length === 0 ? (
                  <div className="text-muted-foreground py-6 text-center text-[11px]">
                    {error ? "Could not be loaded" : "No resources"}
                  </div>
                ) : (
                  layerNodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      aria-pressed={selectedId === node.id}
                      onClick={() => setSelectedId(selectedId === node.id ? null : node.id)}
                      className={`focus-visible:ring-ring/50 flex items-start gap-2 rounded-xl border px-3 py-2 text-left transition-opacity outline-none focus-visible:ring-3 ${statusClass[node.status]} ${
                        selectedId === node.id
                          ? "ring-primary/50 ring-2"
                          : connected && !connected.has(node.id)
                            ? "opacity-35"
                            : ""
                      }`}
                    >
                      <span
                        className={`mt-1 size-1.5 shrink-0 rounded-full ${statusDot[node.status]}`}
                        title={node.status}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="text-foreground block truncate text-[11px] font-semibold" title={node.name}>
                          {node.name}
                        </span>
                        {node.kind !== "Node" && (
                          <span className="text-muted-foreground block truncate text-[10px]">
                            {node.kind === "Workload" && `${node.resourceKind} • `}
                            {node.namespace}
                          </span>
                        )}
                      </span>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {selectedNode && <TopologyDetails node={selectedNode} nodes={nodes} onSelect={setSelectedId} />}
    </div>
  );
}

interface TopologyDetailsProps {
  node: TopologyNode;
  nodes: TopologyNode[];
  onSelect: (id: string) => void;
}

function TopologyDetails({ node, nodes, onSelect }: TopologyDetailsProps) {
  const Icon = kindIcon[node.kind];
  const links = [
    { label: "Used by", items: nodes.filter((n) => n.targetIds.includes(node.id)) },
    { label: "Depends on", items: nodes.filter((n) => node.targetIds.includes(n.id)) },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="rounded-full text-primary flex size-9 shrink-0 items-center justify-center bg-foreground/8">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-sm break-all">{node.name}</CardTitle>
            <CardDescription className="text-xs">
              {node.resourceKind}
              {node.namespace && ` • ${node.namespace}`}
            </CardDescription>
          </div>
          <Badge variant="outline" className={`ml-auto gap-1 text-[10px] capitalize ${statusClass[node.status]}`}>
            <span className={`size-1.5 rounded-full ${statusDot[node.status]}`} />
            {node.status}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 text-xs md:grid-cols-3">
        <div className="bg-surface rounded-xl p-3">
          <h3 className="text-muted-foreground mb-1 text-[11px] font-medium">Details</h3>
          <p className="leading-snug break-words">{node.detail}</p>
        </div>
        {links.map(({ label, items }) => (
          <div key={label} className="bg-surface min-w-0 rounded-xl p-3">
            <h3 className="text-muted-foreground mb-1.5 text-[11px] font-medium">
              {label} ({items.length})
            </h3>
            <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
              {items.length === 0 && <span className="text-muted-foreground text-[11px]">Nothing</span>}
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="hover:text-primary focus-visible:ring-ring/50 flex min-w-0 items-center gap-1.5 rounded text-left text-[11px] transition-colors outline-none focus-visible:ring-3"
                >
                  <span className={`size-1.5 shrink-0 rounded-full ${statusDot[item.status]}`} />
                  <span className="truncate">
                    {item.resourceKind}/{item.name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
