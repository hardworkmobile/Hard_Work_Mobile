"use client";

import { useState } from "react";
import { PortalAuthShell, portalInputCls, portalButtonCls } from "@/components/portal/PortalAuthShell";

export default function PortalWelcomePage() {
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "" });
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch("/api/portal/auth/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, smsOptIn }) });
    const r = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; next?: string };
    if (r.ok && r.next) { window.location.href = r.next; return; }
    setBusy(false);
    setError(r.error ?? "Something went wrong.");
    if (res.status === 401) setTimeout(() => { window.location.href = "/portal/login"; }, 1800);
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <PortalAuthShell title="Almost done" subtitle="Your email is confirmed">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">First name</label>
            <input value={form.firstName} onChange={set("firstName")} required autoComplete="given-name" className={portalInputCls} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Last name</label>
            <input value={form.lastName} onChange={set("lastName")} required autoComplete="family-name" className={portalInputCls} />
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Mobile number</label>
          <input value={form.phone} onChange={set("phone")} type="tel" required autoComplete="tel" className={portalInputCls} />
        </div>
        <label className="flex items-start gap-2 text-xs text-gray-500">
          <input type="checkbox" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} className="mt-0.5" />
          <span>Text me appointment updates and invoice links. Message and data rates may apply. Reply STOP to opt out.</span>
        </label>
        {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy} className={portalButtonCls}>{busy ? "Creating…" : "Create Account"}</button>
      </form>
    </PortalAuthShell>
  );
}
