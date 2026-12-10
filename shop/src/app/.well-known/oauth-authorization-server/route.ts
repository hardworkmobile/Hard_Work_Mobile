import { oauthConfig, originOf } from "@/lib/mcp/oauth";

export async function GET(req: Request) {
  if (!oauthConfig()) return new Response("Not found", { status: 404 });
  const origin = originOf(req);
  return Response.json({
    issuer: origin,
    authorization_endpoint: `${origin}/api/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
  });
}
