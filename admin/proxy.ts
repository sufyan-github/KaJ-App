import { NextResponse, type NextRequest } from "next/server";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Cloudflare serves a custom domain over plain HTTP too. Staff type their
 * password here, so send every such request to HTTPS before anything renders.
 */
export function proxy(request: NextRequest) {
  const url = new URL(request.url);
  if (LOCAL_HOSTS.has(url.hostname)) return NextResponse.next();
  if (url.protocol === "http:") {
    url.protocol = "https:";
    return NextResponse.redirect(url, 308);
  }
  const response = NextResponse.next();
  response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}
