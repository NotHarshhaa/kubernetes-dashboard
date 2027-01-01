"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PodContainer } from "@/lib/k8s-store";

interface ContainerSelectProps {
  containers: PodContainer[];
  value: string;
  onValueChange: (name: string) => void;
}

/** Lets the user pick a container. Renders nothing for pods that have only one. */
export function ContainerSelect({ containers, value, onValueChange }: ContainerSelectProps) {
  if (containers.length < 2) return null;
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger size="sm" className="w-44 text-xs" aria-label="Container">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {containers.map((container) => (
          <SelectItem key={container.name} value={container.name} className="text-xs">
            {container.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
