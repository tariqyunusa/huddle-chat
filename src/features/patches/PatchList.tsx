import type { Patch } from "../../api";

export function PatchStatus({ status }: { status: Patch["status"] }) {
  const styles: Record<Patch["status"], string> = {
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    accepted: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    applied: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    rejected: "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300",
    stale: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
    superseded: "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${styles[status]}`}>{status}</span>;
}

export function relativeTime(value: string): string {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

type PatchListProps = {
  patches: Patch[];
  activePatchId: string | null;
  onOpen: (patch: Patch) => void;
};

export default function PatchList({ patches, activePatchId, onOpen }: PatchListProps) {
  const sorted = [...patches].sort((a, b) => {
    if ((a.status === "pending") !== (b.status === "pending")) return a.status === "pending" ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  if (sorted.length === 0) {
    return <p className="px-4 py-5 text-sm text-stone-500">No patch proposals yet.</p>;
  }

  return (
    <div className="max-h-52 overflow-y-auto border-b border-stone-200 dark:border-stone-800">
      {sorted.map((patch) => {
        const active = patch.id === activePatchId;
        return (
          <button
            key={patch.id}
            type="button"
            onClick={() => onOpen(patch)}
            title={patch.path}
            className={`block w-full border-b border-stone-100 px-4 py-3 text-left last:border-b-0 dark:border-stone-800 ${active ? "bg-stone-100 dark:bg-stone-800" : "hover:bg-stone-50 dark:hover:bg-stone-900"}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-mono text-xs text-stone-700 dark:text-stone-200">{patch.path}</span>
              <PatchStatus status={patch.status} />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-xs text-stone-500">{patch.summary}</span>
              <time className="shrink-0 text-[10px] text-stone-400" dateTime={patch.created_at}>{relativeTime(patch.created_at)}</time>
            </div>
          </button>
        );
      })}
    </div>
  );
}
