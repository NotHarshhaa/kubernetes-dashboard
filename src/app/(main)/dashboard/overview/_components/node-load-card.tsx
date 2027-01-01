import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NodeResources } from "@/lib/api-client";

const MAX_NODES = 7;

/** CPU above and memory below a shared middle line, for the busiest nodes. */
export function NodeLoadCard({ data, error }: { data: NodeResources | undefined; error: string | null }) {
  const nodes = [...(data?.nodes ?? [])]
    .sort((a, b) => b.cpu.percentage + b.memory.percentage - a.cpu.percentage - a.memory.percentage)
    .slice(0, MAX_NODES);
  const height = (percentage: number) => `${Math.min(100, Math.max(8, percentage))}%`;

  return (
    <Card className="min-w-0 gap-3 px-4.5">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h2 className="text-base">Node load</h2>
        <div className="text-muted-foreground flex gap-3 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="bg-primary h-2 w-4 rounded-full" />
            CPU
          </span>
          <span className="flex items-center gap-1.5">
            <span className="bg-highlight h-2 w-4 rounded-full" />
            Memory
          </span>
        </div>
      </div>
      {!data && error ? (
        <p className="text-muted-foreground flex h-36 items-center justify-center text-center text-xs">{error}</p>
      ) : !data ? (
        <Skeleton className="h-36 rounded-2xl" />
      ) : nodes.length === 0 ? (
        <p className="text-muted-foreground flex h-36 items-center justify-center text-xs">No nodes reported</p>
      ) : (
        <ul className="flex h-36 gap-2">
          {nodes.map((node) => {
            const cpu = Math.round(node.cpu.percentage);
            const memory = Math.round(node.memory.percentage);
            return (
              <li key={node.name} className="min-w-0 flex-1">
                <Tooltip>
                  <TooltipTrigger
                    aria-label={`${node.name}: CPU ${cpu}%, memory ${memory}%`}
                    className="focus-visible:ring-ring/50 flex h-full w-full flex-col items-center rounded-xl outline-none focus-visible:ring-3"
                  >
                    <span className="hatch bg-foreground/5 flex w-full max-w-12 flex-1 items-end overflow-hidden rounded-lg">
                      <span className="bg-primary w-full rounded-lg" style={{ height: height(cpu) }} />
                    </span>
                    <span className="hatch bg-foreground/5 mt-0.5 flex w-full max-w-12 flex-1 items-start overflow-hidden rounded-lg">
                      <span className="bg-highlight w-full rounded-lg" style={{ height: height(memory) }} />
                    </span>
                    <span className="text-muted-foreground mt-1 w-full truncate text-center text-[11px]" dir="rtl">
                      {node.name}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {node.name}: CPU {cpu}%, memory {memory}%
                  </TooltipContent>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
