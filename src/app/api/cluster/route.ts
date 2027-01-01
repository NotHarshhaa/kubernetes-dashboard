import { type NextRequest, NextResponse } from "next/server";

import { getClusterInfo } from "@/lib/cluster-data";
import { errorResponse } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await getClusterInfo(request));
  } catch (error) {
    return errorResponse(error);
  }
}
