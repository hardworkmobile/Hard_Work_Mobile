import { createHash } from "crypto";
import { isActiveAdmin, oauthConfig, REDIRECT_URI, safeEqual, sign, TTL, verify } from "@/lib/mcp/oauth";

const noStore = { "Cache-Control": "no-store" };
const error = (code: string, status = 400) => Response.json({ error: code }, { status, headers: noStore });

export async function POST(req: Request) {
  const cfg = oauthConfig();
  if (!cfg) return new Response("Not found", { status: 404 });

  const form = new URLSearchParams(await req.text());
  let id = form.get("client_id") ?? "";
  let secret = form.get("client_secret") ?? "";
  const basic = req.headers.get("authorization")?.match(/^Basic (.+)$/i);
  if (basic) {
    const [u, ...p] = Buffer.from(basic[1], "base64").toString().split(":");
    id = decodeURIComponent(u);
    secret = decodeURIComponent(p.join(":"));
  }
  if (!safeEqual(id, cfg.clientId) || !safeEqual(secret, cfg.clientSecret)) return error("invalid_client", 401);

  let userId: string;
  if (form.get("grant_type") === "authorization_code") {
    const claims = verify(form.get("code") ?? "", "code");
    const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url");
    if (!claims?.cc || claims.cc !== challenge || form.get("redirect_uri") !== REDIRECT_URI) {
      return error("invalid_grant");
    }
    userId = claims.sub;
  } else if (form.get("grant_type") === "refresh_token") {
    const claims = verify(form.get("refresh_token") ?? "", "refresh");
    if (!claims) return error("invalid_grant");
    userId = claims.sub;
  } else {
    return error("unsupported_grant_type");
  }

  if (!(await isActiveAdmin(userId))) return error("invalid_grant");

  return Response.json(
    {
      access_token: sign("access", userId),
      token_type: "Bearer",
      expires_in: TTL.access,
      refresh_token: sign("refresh", userId),
    },
    { headers: noStore }
  );
}
