export const STATUS_STYLES: Record<string, string> = {
  Scheduled: "bg-purple-50 text-purple-700 border-purple-200",
  "In Progress": "bg-blue-50 text-blue-700 border-blue-200",
  Complete: "bg-green-50 text-green-700 border-green-200",
  Pending: "bg-gray-50 text-gray-600 border-gray-200",
  Submitted: "bg-blue-50 text-blue-700 border-blue-200",
  Contacted: "bg-amber-50 text-amber-700 border-amber-200",
  Confirmed: "bg-green-50 text-green-700 border-green-200",
  Declined: "bg-red-50 text-red-700 border-red-200",
  Cancelled: "bg-gray-50 text-gray-600 border-gray-200",
  Completed: "bg-green-50 text-green-700 border-green-200",
  Paid: "bg-green-50 text-green-700 border-green-200",
  Unpaid: "bg-red-50 text-red-700 border-red-200",
  Overdue: "bg-red-50 text-red-700 border-red-200",
};

export function Badge({ status }: { status: string }) {
  const s = STATUS_STYLES[status] ?? "bg-gray-50 text-gray-600 border-gray-200";
  return <span className={`inline-block rounded-full border px-2.5 py-1 text-xs font-semibold ${s}`}>{status}</span>;
}

export function fmtDate(iso: string | Date | null | undefined, utc = false) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: utc ? "UTC" : "America/New_York",
  });
}

export function fmtDateTime(iso: string | Date | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
  });
}

export function money(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);
}

export const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#d4af37] focus:border-transparent";
export const labelCls = "mb-1 block text-xs font-medium text-gray-500";
export const primaryBtn =
  "rounded-lg bg-[#1e2833] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#2a3441] disabled:opacity-60";
export const cardCls = "rounded-xl border border-gray-100 bg-white p-4 shadow-sm";

export async function api<T = { ok?: boolean; error?: string }>(url: string, method: string, data?: unknown): Promise<T & { ok?: boolean; error?: string }> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
    return (await res.json()) as T & { ok?: boolean; error?: string };
  } catch {
    return { ok: false, error: "Something went wrong. Try again." } as T & { ok?: boolean; error?: string };
  }
}
