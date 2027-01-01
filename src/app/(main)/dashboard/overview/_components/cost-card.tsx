"use client";

import { StatCard } from "@/app/(main)/dashboard/_components/stat-card";
import { useClusterData } from "@/hooks/use-cluster-data";
import { apiClient } from "@/lib/api-client";

const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);

export function CostCard() {
  const { data, error } = useClusterData(() => apiClient.getFinOpsData(), { auto: false });
  const inUse = data ? Math.max(0, data.clusterMonthlySpend - data.idleSpend) : 0;
  const share = data && data.clusterMonthlySpend > 0 ? (inUse / data.clusterMonthlySpend) * 100 : 0;

  return (
    <StatCard
      label="Estimated cost"
      href="/dashboard/finops"
      value={data ? money(data.clusterMonthlySpend) : error ? "Unknown" : undefined}
      unit={data && "a month"}
      note={!data && error}
    >
      {data && (
        <div className="flex gap-1">
          <div className="min-w-16" style={{ width: `${share}%` }}>
            <div className="bg-primary h-8 rounded-lg" />
            <p className="mt-1.5 text-xs whitespace-nowrap">In use {money(inUse)}</p>
          </div>
          <div className="min-w-16 flex-1">
            <div className="hatch bg-foreground/5 h-8 rounded-lg" />
            <p className="text-muted-foreground mt-1.5 text-right text-xs whitespace-nowrap">
              Free {money(data.idleSpend)}
            </p>
          </div>
        </div>
      )}
    </StatCard>
  );
}
