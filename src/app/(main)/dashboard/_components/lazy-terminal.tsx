"use client";

import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";

/** xterm.js needs the DOM, so it is only loaded in the browser. */
export const LazyTerminal = dynamic(() => import("./xterm-terminal").then((m) => m.XtermTerminal), {
  ssr: false,
  loading: () => (
    <div className="flex h-112 w-full flex-col items-center justify-center gap-2 rounded-xl bg-neutral-950 text-sm text-neutral-400">
      <Loader2 className="size-6 animate-spin" />
      Opening terminal...
    </div>
  ),
});
