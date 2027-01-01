"use client";

import { useState } from "react";
import { toast } from "sonner";

/** Runs a cluster change, reports its outcome and reloads the screen afterwards. */
export function useResourceAction(onDone: () => unknown) {
  const [pending, setPending] = useState<string | null>(null);

  const run = async (id: string, action: () => Promise<{ message: string }>): Promise<boolean> => {
    setPending(id);
    try {
      const { message } = await action();
      toast.success(message);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The action failed");
      return false;
    } finally {
      setPending(null);
      // Also after a failure: a partly completed action can have changed the cluster.
      onDone();
    }
  };

  return { pending, run };
}
