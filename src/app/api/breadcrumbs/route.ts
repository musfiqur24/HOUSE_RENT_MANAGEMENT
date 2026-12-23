import { getCurrentUser } from "@/lib/current-user";
import { resolveBreadcrumbTrail } from "@/modules/breadcrumbs/resolve";

export const dynamic = "force-dynamic";

/** Resolves the breadcrumb trail (labels and hrefs) for a pathname. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false }, { status: 401 });
  const path = new URL(request.url).searchParams.get("path") || "";
  if (!path.startsWith("/") || path.length > 300) return Response.json({ ok: false }, { status: 400 });
  return Response.json({ ok: true, items: await resolveBreadcrumbTrail(path) });
}
