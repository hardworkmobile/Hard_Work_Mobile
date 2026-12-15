"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, cardCls, inputCls, labelCls, primaryBtn } from "./ui";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";

export type PortalProfile = {
  firstName: string; lastName: string; email: string | null; phone: string;
  address: string | null; city: string | null; state: string | null; zip: string | null; smsOptIn: boolean;
};

export function AccountPanel({ profile }: { profile: PortalProfile }) {
  return (
    <div className="max-w-xl space-y-4">
      <ContactChange field="email" label="Email" current={profile.email} hint="We email your sign-in codes, confirmations and invoices here." />
      <ContactChange field="phone" label="Mobile number" current={profile.phone} hint="We text a code to the new number to confirm it." />
      <Details profile={profile} />
    </div>
  );
}

function ContactChange({ field, label, current, hint }: { field: "email" | "phone"; label: string; current: string | null; hint: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"view" | "value" | "code">("view");
  const [value, setValue] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true); setMsg("");
    const r = await api("/api/portal/contact", "POST", { field, value });
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? "Could not send a code.");
    setCode(""); setStep("code");
  }
  async function confirm() {
    setBusy(true); setMsg("");
    const r = await api("/api/portal/contact", "PUT", { field, value, code });
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? "That code didn't work.");
    setStep("view"); setValue(""); setCode(""); setOk(`${label} updated.`); router.refresh();
  }

  return (
    <div className={cardCls}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-gray-500">{label}</p>
          <p className="truncate font-semibold text-gray-900">{current || "Not set"}</p>
        </div>
        {step === "view" && <button onClick={() => { setStep("value"); setOk(""); }} className="shrink-0 text-sm font-medium text-[#1e2833] hover:underline">{current ? "Change" : "Add"}</button>}
      </div>
      {ok && step === "view" && <p className="mt-2 text-sm text-green-600">{ok}</p>}
      {step === "value" && (
        <div className="mt-3 space-y-2">
          <input value={value} onChange={(e) => setValue(e.target.value)} type={field === "email" ? "email" : "tel"} className={inputCls} placeholder={field === "email" ? "new@example.com" : "(484) 555-0123"} />
          <p className="text-xs text-gray-400">{hint}</p>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
          <div className="flex gap-2">
            <button onClick={send} disabled={busy || value.length < 3} className={primaryBtn}>{busy ? "Sending…" : "Send Code"}</button>
            <button onClick={() => { setStep("view"); setMsg(""); }} className="rounded-lg px-4 py-2.5 text-sm text-gray-500 hover:bg-gray-100">Cancel</button>
          </div>
        </div>
      )}
      {step === "code" && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-gray-600">Enter the 6-digit code we sent to <strong>{value}</strong>.</p>
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" className={`${inputCls} text-center text-xl tracking-[0.4em]`} placeholder="••••••" />
          {msg && <p className="text-sm text-red-600">{msg}</p>}
          <div className="flex gap-2">
            <button onClick={confirm} disabled={busy || code.length !== 6} className={primaryBtn}>{busy ? "Checking…" : "Confirm"}</button>
            <button onClick={() => { setStep("value"); setMsg(""); }} className="rounded-lg px-4 py-2.5 text-sm text-gray-500 hover:bg-gray-100">Back</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Details({ profile }: { profile: PortalProfile }) {
  const router = useRouter();
  const [f, setF] = useState({
    firstName: profile.firstName, lastName: profile.lastName,
    address: profile.address ?? "", city: profile.city ?? "", state: profile.state ?? "", zip: profile.zip ?? "",
  });
  const [sms, setSms] = useState(profile.smsOptIn);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => { setF({ ...f, [k]: e.target.value }); setOk(false); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(""); setOk(false);
    const r = await api("/api/portal/profile", "PATCH", { ...f, smsOptIn: sms });
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? "Could not save.");
    setOk(true); router.refresh();
  }

  return (
    <form onSubmit={save} className={`${cardCls} space-y-3`}>
      <h3 className="font-semibold text-gray-900">Your details</h3>
      <div className="grid grid-cols-2 gap-2">
        <div><label className={labelCls}>First name</label><input value={f.firstName} onChange={set("firstName")} required maxLength={80} className={inputCls} /></div>
        <div><label className={labelCls}>Last name</label><input value={f.lastName} onChange={set("lastName")} required maxLength={80} className={inputCls} /></div>
      </div>
      <div><label className={labelCls}>Street address</label><AddressAutocomplete value={f.address} onChange={(v) => { setF((c) => ({ ...c, address: v })); setOk(false); }} onPickParts={(p) => setF((c) => ({ ...c, address: p.line1 || c.address, city: p.city || c.city, state: p.state || c.state, zip: p.zip || c.zip }))} className={inputCls} /></div>
      <div className="grid grid-cols-6 gap-2">
        <div className="col-span-3"><label className={labelCls}>City</label><input value={f.city} onChange={set("city")} maxLength={80} className={inputCls} /></div>
        <div className="col-span-1"><label className={labelCls}>State</label><input value={f.state} onChange={set("state")} maxLength={20} className={inputCls} /></div>
        <div className="col-span-2"><label className={labelCls}>Zip</label><input value={f.zip} onChange={set("zip")} maxLength={10} className={inputCls} /></div>
      </div>
      <label className="flex items-start gap-2 text-sm text-gray-600">
        <input type="checkbox" checked={sms} onChange={(e) => { setSms(e.target.checked); setOk(false); }} className="mt-1" />
        <span>Text me appointment updates, &ldquo;on my way&rdquo; alerts and invoice links. Message and data rates may apply. Reply STOP to opt out.</span>
      </label>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      {ok && <p className="text-sm text-green-600">Saved.</p>}
      <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Saving…" : "Save Changes"}</button>
    </form>
  );
}
