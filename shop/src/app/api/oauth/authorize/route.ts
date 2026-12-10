import { auth } from "@/auth";
import { requireStaff } from "@/lib/require-staff";
import { isActiveAdmin, oauthConfig, originOf, REDIRECT_URI, sign } from "@/lib/mcp/oauth";

const FIELDS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state"] as const;

function page(body: string, status = 200) {
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connect Claude</title>
<body style="font-family:sans-serif;max-width:420px;margin:48px auto;padding:0 20px;color:#1e2833">${body}</body>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "frame-ancestors 'none'",
      },
    }
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function invalid(p: URLSearchParams) {
  const cfg = oauthConfig();
  return (
    !cfg ||
    p.get("response_type") !== "code" ||
    p.get("client_id") !== cfg.clientId ||
    p.get("redirect_uri") !== REDIRECT_URI ||
    p.get("code_challenge_method") !== "S256" ||
    !p.get("code_challenge")
  );
}

async function adminId() {
  const user = requireStaff(await auth());
  return user?.id && (await isActiveAdmin(user.id)) ? user.id : null;
}

const loginFirst = () =>
  page(
    `<h2>Log in first</h2><p>Log in to the shop app as an admin <a href="/login" target="_blank">here</a>, then reload this page.</p>`,
    401
  );

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (invalid(params)) return page("<h2>Invalid connection request</h2>", 400);
  if (!(await adminId())) return loginFirst();

  const hidden = FIELDS.map(
    (f) => `<input type="hidden" name="${f}" value="${escapeHtml(params.get(f) ?? "")}">`
  ).join("");
  return page(`<h2>Let Claude use your shop app?</h2>
<p>It will be able to read customers and jobs, create customers, vehicles and work orders, and create and send invoices.</p>
<p>You will be returned to <strong>claude.ai</strong>.</p>
<form method="post">${hidden}
<button style="background:#d4af37;border:0;border-radius:6px;padding:14px 28px;font-size:16px;font-weight:700">Allow</button></form>`);
}

export async function POST(req: Request) {
  // Reject cross-site form posts (the session cookie is also SameSite=Lax).
  if (req.headers.get("origin") !== originOf(req)) return page("<h2>Request blocked</h2>", 403);

  const form = await req.formData();
  const params = new URLSearchParams();
  for (const f of FIELDS) params.set(f, String(form.get(f) ?? ""));
  if (invalid(params)) return page("<h2>Invalid connection request</h2>", 400);

  const userId = await adminId();
  if (!userId) return loginFirst();

  const target = new URL(REDIRECT_URI);
  target.searchParams.set("code", sign("code", userId, { cc: params.get("code_challenge")! }));
  if (params.get("state")) target.searchParams.set("state", params.get("state")!);
  return Response.redirect(target, 303);
}
