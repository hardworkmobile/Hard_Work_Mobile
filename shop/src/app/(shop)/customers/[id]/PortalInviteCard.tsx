"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Copy, Check, Link2 } from "lucide-react";

type Props = {
  customerId: string;
  firstName: string;
  lastLogin: string | null;
  pending: { createdAt: string; expiresAt: string } | null;
  lastUsed: string | null;
};

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export function PortalInviteCard(p: Props) {
  const [pending, setPending] = useState(p.pending);
  const [made, setMade] = useState<{ url: string; message: string } | null>(null);
  const [copied, setCopied] = useState<"" | "msg" | "url">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (pending && !confirm("Make a new link? The earlier one will stop working.")) return;
    setBusy(true); setError(""); setCopied("");
    const res = await fetch(`/api/customers/${p.customerId}/portal-invite`, { method: "POST" });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(r.error ?? "Couldn't make a link.");
    setMade({ url: r.url, message: r.message });
    setPending({ createdAt: new Date().toISOString(), expiresAt: r.expiresAt });
  }
  async function cancel() {
    if (!confirm("Cancel this invite link?")) return;
    const res = await fetch(`/api/customers/${p.customerId}/portal-invite`, { method: "DELETE" });
    if (res.ok) { setPending(null); setMade(null); }
  }
  async function copy(what: "msg" | "url") {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(what === "msg" ? made.message : made.url);
      setCopied(what);
    } catch { setError("Couldn't copy. Press and hold the text to copy it."); }
  }

  return (
    <section className="mb-8 rounded-lg border border-gray-200 p-5">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900"><Link2 className="h-5 w-5" /> Customer Portal</h2>
        {p.lastLogin
          ? <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">Last signed in {day(p.lastLogin)}</span>
          : <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600">Never signed in</span>}
      </div>
      <p className="mb-3 text-sm text-gray-500">
        Send {p.firstName} a one-time link to their account. Their vehicles, jobs and invoices are already in it. The link works once and expires in 14 days.
      </p>
      {p.lastUsed && !pending && <p className="mb-3 text-xs text-gray-400">Last invite was used {day(p.lastUsed)}.</p>}
      {pending && !made && (
        <p className="mb-3 text-sm text-amber-800">
          Invite sent {day(pending.createdAt)}, not used yet · expires {day(pending.expiresAt)}.{" "}
          <button onClick={cancel} className="underline">Cancel it</button>
        </p>
      )}

      {made && (
        <div className="mb-3 space-y-2 rounded-md bg-gray-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Text this from your Quo line</p>
          <p className="select-all whitespace-pre-wrap break-words rounded border border-gray-200 bg-white p-2 text-sm text-gray-800">{made.message}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => copy("msg")}>{copied === "msg" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied === "msg" ? "Copied" : "Copy message"}</Button>
            <Button size="sm" variant="secondary" onClick={() => copy("url")}>{copied === "url" ? "Link copied" : "Copy link only"}</Button>
          </div>
          <p className="text-xs text-gray-400">This link is shown only now. If you lose it, just make a new one.</p>
        </div>
      )}

      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      <Button size="sm" variant={made ? "ghost" : "primary"} disabled={busy} onClick={create}>
        {pending || p.lastUsed ? "Make New Invite Link" : "Invite to Portal"}
      </Button>
    </section>
  );
}
