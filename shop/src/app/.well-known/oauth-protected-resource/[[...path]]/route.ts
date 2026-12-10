import { oauthConfig, originOf } from "@/lib/mcp/oauth";

export async function GET(req: Request) {
  if (!oauthConfig()) return new Response("Not found", { status: 404 });
  const origin = originOf(req);
  return Response.json({ resource: `${origin}/api/mcp`, authorization_servers: [origin] });
}
