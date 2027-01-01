import { type NextRequest, NextResponse } from "next/server";

import { type ActionRequest, runAction } from "@/lib/k8s-actions";
import { errorResponse, RequestError } from "@/lib/k8s-client";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as ActionRequest | null;
    if (!body?.action) throw new RequestError("action is required");
    return NextResponse.json({ success: true, message: await runAction(request, body) });
  } catch (error) {
    return errorResponse(error);
  }
}
