"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, MessageCircle, Phone, RotateCcw, Send, X } from "lucide-react";
import { PHONE, PHONE_HREF } from "@/lib/marketing";

type Msg = { role: "user" | "assistant"; content: string };
type Ticket = { id: string; vehicle: string; service: string; when: string; address: string; name: string };
type Saved = { messages: Msg[]; ticket?: Ticket };

const KEY = "hwm-chat-v1";
const GREETING: Msg = {
  role: "assistant",
  content: "Hi! I'm the Hard Work Mobile virtual assistant. I can answer quick questions or get a repair request to James. What's going on with your vehicle?",
};
const STARTERS = ["I need a repair", "Do you come to my area?", "Shocks & struts", "How does pricing work?"];

const load = (): Saved | null => {
  try { const s = sessionStorage.getItem(KEY); return s ? (JSON.parse(s) as Saved) : null; } catch { return null; }
};
const save = (s: Saved) => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch {} };

// Turn site paths and the phone number in replies into links.
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(\(484\) 593-3875|\/shocks\b|\/portal\b|\/services\b)/g);
  return (
    <>
      {parts.map((p, i) =>
        p === PHONE ? <a key={i} href={PHONE_HREF} className="font-semibold underline">{p}</a>
        : /^\/(shocks|portal|services)$/.test(p) ? <a key={i} href={p} className="font-semibold underline">{p === "/portal" ? "My Account" : p === "/shocks" ? "the shocks page" : "Services"}</a>
        : <span key={i}>{p}</span>,
      )}
    </>
  );
}

export function ChatWidget() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [ticket, setTicket] = useState<Ticket | undefined>();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const s = load();
    // Restoring a saved chat from this tab's session after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s?.messages?.length) { setMessages(s.messages); setTicket(s.ticket); }
    setRestored(true);
  }, []);
  useEffect(() => { if (restored) save({ messages, ticket }); }, [messages, ticket, restored]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [messages, busy, open, ticket]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [open]);

  if (path?.startsWith("/track")) return null;

  async function send(text: string) {
    const content = text.trim().slice(0, 1000);
    if (!content || busy || ticket) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next); setInput(""); setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-40) }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; ticket?: Ticket };
      setMessages([...next, { role: "assistant", content: data.reply || `Sorry, something went wrong. Please call or text James at ${PHONE}.` }]);
      if (data.ticket) setTicket(data.ticket);
    } catch {
      setMessages([...next, { role: "assistant", content: `I couldn't connect. Please call or text James at ${PHONE}.` }]);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setMessages([GREETING]); setTicket(undefined); setInput("");
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Chat with us"
          className="fixed bottom-5 right-5 z-[60] flex items-center gap-2 rounded-full bg-[#d4af37] px-4 py-3 font-semibold text-[#1e2833] shadow-lg ring-1 ring-black/10 transition hover:-translate-y-0.5 hover:shadow-xl print:hidden"
        >
          <MessageCircle className="h-5 w-5" />
          <span className="text-sm">Chat with us</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Chat with Hard Work Mobile"
          className="fixed inset-0 z-[60] flex flex-col bg-white sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[600px] sm:max-h-[calc(100vh-2.5rem)] sm:w-[380px] sm:overflow-hidden sm:rounded-2xl sm:shadow-2xl sm:ring-1 sm:ring-black/10 print:hidden"
        >
          <div className="flex items-center justify-between bg-[#1e2833] px-4 py-3 text-white">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">Hard Work Mobile</p>
              <p className="truncate text-xs text-white/60">Virtual assistant (AI)</p>
            </div>
            <div className="flex items-center gap-1">
              <a href={PHONE_HREF} aria-label={`Call ${PHONE}`} className="rounded-full p-2 text-[#d4af37] hover:bg-white/10"><Phone className="h-4 w-4" /></a>
              <button type="button" onClick={reset} aria-label="Start over" title="Start over" className="rounded-full p-2 text-white/70 hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-full p-2 text-white/70 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-gray-50 px-3 py-4" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === "user" ? "rounded-br-sm bg-[#1e2833] text-white" : "rounded-bl-sm bg-white text-gray-900 ring-1 ring-gray-200"}`}>
                  {m.role === "assistant" ? <Linkified text={m.content} /> : m.content}
                </div>
              </div>
            ))}

            {messages.length === 1 && !busy && (
              <div className="flex flex-wrap gap-2 pt-1">
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-[#d4af37] bg-white px-3 py-1.5 text-xs font-medium text-[#1e2833] hover:bg-amber-50">{s}</button>
                ))}
              </div>
            )}

            {busy && (
              <div className="flex justify-start" aria-label="Typing">
                <div className="flex gap-1 rounded-2xl rounded-bl-sm bg-white px-4 py-3 ring-1 ring-gray-200">
                  {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: `${d * 150}ms` }} />)}
                </div>
              </div>
            )}

            {ticket && (
              <div className="overflow-hidden rounded-xl bg-white ring-1 ring-[#d4af37]">
                <div className="flex items-center justify-between bg-amber-50 px-3 py-2 text-xs font-semibold text-[#1e2833]">
                  <span>Request #{ticket.id}</span>
                  <span className="flex items-center gap-1 text-green-700"><CheckCircle2 className="h-3.5 w-3.5" /> Sent to James</span>
                </div>
                <dl className="space-y-1 px-3 py-2 text-xs text-gray-700">
                  <div><dt className="inline font-semibold">Vehicle: </dt><dd className="inline">{ticket.vehicle}</dd></div>
                  <div><dt className="inline font-semibold">Service: </dt><dd className="inline">{ticket.service}</dd></div>
                  <div><dt className="inline font-semibold">Requested: </dt><dd className="inline">{ticket.when}</dd></div>
                  <div><dt className="inline font-semibold">Where: </dt><dd className="inline">{ticket.address}</dd></div>
                </dl>
                <p className="border-t border-gray-100 px-3 py-2 text-xs text-gray-500">Not confirmed yet. James will confirm the time by text or email.</p>
                <button type="button" onClick={reset} className="w-full border-t border-gray-100 py-2 text-xs font-medium text-[#1e2833] hover:bg-gray-50">Start a new conversation</button>
              </div>
            )}
          </div>

          {!ticket && (
            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 border-t border-gray-200 bg-white p-3">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                rows={1}
                maxLength={1000}
                placeholder="Type a message…"
                aria-label="Message"
                className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 placeholder:text-gray-400 focus:border-[#d4af37] focus:outline-none focus:ring-1 focus:ring-[#d4af37] sm:text-sm"
              />
              <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d4af37] text-[#1e2833] disabled:opacity-40">
                <Send className="h-4 w-4" />
              </button>
            </form>
          )}
          <p className="bg-white px-3 pb-2 text-center text-[10px] text-gray-400">Don&apos;t share card numbers here. Chats are saved with your request.</p>
        </div>
      )}
    </>
  );
}
