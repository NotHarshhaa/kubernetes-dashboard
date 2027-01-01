import { type NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/k8s-client";
import { runSecurityScan } from "@/lib/security-scan";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await runSecurityScan(request));
  } catch (error) {
    return errorResponse(error);
  }
}
