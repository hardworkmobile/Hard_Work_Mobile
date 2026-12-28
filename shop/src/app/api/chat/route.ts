import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CHAT_MODEL, chatEnabled, runTool, systemPrompt, TOOLS, type Ticket } from "@/lib/chat-assistant";
import { clientIp } from "@/lib/portal-codes";
import { PHONE } from "@/lib/marketing";

// The browser keeps only the visible conversation (text turns). Each call
// replays it, and the server runs the tool loop with Claude.

const MAX_TURNS = 40;        // messages per conversation
const MAX_CHARS = 1000;      // per message
const PER_IP = { n: 60, windowMs: 10 * 60 * 1000 };
const PER_DAY = 1500;        // calls per server instance per day — hard cost ceiling

const body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(MAX_CHARS * 2) })).min(1).max(MAX_TURNS),
}).strict();

const ipHits = new Map<string, { n: number; reset: number }>();
let day = { key: "", n: 0 };

function allow(ip: string) {
  const now = Date.now();
  const key = new Date().toISOString().slice(0, 10);
  if (day.key !== key) day = { key, n: 0 };
  if (++day.n > PER_DAY) return false;
  const h = ipHits.get(ip);
  if (!h || h.reset < now) { ipHits.set(ip, { n: 1, reset: now + PER_IP.windowMs }); if (ipHits.size > 5000) ipHits.clear(); return true; }
  return ++h.n <= PER_IP.n;
}

type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
type Msg = { role: "user" | "assistant"; content: string | Block[] };

const fallback = `Sorry, I'm having trouble right now. Please call or text James at ${PHONE}, or use the request form on this page.`;

async function callClaude(messages: Msg[]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: CHAT_MODEL, max_tokens: 600, system: systemPrompt(), tools: TOOLS, messages }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    console.error("[chat] anthropic", res.status, (await res.text()).slice(0, 300));
    return null;
  }
  return (await res.json()) as { content: Block[]; stop_reason: string };
}

export async function POST(req: NextRequest) {
  if (!chatEnabled()) return NextResponse.json({ error: "Chat is off" }, { status: 503 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!allow(clientIp(req.headers) ?? "unknown")) {
    return NextResponse.json({ reply: `We're getting a lot of messages right now. Please call or text James at ${PHONE}.` }, { status: 429 });
  }

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 422 });
  const history = parsed.data.messages.map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  // Claude needs the conversation to start and end with the visitor.
  while (history.length && history[0].role !== "user") history.shift();
  if (!history.length || history[history.length - 1].role !== "user") return NextResponse.json({ error: "Bad request" }, { status: 422 });

  const transcript = history.map((m) => `${m.role === "user" ? "Customer" : "Assistant"}: ${m.content}`).join("\n").slice(-1500);
  const messages: Msg[] = history;
  let ticket: Ticket | undefined;

  for (let step = 0; step < 5; step++) {
    const out = await callClaude(messages);
    if (!out) return NextResponse.json({ reply: fallback, error: true });
    const uses = out.content.filter((b): b is Extract<Block, { type: "tool_use" }> => b.type === "tool_use");
    if (out.stop_reason !== "tool_use" || !uses.length) {
      const reply = out.content.filter((b): b is Extract<Block, { type: "text" }> => b.type === "text").map((b) => b.text).join("\n").trim();
      return NextResponse.json({ reply: reply || fallback, ticket });
    }
    messages.push({ role: "assistant", content: out.content });
    const results: Block[] = [];
    for (const u of uses) {
      // One request per conversation: a second submit is refused.
      const r = u.name === "submit_request" && ticket
        ? { result: "Already submitted. Do not submit again.", isError: true }
        : await runTool(u.name, u.input ?? {}, transcript).catch((err) => {
            console.error("[chat] tool", u.name, err);
            return { result: `That didn't go through. Ask them to call ${PHONE}.`, isError: true };
          });
      if ("ticket" in r && r.ticket) ticket = r.ticket;
      results.push({ type: "tool_result", tool_use_id: u.id, content: r.result, ...(r.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
  }
  return NextResponse.json({ reply: ticket ? "Your request is in. James will confirm by text or email." : fallback, ticket });
}
