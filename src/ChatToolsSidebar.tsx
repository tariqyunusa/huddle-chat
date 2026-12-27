import { useEffect, useRef, useState } from "react";
import {
  FileDiff,
  GitCompareArrows,
  Search,
  Upload,
  UserPlus,
  X,
} from "lucide-react";

type ChatToolsSidebarProps = {
  hasAttachedRepo: boolean;
  pendingPatchCount: number;
  onOpenRepositories: () => void;
  onOpenPatchReview: () => void;
  onUploadFile: () => void;
  onInvitePeople: () => void;
  onClose: () => void;
};

export default function ChatToolsSidebar({
  hasAttachedRepo,
  pendingPatchCount,
  onOpenRepositories,
  onOpenPatchReview,
  onUploadFile,
  onInvitePeople,
  onClose,
}: ChatToolsSidebarProps) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const tools = [
    {
      title: "Patch review",
      description: pendingPatchCount
        ? `Review ${pendingPatchCount} pending code ${pendingPatchCount === 1 ? "change" : "changes"}`
        : "Review and decide on code changes",
      searchText: "code review patch diff changes accept reject",
      icon: FileDiff,
      action: onOpenPatchReview,
      disabled: !hasAttachedRepo && pendingPatchCount === 0,
      badge: pendingPatchCount > 0 ? String(pendingPatchCount) : undefined,
    },
    {
      title: "Code repositories",
      description: hasAttachedRepo
        ? "Browse or manage connected repositories"
        : "Connect a GitHub repository to this session",
      searchText: "github repository repositories source code connect",
      icon: GitCompareArrows,
      action: onOpenRepositories,
    },
    {
      title: "Upload a file",
      description: "Share a PDF or source file in chat",
      searchText: "upload attach share document pdf file",
      icon: Upload,
      action: onUploadFile,
    },
    {
      title: "Invite people",
      description: "Add collaborators to this session",
      searchText: "invite participants collaborators members",
      icon: UserPlus,
      action: onInvitePeople,
    },
  ];
  const normalizedQuery = query.trim().toLowerCase();
  const filteredTools = tools.filter((tool) =>
    `${tool.title} ${tool.description} ${tool.searchText}`
      .toLowerCase()
      .includes(normalizedQuery),
  );

  const recommendation = pendingPatchCount > 0
    ? {
        title: "Review pending changes",
        description: `${pendingPatchCount} code ${pendingPatchCount === 1 ? "change is" : "changes are"} waiting for review.`,
        actionLabel: "Open patch review",
        action: onOpenPatchReview,
      }
    : !hasAttachedRepo
      ? {
          title: "Connect a repository",
          description: "Give this session code context and enable patch review.",
          actionLabel: "Browse repositories",
          action: onOpenRepositories,
        }
      : {
          title: "Patch review is ready",
          description: "Review code changes proposed during this session.",
          actionLabel: "Open patch review",
          action: onOpenPatchReview,
        };

  return (
    <aside
      id="chat-tools-sidebar"
      aria-label="Tools and recommendations"
      className="fixed inset-0 z-50 flex min-h-0 flex-col border-l border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-950 md:relative md:inset-auto md:z-auto md:h-full md:w-[45%] md:max-w-[680px] md:shrink-0 md:shadow-none"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-stone-200 px-4 dark:border-stone-800">
        <div>
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100">Tools</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">Find an action for this session</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tools sidebar"
          className="rounded-lg p-2 text-stone-500 transition-colors hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
        >
          <X size={17} />
        </button>
      </div>

      <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto p-4">
        <label className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 dark:border-stone-700 dark:bg-stone-900">
          <Search size={16} className="shrink-0 text-stone-400" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tools"
            aria-label="Search tools"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-stone-800 outline-none placeholder:text-stone-400 dark:text-stone-100"
          />
        </label>

        {!normalizedQuery && (
          <section className="mt-6">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400">Recommended</h3>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-stone-700 dark:bg-stone-900">
              <p className="text-sm font-medium text-stone-800 dark:text-stone-100">{recommendation.title}</p>
              <p className="mt-1 text-xs leading-5 text-stone-500 dark:text-stone-400">{recommendation.description}</p>
              <button
                type="button"
                onClick={recommendation.action}
                className="mt-3 rounded-lg bg-stone-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white"
              >
                {recommendation.actionLabel}
              </button>
            </div>
          </section>
        )}

        <section className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-400">
            {normalizedQuery ? "Search results" : "All tools"}
          </h3>
          {filteredTools.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 px-3 py-5 text-center text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400">
              No tools match “{query}”.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.title}
                    type="button"
                    disabled={tool.disabled}
                    onClick={tool.action}
                    className="flex min-w-0 flex-col items-start gap-2 rounded-xl border border-stone-200 p-3 text-left transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-800 dark:hover:bg-stone-900"
                  >
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300">
                      <Icon size={16} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-stone-800 dark:text-stone-100">
                        {tool.title}
                        {tool.badge && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-white">{tool.badge}</span>}
                      </span>
                      <span className="mt-0.5 block text-xs leading-5 text-stone-500 dark:text-stone-400">{tool.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
