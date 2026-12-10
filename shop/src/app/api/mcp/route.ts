// Private connector that lets Claude work in the shop app.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { isActiveAdmin, oauthConfig, originOf, verify } from "@/lib/mcp/oauth";
import { createShopServer } from "@/lib/mcp/server";

export async function POST(req: Request) {
  if (!oauthConfig()) return new Response("Not found", { status: 404 });

  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const claims = token ? verify(token, "access") : null;
  if (!claims || !(await isActiveAdmin(claims.sub))) {
    return new Response("Unauthorized", {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${originOf(req)}/.well-known/oauth-protected-resource/api/mcp"`,
      },
    });
  }

  const server = createShopServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}

// Stateless server: no event stream to open or session to delete.
const notAllowed = () => new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
