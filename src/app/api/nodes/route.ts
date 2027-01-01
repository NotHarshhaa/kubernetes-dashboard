import { type NextRequest, NextResponse } from "next/server";

import { listNodes } from "@/lib/cluster-data";
import { errorResponse } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await listNodes(request));
  } catch (error) {
    return errorResponse(error);
  }
}
