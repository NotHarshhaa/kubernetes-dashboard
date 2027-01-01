"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { CHART_COLORS } from "@/lib/chart-colors";

import type { UsageSample } from "./use-node-usage";

const chartConfig = {
  cpu: { label: "CPU %", color: CHART_COLORS.first },
  memory: { label: "Memory %", color: CHART_COLORS.second },
} satisfies ChartConfig;

export function UsageChart({ history, className }: { history: UsageSample[]; className?: string }) {
  // A single sample has no line to draw, so show it as a dot.
  const dot = history.length < 2;
  return (
    <ChartContainer config={chartConfig} className={className}>
      <AreaChart data={history} margin={{ left: -12, right: 12, top: 4 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="time" tickLine={false} axisLine={false} tickMargin={8} minTickGap={40} />
        <YAxis domain={[0, 100]} tickCount={5} tickLine={false} axisLine={false} unit="%" width={52} />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <ChartLegend content={<ChartLegendContent />} />
        {(["memory", "cpu"] as const).map((key) => (
          <Area
            key={key}
            dataKey={key}
            type="linear"
            fill={`var(--color-${key})`}
            fillOpacity={0.1}
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            dot={dot}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}
