"use client";

import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api-client";

/** Asks the server, because the page around it is built before anyone decides to run in demo mode. */
export function DemoBadge() {
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    apiClient
      .getContexts()
      .then((res) => setDemo(res.demo))
      .catch(() => {
        // The cluster menu already shows that the dashboard server does not answer.
      });
  }, []);

  if (!demo) return null;
  return <Badge className="bg-highlight text-highlight-foreground font-normal max-sm:hidden">Demo</Badge>;
}
