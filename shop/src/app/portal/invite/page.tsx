"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PortalAuthShell, portalInputCls, portalButtonCls } from "@/components/portal/PortalAuthShell";
import { formatPhone } from "@/lib/utils";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";

type Info = {
  customer: { firstName: string; lastName: string; email: string | null; phone: string; address: string | null; city: string | null; state: string | null; zip: string | null; smsOptIn: boolean };
  vehicles: string[]; jobs: number; invoices: number;
};

async function call(body: object) {
  const res = await fetch("/api/portal/invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; gone?: boolean; needCode?: boolean; next?: string } & Partial<Info>;
}

export default function PortalInvitePage() {
  const [token, setToken] = useState("");
  const [state, setState] = useState<"loading" | "gone" | "ready">("loading");
  const [info, setInfo] = useState<Info | null>(null);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", address: "", city: "", state: "PA", zip: "" });
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [code, setCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    // The secret is after "#", so it never reaches the server in the page request.
    const t = window.location.hash.slice(1);
    (t ? call({ action: "lookup", token: t }) : Promise.resolve({ ok: false } as Awaited<ReturnType<typeof call>>)).then((r) => {
      if (!r.ok || !r.customer) { setState("gone"); return; }
      setToken(t);
      setInfo(r as Info);
      const c = r.customer;
      setF({ firstName: c.firstName, lastName: c.lastName, email: c.email ?? "", address: c.address ?? "", city: c.city ?? "", state: c.state ?? "PA", zip: c.zip ?? "" });
      setSmsOptIn(c.smsOptIn);
      setState("ready");
    }).catch(() => setState("gone"));
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const onFile = info?.customer.email?.trim().toLowerCase() ?? "";
  const typed = f.email.trim().toLowerCase();
  const needsCode = !!typed && typed !== onFile;

  async function sendCode() {
    setBusy(true); setError(""); setNote("");
    const r = await call({ action: "sendCode", token, email: f.email });
    setBusy(false);
    if (r.gone) return setState("gone");
    if (!r.ok) return setError(r.error ?? "Couldn't send a code.");
    setCodeSentTo(typed);
    setNote(`We emailed a 6-digit code to ${f.email.trim()}.`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const r = await call({ action: "claim", token, ...f, email: f.email.trim() || null, code: needsCode ? code : null, smsOptIn });
    if (r.ok && r.next) { window.location.replace(r.next); return; }
    setBusy(false);
    if (r.gone) return setState("gone");
    setError(r.error ?? "Something went wrong.");
  }

  if (state === "loading") return <PortalAuthShell title="One moment…" subtitle="Opening your account."><p className="text-sm text-gray-500">Loading…</p></PortalAuthShell>;
  if (state === "gone") return (
    <PortalAuthShell title="This link can't be used" subtitle="Invite links work once and expire after 14 days.">
      <p className="text-sm text-gray-600">If you&apos;ve already set up your account, just sign in with your email. Otherwise ask James for a new link at <a href="tel:4845933875" className="font-semibold underline">(484) 593-3875</a>.</p>
      <Link href="/portal/login" className={`${portalButtonCls} mt-4 block text-center`}>Go to Sign In</Link>
    </PortalAuthShell>
  );

  const i = info!;
  return (
    <PortalAuthShell title={`Welcome, ${i.customer.firstName}`} subtitle="Your account is ready. Check your details and you're in.">
      <div className="mb-4 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
        Already in your account: {i.vehicles.length ? i.vehicles.join(", ") : "no vehicles yet"}
        {i.jobs > 0 && <> · {i.jobs} job{i.jobs > 1 ? "s" : ""}</>}
        {i.invoices > 0 && <> · {i.invoices} invoice{i.invoices > 1 ? "s" : ""}</>}
      </div>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <input value={f.firstName} onChange={set("firstName")} placeholder="First name" required maxLength={60} className={portalInputCls} autoComplete="given-name" />
          <input value={f.lastName} onChange={set("lastName")} placeholder="Last name" required maxLength={60} className={portalInputCls} autoComplete="family-name" />
        </div>
        <div>
          <input value={formatPhone(i.customer.phone)} readOnly className={`${portalInputCls} bg-gray-50 text-gray-500`} aria-label="Phone" />
          <p className="mt-1 text-xs text-gray-400">To change your phone, use Account after you&apos;re in.</p>
        </div>
        <div>
          <input type="email" value={f.email} onChange={(e) => { setF({ ...f, email: e.target.value }); setCode(""); setNote(""); }} placeholder="Email (used to sign in)" maxLength={200} className={portalInputCls} autoComplete="email" />
          {needsCode && (
            <div className="mt-2 flex gap-2">
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" inputMode="numeric" className={portalInputCls} />
              <button type="button" onClick={sendCode} disabled={busy} className="shrink-0 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-50">{codeSentTo === typed ? "Resend" : "Send code"}</button>
            </div>
          )}
          {note && <p className="mt-1 text-xs text-green-700">{note}</p>}
        </div>
        <AddressAutocomplete value={f.address} onChange={(v) => setF((c) => ({ ...c, address: v }))} onPickParts={(p) => setF((c) => ({ ...c, address: p.line1 || c.address, city: p.city || c.city, state: p.state || c.state, zip: p.zip || c.zip }))} placeholder="Street address" className={portalInputCls} />
        <div className="grid grid-cols-[1fr_4rem_5.5rem] gap-2">
          <input value={f.city} onChange={set("city")} placeholder="City" maxLength={80} className={portalInputCls} autoComplete="address-level2" />
          <input value={f.state} onChange={set("state")} placeholder="State" maxLength={30} className={portalInputCls} autoComplete="address-level1" />
          <input value={f.zip} onChange={set("zip")} placeholder="ZIP" maxLength={10} className={portalInputCls} autoComplete="postal-code" />
        </div>
        <label className="flex items-start gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} className="mt-0.5" />
          <span>Text me appointment updates and invoice links. Message and data rates may apply. Reply STOP to opt out.</span>
        </label>
        {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || (needsCode && code.length !== 6)} className={portalButtonCls}>{busy ? "Opening…" : "Open My Account"}</button>
      </form>
    </PortalAuthShell>
  );
}
