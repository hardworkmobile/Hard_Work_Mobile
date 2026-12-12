"use client";

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/portal/auth/logout", { method: "POST" });
        window.location.href = "/";
      }}
      className="rounded-md border border-white/25 px-3 py-1.5 text-sm font-medium text-white hover:border-[#d4af37] hover:text-[#d4af37]"
    >
      Sign Out
    </button>
  );
}
