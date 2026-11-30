import { useEffect, useState } from "react";
import { FileDiff, X } from "lucide-react";
import type { Patch } from "../../api";
import DiffView from "./DiffView";
import PatchList from "./PatchList";

type PatchTab = { type: "diff"; patchId: string };
type FileTab = { type: "file"; path: string };
type PaneTab = PatchTab | FileTab;

type PatchPaneProps = {
  patches: Patch[];
  loading: boolean;
  loadError: string | null;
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

export default function PatchPane({ patches, loading, loadError, isHost, requestedPatch,
  onRequestedPatchConsumed, onDecision, onClose, onUserFocus }: PatchPaneProps) {
  const [tabs, setTabs] = useState<PaneTab[]>([]);
  const [active, setActive] = useState<PaneTab | null>(null);

  useEffect(() => {
    if (!requestedPatch) return;
    const patchTab: PatchTab = { type: "diff", patchId: requestedPatch.id };
    setTabs((current) => current.some((tab) => tab.type === "diff" && tab.patchId === patchTab.patchId)
      ? current : [...current, patchTab]);
    setActive(patchTab);
    onRequestedPatchConsumed();
  }, [requestedPatch, onRequestedPatchConsumed]);

  const activePatch = active?.type === "diff" ? patches.find((patch) => patch.id === active.patchId) : undefined;
  const activePatchId = active?.type === "diff" ? active.patchId : null;

  function openPatch(patch: Patch) {
    const tab: PatchTab = { type: "diff", patchId: patch.id };
    setTabs((current) => current.some((item) => item.type === "diff" && item.patchId === patch.id)
      ? current : [...current, tab]);
    setActive(tab);
    onUserFocus();
  }

  function closeTab(tabToClose: PaneTab) {
    setTabs((current) => current.filter((tab) => !(tab.type === tabToClose.type &&
      (tab.type === "diff" ? tabToClose.type === "diff" && tab.patchId === tabToClose.patchId
        : tabToClose.type === "file" && tab.path === tabToClose.path))));
    if (active?.type === tabToClose.type &&
      (active.type === "diff" ? tabToClose.type === "diff" && active.patchId === tabToClose.patchId
        : tabToClose.type === "file" && active.path === tabToClose.path)) {
      setActive(null);
    }
  }

  return (
    <aside aria-label="Patch proposals" className="fixed inset-0 z-50 flex min-h-0 flex-col border-l border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-950 md:relative md:inset-auto md:z-auto md:h-full md:w-[45%] md:max-w-[680px] md:shrink-0 md:shadow-none">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-stone-200 px-4 dark:border-stone-800">
        <div className="flex items-center gap-2 text-sm font-medium text-stone-700 dark:text-stone-200"><FileDiff size={16} /> Patch review</div>
        <button type="button" onClick={onClose} aria-label="Close patch review" className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"><X size={17} /></button>
      </div>
      {loading && patches.length === 0 ? (
        <p className="p-4 text-sm text-stone-500">Loading patches…</p>
      ) : loadError && patches.length === 0 ? (
        <p role="alert" className="p-4 text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
      ) : (
        <>
          <PatchList patches={patches} activePatchId={activePatchId} onOpen={openPatch} />
          <div role="tablist" aria-label="Open patch diffs" className="flex shrink-0 overflow-x-auto border-b border-stone-200 dark:border-stone-800">
            {tabs.map((tab) => {
              const patch = tab.type === "diff" ? patches.find((item) => item.id === tab.patchId) : undefined;
              if (tab.type === "diff" && !patch) return null;
              const selected = active?.type === tab.type && (tab.type === "diff"
                ? active.type === "diff" && active.patchId === tab.patchId
                : active.type === "file" && active.path === tab.path);
              return (
                <div key={tab.type === "diff" ? tab.patchId : tab.path} role="presentation" className={`flex max-w-48 shrink-0 items-center border-r border-stone-200 dark:border-stone-800 ${selected ? "bg-stone-100 dark:bg-stone-800" : ""}`}>
                  <button type="button" role="tab" aria-selected={selected} title={tab.type === "diff" ? patch?.path : tab.path}
                    onClick={() => { setActive(tab); onUserFocus(); }}
                    className="flex min-w-0 items-center gap-2 px-3 py-2 text-xs text-stone-600 dark:text-stone-300">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${patch?.status === "pending" ? "bg-amber-500" : patch?.status === "accepted" || patch?.status === "applied" ? "bg-emerald-500" : patch?.status === "stale" ? "bg-rose-500" : "bg-stone-300"}`} />
                    <span className="truncate">{tab.type === "diff" ? basename(patch?.path ?? "") : basename(tab.path)}</span>
                  </button>
                  <button type="button" aria-label={`Close ${tab.type === "diff" ? basename(patch?.path ?? "diff") : basename(tab.path)} tab`} onClick={() => closeTab(tab)} className="mr-1 rounded p-1 text-stone-400 hover:bg-stone-200 dark:hover:bg-stone-700"><X size={12} /></button>
                </div>
              );
            })}
          </div>
          {activePatch ? (
            <DiffView patch={activePatch} isHost={isHost} onDecision={onDecision} />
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
