import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="bg-highlight text-highlight-foreground rounded-full px-4 py-1 text-sm">404</p>
      <h1 className="text-5xl font-light tracking-tight">Page not found</h1>
      <p className="text-muted-foreground text-sm">There is no screen at this address.</p>
      <Button asChild className="mt-2 h-10 px-5">
        <Link prefetch={false} replace href="/dashboard/overview">
          <ArrowLeft />
          Back to the dashboard
        </Link>
      </Button>
    </main>
  );
}
