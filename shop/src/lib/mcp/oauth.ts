// Minimal OAuth 2.1 (code + PKCE) for the single Claude connector client.
// Off unless MCP_CLIENT_ID and MCP_CLIENT_SECRET are set. Tokens are signed,
// not stored: changing MCP_CLIENT_SECRET revokes every one of them.
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db";

export const REDIRECT_URI = "https://claude.ai/api/mcp/auth_callback";

export function oauthConfig() {
  const clientId = process.env.MCP_CLIENT_ID ?? "";
  const clientSecret = process.env.MCP_CLIENT_SECRET ?? "";
  const authSecret = process.env.AUTH_SECRET ?? "";
  if (!clientId || clientSecret.length < 32 || !authSecret) return null;
  return { clientId, clientSecret, key: createHmac("sha256", authSecret).update(clientSecret).digest() };
}

export function originOf(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export function safeEqual(a: string, b: string) {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

type TokenType = "code" | "access" | "refresh";
type Claims = { typ: TokenType; sub: string; exp: number; cc?: string };

export const TTL = { code: 60, access: 60 * 60, refresh: 60 * 60 * 24 * 30 } as const;

export function sign(typ: TokenType, sub: string, extra: { cc?: string } = {}) {
  const cfg = oauthConfig();
  if (!cfg) throw new Error("Connector is not configured");
  const claims: Claims = { typ, sub, exp: Math.floor(Date.now() / 1000) + TTL[typ], ...extra };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${createHmac("sha256", cfg.key).update(body).digest("base64url")}`;
}

export function verify(token: string, typ: TokenType): Claims | null {
  const cfg = oauthConfig();
  if (!cfg) return null;
  const [body, mac, rest] = token.split(".");
  if (!body || !mac || rest !== undefined) return null;
  if (!safeEqual(mac, createHmac("sha256", cfg.key).update(body).digest("base64url"))) return null;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as Claims;
  if (claims.typ !== typ || claims.exp < Date.now() / 1000) return null;
  return claims;
}

/** The connector acts for an active ADMIN only; deactivating them cuts it off. */
export async function isActiveAdmin(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { active: true, role: true } });
  return !!user?.active && user.role === "ADMIN";
}
