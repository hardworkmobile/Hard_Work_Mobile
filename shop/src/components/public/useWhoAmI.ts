"use client";

import { useEffect, useState } from "react";

export type WhoAmI = "customer" | "staff" | null;

/** Who's signed in, checked once per page load. Null until known or when signed out. */
export function useWhoAmI() {
  const [who, setWho] = useState<WhoAmI>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/whoami", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { type: null }))
      .then((d: { type: WhoAmI }) => { if (live) setWho(d.type ?? null); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return who;
}

export function accountLink(who: WhoAmI) {
  if (who === "customer") return { href: "/portal/dashboard", label: "My Account" };
  if (who === "staff") return { href: "/dashboard", label: "Shop App" };
  return { href: "/portal/login", label: "Customer Login" };
}
