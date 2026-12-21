import { NextResponse, type NextRequest } from "next/server";
import { resolveAuthSecret, SESSION_COOKIE, verifySessionToken, type SessionPayload } from "@/lib/auth-token";

async function readSession(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return await verifySessionToken(token, process.env.AUTH_SECRET);
  } catch {
    return null;
  }
}

/** Routes that are only for the platform owner (defense in depth; pages also check the DB role). */
const SUPER_ADMIN_ONLY = ["/admin/admins", "/admin/sms", "/admin/settings"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  try {
    // Fail closed in production when AUTH_SECRET is missing/weak.
    resolveAuthSecret(process.env.AUTH_SECRET);
  } catch (error) {
    console.error("[proxy] auth configuration error:", error instanceof Error ? error.message : error);
    return new NextResponse("Authentication is misconfigured", { status: 500 });
  }

  const session = await readSession(request);

  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/change-password");
  const isAdmin = pathname.startsWith("/admin");
  const isPortal = pathname.startsWith("/portal");

  if ((isAdmin || isPortal) && !session) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (session?.mustChangePassword && pathname !== "/change-password") {
    return NextResponse.redirect(new URL("/change-password", request.url));
  }

  if (isAuthPage && session && !session.mustChangePassword) {
    const dest = session.role === "TENANT" ? "/portal/dashboard" : "/admin/dashboard";
    if (pathname === "/login") return NextResponse.redirect(new URL(dest, request.url));
  }

  if (isAdmin && session?.role === "TENANT") {
    return NextResponse.redirect(new URL("/portal/dashboard", request.url));
  }
  if (isPortal && session && session.role !== "TENANT") {
    return NextResponse.redirect(new URL("/admin/dashboard", request.url));
  }
  if (isAdmin && session && session.role !== "SUPER_ADMIN" && SUPER_ADMIN_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.redirect(new URL("/admin/dashboard", request.url));
  }

  // Tenant must have active tenancy
  if (isPortal && session?.role === "TENANT" && !session.tenancyId) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
