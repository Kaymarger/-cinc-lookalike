import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifySession } from "@/lib/agent-auth";
import { officeGate } from "@/lib/office-gate";

export async function proxy(request: NextRequest) {
  const decision = officeGate(request.nextUrl.pathname, request.method);
  if (decision === "public" || decision === "open") return NextResponse.next();

  const ok = await verifySession(request.cookies.get(COOKIE_NAME)?.value);
  if (ok) return NextResponse.next();

  if (decision === "api") {
    return NextResponse.json({ ok: false, message: "Sign in required." }, { status: 401 });
  }

  const { pathname } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.pathname = "/agent/login";
  url.search = "";
  url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/agent",
    "/agent/:path*",
    "/dashboard/spa",
    "/dashboard/spa/:path*",
    "/dashboard/sellersuite",
    "/dashboard/sellersuite/:path*",
    "/dashboard/landing",
    "/dashboard/landing/:path*",
    "/dashboard/settings",
    "/dashboard/settings/:path*",
    "/dashboard/pages",
    "/dashboard/pages/:path*",
    "/dashboard/reports",
    "/dashboard/reports/:path*",
    "/account/ai-seo",
    "/api/leads",
    "/api/leads/:path*",
    "/api/office/:path*",
  ],
};
