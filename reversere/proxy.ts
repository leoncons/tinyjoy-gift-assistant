import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Optional password gate. Set APP_PASSWORD to protect a public deployment:
 * without it anyone with the URL can edit saved deals and spend API credits.
 */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  const expected = `${process.env.APP_USERNAME || "admin"}:${password}`;
  const [scheme, token] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme?.toLowerCase() === "basic" && token) {
    const given = Buffer.from(token, "base64").toString("utf8");
    if (timingSafeEqual(digest(given), digest(expected))) return NextResponse.next();
  }
  return new NextResponse("Sign in required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="ReverseRE", charset="UTF-8"' },
  });
}

// Browsers fetch the manifest and icons without credentials, and Docker polls the health check.
export const config = {
  matcher: ["/((?!api/health|manifest\\.json|icons/|_next/static/).*)"],
};
