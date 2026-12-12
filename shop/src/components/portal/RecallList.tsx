import type { Recall } from "@/lib/recalls";
import { NHTSA_RECALLS_PAGE } from "@/lib/recalls";

/** Recalls for a model. `null` = NHTSA unreachable, so we don't claim "no recalls". */
export function RecallList({ recalls, vin, compact = false }: { recalls: Recall[] | null; vin: string | null; compact?: boolean }) {
  if (recalls === null) return <p className="text-sm text-gray-500">Recall info is unavailable right now. You can check at <a href={NHTSA_RECALLS_PAGE} target="_blank" rel="noopener noreferrer" className="underline">nhtsa.gov/recalls</a>.</p>;
  if (recalls.length === 0) return <p className="text-sm text-green-700">No safety recalls on file with NHTSA for this model.</p>;
  return (
    <div>
      <p className="text-sm text-gray-700">
        NHTSA lists <strong>{recalls.length}</strong> safety recall{recalls.length > 1 ? "s" : ""} for this model. Recall repairs are free at a dealer.
        {" "}To see which still apply to your vehicle, enter {vin ? <>your VIN (<span className="font-mono">{vin}</span>)</> : "your VIN"} at{" "}
        <a href={NHTSA_RECALLS_PAGE} target="_blank" rel="noopener noreferrer" className="font-medium underline">nhtsa.gov/recalls</a>.
      </p>
      <ul className="mt-2 space-y-2">
        {recalls.slice(0, compact ? 5 : 50).map((r) => (
          <li key={r.campaign}>
            <details className="rounded-lg border border-gray-100 bg-white p-3 text-sm">
              <summary className="cursor-pointer font-medium text-gray-900">
                {r.parkIt && <span className="mr-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Do not drive</span>}
                {r.component || "Recall"} <span className="text-xs font-normal text-gray-400">#{r.campaign}{r.reported ? ` · ${r.reported}` : ""}</span>
              </summary>
              {r.summary && <p className="mt-2 text-gray-700">{r.summary}</p>}
              {r.consequence && <p className="mt-2 text-gray-600"><span className="font-semibold">Risk:</span> {r.consequence}</p>}
              {r.remedy && <p className="mt-2 text-gray-600"><span className="font-semibold">Fix:</span> {r.remedy}</p>}
            </details>
          </li>
        ))}
      </ul>
      {compact && recalls.length > 5 && <p className="mt-1 text-xs text-gray-400">+{recalls.length - 5} more</p>}
    </div>
  );
}
