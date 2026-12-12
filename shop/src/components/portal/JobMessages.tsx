"use client";

import { useState } from "react";
import { api, cardCls, inputCls, primaryBtn, fmtDateTime } from "./ui";

type Msg = { id: string; fromCustomer: boolean; body: string; createdAt: string };

export function JobMessages({ jobId, initialMessages }: { jobId: string; initialMessages: Msg[] }) {
  const [messages, setMessages] = useState(initialMessages);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setError("");
    const r = await api<{ message?: Msg }>(`/api/portal/jobs/${jobId}/messages`, "POST", { body: text });
    setBusy(false);
    if (!r.ok || !r.message) { setError(r.error ?? "Couldn't send. Try again."); return; }
    setMessages((m) => [...m, { ...r.message!, createdAt: String(r.message!.createdAt) }]);
    setText("");
  }

  return (
    <section className={`${cardCls} mt-4`}>
      <h2 className="text-sm font-semibold text-gray-900">Messages</h2>
      <p className="mt-0.5 text-xs text-gray-500">Questions about this job? We get a text right away.</p>
      {messages.length > 0 && (
        <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.fromCustomer ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${m.fromCustomer ? "bg-[#1e2833] text-white" : "bg-gray-100 text-gray-900"}`}>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={`mt-1 text-[11px] ${m.fromCustomer ? "text-gray-300" : "text-gray-400"}`}>{m.fromCustomer ? "You" : "Hard Work Mobile"} · {fmtDateTime(m.createdAt)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={send} className="mt-3 space-y-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Type a message…" className={inputCls} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || !text.trim()} className={`${primaryBtn} w-full`}>{busy ? "Sending…" : "Send Message"}</button>
      </form>
    </section>
  );
}
