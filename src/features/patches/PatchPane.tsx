import { useEffect, useState } from "react";
import { FileCode, FileDiff, X } from "lucide-react";
import type { Patch } from "../../api";
import DiffView from "./DiffView";
import PatchList from "./PatchList";
import PatchPlans from "./PatchPlans";

type PatchTab = { type: "diff"; patchId: string };
type FileTab = { type: "file"; patchId: string };
type PaneTab = PatchTab | FileTab;

type PatchPaneProps = {
  sessionId: string;
  commentRevision: number;
  planRevision: number;
  onRefresh: () => Promise<unknown>;
  patches: Patch[];
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  isHost: boolean;
  requestedPatch: { id: string; requestId: number } | null;
  onRequestedPatchConsumed: () => void;
  onDecision: (patchId: string, decision: "accept" | "reject") => Promise<void>;
  onClose: () => void;
  onUserFocus: () => void;
};

function basename(path: string) {
  return path.split("/").filter(Boolean).at(-1) ?? path;
}

function sameTab(a: PaneTab, b: PaneTab) {
  return a.type === b.type && a.patchId === b.patchId;
}

export default function PatchPane({ sessionId, commentRevision, planRevision, onRefresh, patches, loading, loadError, onRetry, isHost, requestedPatch,
  onRequestedPatchConsumed, onDecision, onClose, onUserFocus }: PatchPaneProps) {
  const [tabs, setTabs] = useState<PaneTab[]>([]);
  const [active, setActive] = useState<PaneTab | null>(null);
  const [localPlanRevision, setLocalPlanRevision] = useState(0);

  useEffect(() => {
    if (!requestedPatch) return;
    const patchTab: PatchTab = { type: "diff", patchId: requestedPatch.id };
    setTabs((current) => current.some((tab) => tab.type === "diff" && tab.patchId === patchTab.patchId)
      ? current : [...current, patchTab]);
    setActive(patchTab);
    onRequestedPatchConsumed();
  }, [requestedPatch, onRequestedPatchConsumed]);

  const activePatch = active ? patches.find((patch) => patch.id === active.patchId) : undefined;
  const activePatchId = active?.patchId ?? null;

  function openPatch(patch: Patch) {
    const tab: PatchTab = { type: "diff", patchId: patch.id };
    setTabs((current) => current.some((item) => item.type === "diff" && item.patchId === patch.id)
      ? current : [...current, tab]);
    setActive(tab);
    onUserFocus();
  }

  function closeTab(tabToClose: PaneTab) {
    const remaining = tabs.filter((tab) => !sameTab(tab, tabToClose));
    setTabs(remaining);
    if (active && sameTab(active, tabToClose)) setActive(remaining.at(-1) ?? null);
  }

  function openFile(patch: Patch) {
    const tab: FileTab = { type: "file", patchId: patch.id };
    setTabs((current) => current.some((item) => sameTab(item, tab)) ? current : [...current, tab]);
    setActive(tab);
    onUserFocus();
  }

  return (
    <aside aria-label="Patch proposals" className="fixed inset-0 z-50 flex min-h-0 flex-col border-l border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-950 md:relative md:inset-auto md:z-auto md:h-full md:w-[45%] md:max-w-[680px] md:shrink-0 md:shadow-none">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-stone-200 px-4 dark:border-stone-800">
        <div className="flex items-center gap-2 text-sm font-medium text-stone-700 dark:text-stone-200"><FileDiff size={16} /> Patch review</div>
        <button type="button" onClick={onClose} aria-label="Close patch review" className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"><X size={17} /></button>
      </div>
      <PatchPlans sessionId={sessionId} revision={planRevision + localPlanRevision} isHost={isHost} onRefreshPatches={onRefresh} />
      {loading && patches.length === 0 ? (
        <p role="status" className="p-4 text-sm text-stone-500">Loading patches…</p>
      ) : loadError && patches.length === 0 ? (
        <div role="alert" className="space-y-2 p-4 text-sm text-rose-700 dark:text-rose-300"><p>{loadError}</p><button type="button" onClick={onRetry} className="font-medium underline">Retry</button></div>
      ) : (
        <>
          {loadError && <div role="alert" className="flex items-center justify-between gap-2 border-b px-4 py-2 text-xs text-rose-700 dark:text-rose-300"><span>{loadError}</span><button type="button" onClick={onRetry} className="underline">Retry</button></div>}
          <PatchList patches={patches} activePatchId={activePatchId} onOpen={openPatch} />
          {tabs.length > 0 && <div role="tablist" aria-label="Open patch tabs" className="flex shrink-0 overflow-x-auto border-b border-stone-200 dark:border-stone-800">
            {tabs.map((tab) => {
              const patch = patches.find((item) => item.id === tab.patchId);
              if (!patch) return null;
              const selected = active !== null && sameTab(active, tab);
              return (
                <div key={`${tab.type}-${tab.patchId}`} role="presentation" className={`flex max-w-48 shrink-0 items-center border-r border-stone-200 dark:border-stone-800 ${selected ? "bg-stone-100 dark:bg-stone-800" : ""}`}>
                  <button type="button" role="tab" aria-selected={selected} title={`${patch.path} (${tab.type})`}
                    onClick={() => { setActive(tab); onUserFocus(); }}
                    className="flex min-w-0 items-center gap-2 px-3 py-2 text-xs text-stone-600 dark:text-stone-300">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${patch?.status === "pending" ? "bg-amber-500" : patch?.status === "accepted" || patch?.status === "applied" ? "bg-emerald-500" : patch?.status === "stale" ? "bg-rose-500" : "bg-stone-300"}`} />
                    {tab.type === "diff" ? <FileDiff size={14} /> : <FileCode size={14} />}
                    <span className="truncate">{basename(patch.path)}</span>
                  </button>
                  <button type="button" aria-label={`Close ${basename(patch.path)} ${tab.type} tab`} onClick={() => closeTab(tab)} className="mr-1 rounded p-1 text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700"><X size={12} /></button>
                </div>
              );
            })}
          </div>}
          {activePatch && active?.type === "file" ? (
            <div className="min-h-0 flex-1 overflow-auto p-4">
              <p className="mb-3 break-all font-mono text-xs text-stone-500">{activePatch.path} · Proposed file</p>
              {activePatch.new_content === undefined ? <p className="text-sm text-stone-500">File preview unavailable.</p> : <pre className="font-mono text-xs leading-5 text-stone-700 dark:text-stone-200">{activePatch.new_content}</pre>}
            </div>
          ) : activePatch ? (
            <DiffView key={activePatch.id} sessionId={sessionId} commentRevision={commentRevision} patch={activePatch} isHost={isHost} onDecision={onDecision} onOpenFile={() => openFile(activePatch)}
              onPlanCreated={async () => { setLocalPlanRevision((value) => value + 1); }} />
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-sm text-stone-400">
              {patches.length ? "Select a patch proposal to review its diff." : "When Talon proposes a code change, it will appear here."}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
