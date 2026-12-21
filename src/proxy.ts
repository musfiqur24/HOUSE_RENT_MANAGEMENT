import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "hrms_session";
const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "dev-secret-change-me-please-123456");

async function readSession(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload as any;
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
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
