"use client";

import { useEffect, useState } from "react";
import { PortalAuthShell, portalInputCls, portalButtonCls } from "@/components/portal/PortalAuthShell";

async function post(url: string, data: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  return (await res.json().catch(() => ({ ok: false, error: "Something went wrong. Try again." }))) as { ok: boolean; error?: string; next?: string };
}

export default function PortalLoginPage() {
  // Already signed in as a customer? Go straight to the account.
  useEffect(() => {
    fetch("/api/whoami", { cache: "no-store" }).then((r) => r.json())
      .then((d: { type?: string }) => { if (d.type === "customer") window.location.replace("/portal/dashboard"); })
      .catch(() => {});
  }, []);
  const [step, setStep] = useState<"who" | "code">("who");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true); setError("");
    const r = await post("/api/portal/auth/request-code", { identifier });
    setBusy(false);
    if (!r.ok) return setError(r.error ?? "Could not send a code.");
    setCode(""); setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const r = await post("/api/portal/auth/verify-code", { identifier, code });
    if (r.ok && r.next) { window.location.href = r.next; return; }
    setBusy(false);
    setError(r.error ?? "That code didn't work.");
  }

  return (
    <PortalAuthShell
      title={step === "who" ? "Sign in or create your account" : "Enter your code"}
      footer={step === "code" ? (
        <button type="button" onClick={() => { setStep("who"); setError(""); }} className="font-semibold text-[#1e2833] hover:underline">
          Use a different email or number
        </button>
      ) : <>No password needed. We send you a one-time code.</>}
    >
      {step === "who" ? (
        <form onSubmit={requestCode} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Email or mobile number</label>
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoComplete="username" inputMode="email" className={portalInputCls} placeholder="you@example.com" />
            <p className="mt-1 text-xs text-gray-400">Codes go by email. A mobile number only works if you have agreed to texts.</p>
          </div>
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className={portalButtonCls}>{busy ? "Sending…" : "Send Code"}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4">
          <p className="text-sm text-gray-600">If that matches an account, a 6-digit code is on its way to <strong>{identifier}</strong>. It expires in 10 minutes.</p>
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className={`${portalInputCls} text-center text-2xl tracking-[0.4em]`} placeholder="••••••" />
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy || code.length !== 6} className={portalButtonCls}>{busy ? "Checking…" : "Continue"}</button>
          <button type="button" onClick={() => requestCode()} disabled={busy} className="w-full text-center text-sm text-gray-500 hover:underline">Send a new code</button>
        </form>
      )}
    </PortalAuthShell>
  );
}
