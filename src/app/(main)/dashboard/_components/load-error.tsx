"use client";

import { CircleAlert, RefreshCw } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface LoadErrorProps {
  error: string | null;
  onRetry: () => unknown;
  retrying?: boolean;
}

/** Explains a failed load. Renders nothing while there is no error. */
export function LoadError({ error, onRetry, retrying = false }: LoadErrorProps) {
  if (!error) return null;
  return (
    <Alert className="bg-highlight/35 rounded-2xl border-transparent px-4 py-3">
      <CircleAlert />
      <AlertTitle>Could not load the latest data</AlertTitle>
      <AlertDescription className="text-foreground/75 break-words">{error}</AlertDescription>
      <AlertAction>
        <Button size="sm" onClick={() => onRetry()} disabled={retrying}>
          <RefreshCw className={retrying ? "animate-spin" : ""} />
          Retry
        </Button>
      </AlertAction>
    </Alert>
  );
}
