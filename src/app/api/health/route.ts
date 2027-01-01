import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Liveness of the dashboard itself. A cluster outage must not make Kubernetes restart the dashboard.
export function GET() {
  return NextResponse.json({ status: "ok" });
}
