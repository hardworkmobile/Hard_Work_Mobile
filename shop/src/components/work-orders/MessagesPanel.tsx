"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Msg = { id: string; fromCustomer: boolean; body: string; createdAt: string };

export function MessagesPanel({ workOrderId, initialMessages, customerFirstName, reachable }: {
  workOrderId: string; initialMessages: Msg[]; customerFirstName: string; reachable: boolean;
}) {
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setNote("");
    const res = await fetch(`/api/work-orders/${workOrderId}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text }) });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setNote(r.error ?? "Couldn't send."); return; }
    setMessages((m) => [...m, { id: r.id, fromCustomer: false, body: r.body, createdAt: r.createdAt }]);
    setText("");
    setNote(r.delivered ? `${customerFirstName} was notified.` : `Saved, but ${customerFirstName} has no email or text opt-in — they'll only see it in the portal.`);
  }

  return (
    <section className="rounded-lg border border-gray-200 p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Messages with {customerFirstName}</h2>
      {messages.length === 0 && <p className="mb-3 text-sm text-gray-500">No messages yet. Customers can message you from this job in their portal.</p>}
      <div className="mb-3 max-h-96 space-y-2 overflow-y-auto">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.fromCustomer ? "justify-start" : "justify-end"}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.fromCustomer ? "bg-gray-100 text-gray-900" : "bg-blue-600 text-white"}`}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={`mt-1 text-[11px] ${m.fromCustomer ? "text-gray-400" : "text-blue-100"}`}>
                {m.fromCustomer ? customerFirstName : "You"} · {new Date(m.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={send} className="space-y-2">
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Reply to ${customerFirstName}…`} maxLength={2000} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-gray-400">{note || (reachable ? "They'll get an email (and a text if opted in)." : "No email or text opt-in on file.")}</span>
          <Button size="sm" type="submit" disabled={busy || !text.trim()}>Send</Button>
        </div>
      </form>
    </section>
  );
}
