import { type NextRequest, NextResponse } from "next/server";

import { listIngresses } from "@/lib/cluster-data";
import { errorResponse, getNamespaceParam } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await listIngresses(request, getNamespaceParam(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
