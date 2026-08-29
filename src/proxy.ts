import { NextResponse, type NextRequest } from "next/server";
import {
  endpointPolicy,
  FixedWindowEndpointLimiter,
  type EndpointRateLimitDecision,
} from "@/lib/endpoint-rate-limit";
import { clientIp } from "@/lib/rate-limit";

const limiter = new FixedWindowEndpointLimiter();

function applyRateHeaders(
  response: NextResponse,
  decision: EndpointRateLimitDecision,
): NextResponse {
  response.headers.set("RateLimit-Limit", String(decision.limit));
  response.headers.set("RateLimit-Remaining", String(decision.remaining));
  response.headers.set("RateLimit-Reset", String(decision.resetAfterSeconds));
  return response;
}

/**
 * Covers every Route Handler, the roster export, and every Server Action.
 * Static assets and ordinary page reads do not execute application endpoints
 * and are deliberately outside the matcher.
 */
export function proxy(request: NextRequest): NextResponse {
  const policy = endpointPolicy(request.method);
  const requestKind = request.headers.has("next-action")
    ? "server-action"
    : request.nextUrl.pathname.startsWith("/api/")
      ? "api"
      : "export";
  const decision = limiter.consume(
    `${clientIp(request.headers)}:${requestKind}:${request.method}`,
    policy,
  );

  if (!decision.allowed) {
    const response = NextResponse.json(
      { error: "Too many requests. Please wait and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(decision.retryAfterSeconds) },
      },
    );
    return applyRateHeaders(response, decision);
  }

  return applyRateHeaders(NextResponse.next(), decision);
}

export const config = {
  matcher: [
    "/api/:path*",
    "/admin/registrations/export",
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.[^/]+$).*)",
      has: [{ type: "header", key: "next-action" }],
    },
  ],
};
