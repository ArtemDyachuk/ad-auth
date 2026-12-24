import { handlers } from "../../../../auth";

export const runtime = "nodejs";

function betterAuthGoogleCallback(request: Request) {
  const url = new URL(request.url);
  url.pathname = "/api/auth/callback/google";
  return new Request(url, request);
}

export function GET(request: Request) {
  return handlers.GET(betterAuthGoogleCallback(request));
}

export function POST(request: Request) {
  return handlers.POST(betterAuthGoogleCallback(request));
}
