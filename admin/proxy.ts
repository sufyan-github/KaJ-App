import { NextRequest, NextResponse } from "next/server";

import { pageCsp, storageOrigins } from "./lib/security-headers.ts";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Cloudflare serves a custom domain over plain HTTP too, so nothing may render
 * or accept a password there. Pages then get a fresh nonce and CSP (see
 * lib/security-headers).
 */
export function proxy(request: NextRequest) {
  const url = new URL(request.url);
  if (
    process.env.KAJ_FORCE_HTTPS === "1" &&
    url.protocol === "http:" &&
    !LOCAL_HOSTS.has(url.hostname)
  ) {
    url.protocol = "https:";
    return NextResponse.redirect(url, 308);
  }
  // API routes have their own static headers in next.config.ts.
  if (url.pathname.startsWith("/api/")) return NextResponse.next();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = pageCsp({
    nonce,
    dev: process.env.NODE_ENV === "development",
    storage: storageOrigins(process.env),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    "/api/:path*",
  ],
};
