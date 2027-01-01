import { type NextRequest, NextResponse } from "next/server";

import { listNamespaces } from "@/lib/cluster-data";
import { errorResponse } from "@/lib/k8s-client";

export async function GET(request: NextRequest) {
  try {
    return NextResponse.json(await listNamespaces(request));
  } catch (error) {
    return errorResponse(error);
  }
}
