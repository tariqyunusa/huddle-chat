import { useState } from "react";
import { FileCode, LoaderCircle } from "lucide-react";
import { PatchStaleError, type Patch } from "../../api";
import { PatchStatus } from "./PatchList";

type DiffRow =
  | { kind: "hunk"; text: string }
  | { kind: "file"; text: string }
  | { kind: "meta"; text: string }
  | { kind: "line"; change: "add" | "delete" | "context"; oldLine: number | null; newLine: number | null; text: string; noNewline?: boolean };

function parseDiff(diff: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let oldLine: number | null = null;
  let newLine: number | null = null;
  let inHunk = false;
  const lines = diff.split("\n");
  if (lines.at(-1) === "") lines.pop();

  for (const raw of lines) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.startsWith("\\ No newline at end of file")) {
      rows.push({ kind: "meta", text: line });
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) {
      inHunk = true;
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[3]);
      rows.push({ kind: "hunk", text: line });
      continue;
    }
    if (inHunk && line.startsWith("+")) {
      rows.push({ kind: "line", change: "add", oldLine: null, newLine, text: line.slice(1) });
      if (newLine !== null) newLine++;
      continue;
    }
    if (inHunk && line.startsWith("-")) {
      rows.push({ kind: "line", change: "delete", oldLine, newLine: null, text: line.slice(1) });
      if (oldLine !== null) oldLine++;
      continue;
    }
    if (inHunk && line.startsWith(" ")) {
      rows.push({ kind: "line", change: "context", oldLine, newLine, text: line.slice(1) });
      if (oldLine !== null) oldLine++;
      if (newLine !== null) newLine++;
      continue;
    }
    if (!inHunk && (line.startsWith("--- ") || line.startsWith("+++ "))) {
      rows.push({ kind: "file", text: line });
      continue;
    }
    rows.push({ kind: "meta", text: line });
  }
  return rows;
}

function lineCounts(diff: string) {
  let additions = 0;
  let deletions = 0;
  let inHunk = false;
  for (const line of diff.split("\n")) {
    if (line.startsWith("@@ ")) {
      inHunk = true;
      continue;
    }
    if (!inHunk) continue;
    if (line.startsWith("+")) additions++;
    if (line.startsWith("-")) deletions++;
  }
  return { additions, deletions };
}

type DiffViewProps = { patch: Patch; isHost: boolean; onOpenFile: () => void; onDecision: (patchId: string, decision: "accept" | "reject") => Promise<void> };

export default function DiffView({ patch, isHost, onOpenFile, onDecision }: DiffViewProps) {
  const [inFlight, setInFlight] = useState<"accept" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = parseDiff(patch.diff);
  const counts = lineCounts(patch.diff);
  const showActions = isHost && patch.status === "pending";
  const visibleError = patch.status === "stale" ? null : error ?? (patch.status === "pending" ? patch.apply_error : null);
  const statusMessage = patch.status === "stale" ? patch.apply_error ?? "This file changed. Ask Talon to propose a fresh patch."
    : patch.status === "applied" ? "Changes applied to GitHub."
    : patch.status === "accepted" ? "This proposal was accepted."
    : patch.status === "rejected" ? "This proposal was rejected." : null;

  async function decide(decision: "accept" | "reject") {
    setInFlight(decision);
    setError(null);
    try {
      await onDecision(patch.id, decision);
    } catch (cause) {
      setError(cause instanceof PatchStaleError
        ? "File changed since Talon read it. Ask Talon to re-propose."
        : cause instanceof Error ? cause.message : "Couldn't update this patch.");
    } finally {
      setInFlight(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 px-4 py-3 dark:border-stone-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-all font-mono text-xs font-medium text-stone-800 dark:text-stone-100" title={patch.path}>{patch.path}</h3>
            <PatchStatus status={patch.status} />
            <span className="font-mono text-[11px] text-stone-500"><span className="text-emerald-700 dark:text-emerald-400">+{counts.additions}</span> / <span className="text-rose-700 dark:text-rose-400">-{counts.deletions}</span></span>
            {patch.status === "applied" && patch.pr_url && <a href={patch.pr_url} target="_blank" rel="noreferrer" className="text-xs font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900 dark:text-sky-300 dark:hover:text-sky-100">View pull request</a>}
          </div>
          <p className="mt-1 text-xs text-stone-500">{patch.summary}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
            <span>Requested by {patch.requested_by_name ?? "Unknown"}</span>
            {patch.decided_by_name && <span>{patch.status === "rejected" ? "Rejected" : patch.status === "stale" ? "Reviewed" : "Approved"} by {patch.decided_by_name}</span>}
          </div>
          <button type="button" onClick={onOpenFile} className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:underline dark:text-sky-300"><FileCode size={14} /> Open proposed file</button>
        </div>
        {showActions && (
          <div className="flex shrink-0 gap-2">
            <button type="button" disabled={inFlight !== null} onClick={() => void decide("reject")} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800">
              {inFlight === "reject" ? <span className="flex items-center gap-1.5"><LoaderCircle className="animate-spin" size={14} /> Rejecting...</span> : "Reject"}
            </button>
            <button type="button" disabled={inFlight !== null} onClick={() => void decide("accept")} className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-700 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white">
              {inFlight === "accept" ? <span className="flex items-center gap-1.5"><LoaderCircle className="animate-spin" size={14} /> Applying to GitHub...</span> : "Accept"}
            </button>
          </div>
        )}
      </div>
      {visibleError && <p role="alert" className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">{visibleError}</p>}
      {statusMessage && <p role="status" className={`border-b border-stone-200 px-4 py-2 text-xs dark:border-stone-800 ${patch.status === "stale" ? "text-rose-700 dark:text-rose-300" : "text-stone-600 dark:text-stone-300"}`}>{statusMessage}</p>}
      <div className="min-h-0 flex-1 overflow-auto bg-white dark:bg-stone-950">
        <div className="min-w-max py-2 font-mono text-[11px] leading-5 text-stone-700 dark:text-stone-200">
          {rows.length === 0 ? <p className="px-4 py-5 text-stone-500">No diff content.</p> : rows.map((row, index) => {
            if (row.kind === "hunk") return <div key={index} className="whitespace-pre bg-sky-50 px-4 py-1 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200">{row.text}</div>;
            if (row.kind === "file") return <div key={index} className="whitespace-pre bg-stone-50 px-4 py-0.5 text-stone-500 dark:bg-stone-900 dark:text-stone-400">{row.text}</div>;
            if (row.kind === "meta") return <div key={index} className="whitespace-pre px-4 py-0.5 text-stone-400 italic">{row.text}</div>;
            const background = row.change === "add" ? "bg-emerald-50 dark:bg-emerald-950/40" : row.change === "delete" ? "bg-rose-50 dark:bg-rose-950/40" : "";
            return (
              <div key={index} className={`flex whitespace-pre ${background}`}>
                <span className="sticky left-0 grid w-16 shrink-0 grid-cols-2 gap-1 border-r border-stone-200 bg-stone-50/95 px-1.5 text-right tabular-nums text-stone-400 dark:border-stone-800 dark:bg-stone-900/95">
                  <span>{row.oldLine ?? ""}</span><span>{row.newLine ?? ""}</span>
                </span>
                <span className="w-5 shrink-0 select-none text-center text-stone-400">{row.change === "add" ? "+" : row.change === "delete" ? "−" : " "}</span>
                <span className="pr-5">{row.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
