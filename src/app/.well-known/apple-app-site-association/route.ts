import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** iOS Universal Links association (requires APPLE_TEAM_ID). */
export async function GET() {
  const details = env.APPLE_TEAM_ID
    ? [
        {
          appIDs: [`${env.APPLE_TEAM_ID}.${env.IOS_BUNDLE_ID}`],
          components: [{ "/": "*" }],
        },
      ]
    : [];
  return NextResponse.json(
    { applinks: { details } },
    { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } }
  );
}
