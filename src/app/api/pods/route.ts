import { type NextRequest, NextResponse } from "next/server";

import { listPods } from "@/lib/cluster-data";
import { errorResponse, getNamespaceParam } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await listPods(request, getNamespaceParam(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
