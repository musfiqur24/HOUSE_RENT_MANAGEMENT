import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getOpenApiDocument } from "@/modules/mobile/openapi";

export const dynamic = "force-dynamic";

/** GET /api/mobile/v1/docs - OpenAPI contract, disabled in production. */
export async function GET() {
  if (env.NODE_ENV === "production") return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(getOpenApiDocument());
}
