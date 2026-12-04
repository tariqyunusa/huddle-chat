import { useEffect, useRef, useState } from "react";
import { FolderKanban, Plus, FolderOpen, Link2, X, ChevronDown } from "lucide-react";
import {
  createProject,
  fetchProjects,
  type ProjectSummary,
  type ProjectSourceFolder,
} from "./api";
import { projectIcons, type ProjectIcon } from "./projectIcon";

type ProjectsViewProps = {
  createProjectRequested: boolean;
  onCreateProjectRequestHandled: () => void;
  onProjectsChanged: () => Promise<void>;
  onCreateSession: (projectId: string) => Promise<void>;
};

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently updated"
    : `Updated ${date.toLocaleDateString()}`;
}


export default function ProjectsView({
  createProjectRequested,
  onCreateProjectRequestHandled,
  onProjectsChanged,
  onCreateSession,
}: ProjectsViewProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogClosing, setDialogClosing] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<ProjectIcon>("folder");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [sourceKind, setSourceKind] = useState<"local" | "remote">("local");
  const [sourceFolders, setSourceFolders] = useState<ProjectSourceFolder[]>([]);
  const [removingFolderKeys, setRemovingFolderKeys] = useState<string[]>([]);
  const [remoteFolder, setRemoteFolder] = useState("");
  const dialogRef = useRef<HTMLFormElement>(null);
  const dialogTriggerRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const folderRemovalTimersRef = useRef(new Map<string, number>());

  function clearFolderRemovalTimers() {
    for (const timer of folderRemovalTimersRef.current.values()) window.clearTimeout(timer);
    folderRemovalTimersRef.current.clear();
    setRemovingFolderKeys([]);
  }

  function removeSourceFolder(folder: ProjectSourceFolder) {
    const key = `${folder.kind}-${folder.path}`;
    const finishRemoval = () => {
      setSourceFolders((current) => current.filter((item) => `${item.kind}-${item.path}` !== key));
      setRemovingFolderKeys((current) => current.filter((item) => item !== key));
      folderRemovalTimersRef.current.delete(key);
    };
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishRemoval();
      return;
    }
    if (folderRemovalTimersRef.current.has(key)) return;
    setRemovingFolderKeys((current) => [...current, key]);
    folderRemovalTimersRef.current.set(key, window.setTimeout(finishRemoval, 150));
  }

  function openCreateDialog() {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
    clearFolderRemovalTimers();
    dialogTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError("");
    setName("");
    setIcon("folder");
    setIconPickerOpen(false);
    setSourceFolders([]);
    setSourceKind("local");
    setRemoteFolder("");
    setDialogClosing(false);
    setDialogOpen(true);
  }

  function closeCreateDialog(animate = true, force = false) {
    if (saving && !force) return;
    const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reducedMotion) {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
      setDialogOpen(false);
      setDialogClosing(false);
      return;
    }
    if (dialogClosing) return;
    setDialogClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setDialogOpen(false);
      setDialogClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    for (const timer of folderRemovalTimersRef.current.values()) window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!dialogOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusInitial = requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>("input:not([type=file]), button")?.focus();
    });
    return () => {
      cancelAnimationFrame(focusInitial);
      document.body.style.overflow = previousOverflow;
      requestAnimationFrame(() => dialogTriggerRef.current?.focus());
    };
  }, [dialogOpen]);

  function handleDialogKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeCreateDialog(false);
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  async function loadProjects() {
    setLoading(true);
    setError("");
    try {
      setProjects(await fetchProjects());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load projects");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProjects();
  }, []);

  useEffect(() => {
    if (!createProjectRequested) return;
    clearFolderRemovalTimers();
    dialogTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError("");
    setName("");
    setIcon("folder");
    setIconPickerOpen(false);
    setSourceFolders([]);
    setSourceKind("local");
    setRemoteFolder("");
    setDialogClosing(false);
    setDialogOpen(true);
    onCreateProjectRequestHandled();
  }, [createProjectRequested, onCreateProjectRequestHandled]);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const cleanName = name.trim();
  if (!cleanName || cleanName.length > 100) {
    setError("Project name must be between 1 and 100 characters.");
    return;
  }
  setSaving(true);
  setError("");
  try {
    if (!sourceFolders.length) {
      setError("Add at least one source folder for context.");
      return;
    }
    const created = await createProject({ name: cleanName, icon, source_folders: sourceFolders });
    setProjects((current) => [created, ...current]);
    void onProjectsChanged();
    closeCreateDialog(true, true);
    setName("");
    setIcon("folder");
    setSourceFolders([]);
    await onCreateSession(created.id);
  } catch (err) {
    setError(err instanceof Error ? err.message : "Couldn't create project");
  } finally {
    setSaving(false);
  }
}

  async function handleNewSession(projectId: string) {
    setCreatingSession(true);
    setError("");
    try {
      await onCreateSession(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create session");
    } finally {
      setCreatingSession(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-5 py-8 sm:px-8">
      <div className="mb-6 flex items-center justify-between gap-4">
            <div><h1 className="text-2xl font-semibold text-stone-800">Projects</h1><p className="mt-1 text-sm text-stone-500">Keep related Huddle sessions together.</p></div>
            <button type="button" onClick={openCreateDialog} className="inline-flex items-center gap-2 rounded-lg bg-stone-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-stone-900 focus-visible:outline  focus-visible:outline-offset-2 focus-visible:outline-stone-500 active:scale-[0.98]"><Plus size={16} /> Create project</button>
          </div>
          {loading ? <p className="py-12 text-center text-sm text-stone-500">Loading projects…</p> : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 px-5 py-14 text-center"><FolderKanban className="mx-auto mb-3 text-stone-400" size={28} /><p className="mb-1 font-medium text-stone-700">No projects yet</p><p className="mb-5 text-sm text-stone-500">Create a project to group related sessions.</p><button type="button" onClick={openCreateDialog} className="rounded-lg bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 focus-visible:outline  focus-visible:outline-offset-2 focus-visible:outline-stone-500 active:scale-[0.98]">Create project</button></div>
          ) : <div className="grid gap-3 sm:grid-cols-2">{projects.map((item) => { const IconView = projectIcons[(item.icon as ProjectIcon) in projectIcons ? item.icon as ProjectIcon : "folder"]; return <article key={item.id} className="rounded-xl border border-stone-200 bg-white p-4"><div className="flex items-center gap-2 truncate font-medium text-stone-800"><IconView size={17} className="shrink-0 text-stone-500" />{item.name}</div><span className="mt-1 block min-h-5 truncate text-sm text-stone-500">{item.source_folders?.length ? `${item.source_folders.length} source ${item.source_folders.length === 1 ? "folder" : "folders"}` : "No source folders"}</span><span className="mt-4 flex justify-between text-xs text-stone-400"><span>{item.session_count} {item.session_count === 1 ? "session" : "sessions"}</span><span>{dateLabel(item.updated_at)}</span></span><button type="button" onClick={() => void handleNewSession(item.id)} disabled={creatingSession} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-stone-800 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 disabled:opacity-50"><Plus size={15} />{creatingSession ? "Creating…" : "New session"}</button></article>; })}</div>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {dialogOpen && <div data-state={dialogClosing ? "closing" : "open"} className="project-dialog-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-3 sm:items-center sm:p-4" onKeyDown={handleDialogKeyDown} onMouseDown={(event) => { if (event.target === event.currentTarget) closeCreateDialog(); }}>
        <form ref={dialogRef} data-state={dialogClosing ? "closing" : "open"} onSubmit={handleCreate} role="dialog" aria-modal="true" aria-labelledby="create-project-title" className="project-dialog-panel my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-6">
          <header className="mb-5 flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
            <div><h2 id="create-project-title" className="text-lg font-semibold text-stone-800">Create project and session</h2><p className="mt-1 text-sm text-stone-500">Choose a name and source folders. Your first session opens as soon as the project is created.</p></div>
            <button type="button" onClick={() => closeCreateDialog()} disabled={saving} aria-label="Close create project dialog" className="-mr-1 -mt-1 rounded-lg p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800 focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.97] disabled:opacity-50"><X size={18} /></button>
          </header>
          <label className="mb-1.5 block text-sm font-medium text-stone-700" htmlFor="new-project-name">Name <span className="text-red-600" aria-hidden="true">*</span></label>
          <div className={`project-dialog-name relative mb-6 ${iconPickerOpen ? "z-30" : "z-0"}`}>
            <button type="button" aria-label="Choose project icon" aria-expanded={iconPickerOpen} aria-haspopup="grid" onClick={() => setIconPickerOpen((open) => !open)} className="absolute left-1.5 top-1/2 z-10 flex -translate-y-1/2 items-center gap-1 rounded-md p-1.5 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800 focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.97]">{(() => { const IconView = projectIcons[icon]; return <IconView size={17} />; })()}<ChevronDown size={12} /></button>
            <input id="new-project-name" value={name} required maxLength={100} onChange={(event) => setName(event.target.value)} autoFocus aria-describedby="project-name-hint" className="w-full rounded-lg border border-stone-200 py-2.5 pl-12 pr-3 text-sm outline-none transition-colors focus:border-stone-400 focus:ring-2 focus:ring-stone-200" />
            <span id="project-name-hint" className="sr-only">Required, up to 100 characters.</span>
            {iconPickerOpen && <div role="grid" aria-label="Project icons" className="project-dialog-popover absolute left-0 top-full z-20 mt-1 grid grid-cols-6 gap-1 rounded-lg border border-stone-200 bg-white p-2 shadow-lg">{Object.entries(projectIcons).map(([key, IconView]) => <button key={key} type="button" aria-label={`${key} icon`} aria-pressed={icon === key} onClick={() => { setIcon(key as ProjectIcon); setIconPickerOpen(false); }} className={`rounded-md p-2 transition-colors hover:bg-stone-100 focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.97] ${icon === key ? "bg-stone-100 text-stone-900" : "text-stone-500"}`}><IconView size={17} /></button>)}</div>}
          </div>
          <div role="group" aria-labelledby="source-folders-label" className="rounded-xl border border-stone-200 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><span id="source-folders-label" className="text-sm font-semibold text-stone-700">Source folders <span className="text-red-600" aria-hidden="true">*</span></span><div className="inline-flex rounded-lg bg-stone-100 p-1" role="group" aria-label="Source type"><button type="button" onClick={() => setSourceKind("local")} aria-pressed={sourceKind === "local"} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.97] ${sourceKind === "local" ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-700"}`}><FolderOpen size={14} /> Local</button><button type="button" onClick={() => setSourceKind("remote")} aria-pressed={sourceKind === "remote"} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.97] ${sourceKind === "remote" ? "bg-white text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-700"}`}><Link2 size={14} /> Remote</button></div></div>2
            {sourceKind === "local" ? <label className="project-dialog-section block cursor-pointer rounded-lg border border-dashed border-stone-300 px-4 py-5 text-center text-sm text-stone-600 transition-colors hover:bg-stone-50 focus-within:outline  focus-within:outline-stone-400"><FolderOpen className="mx-auto mb-1.5" size={19} />Choose a folder from your computer<input type="file" multiple {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)} className="sr-only" onChange={(event) => { const files = Array.from(event.target.files ?? []); if (!files.length) return; const folderName = files[0].webkitRelativePath.split("/")[0]; if (folderName) setSourceFolders((current) => current.some((item) => item.kind === "local" && item.path === folderName) ? current : [...current, { kind: "local", name: folderName, path: folderName }]); event.target.value = ""; }} /></label> : <div className="project-dialog-section flex gap-2"><input aria-label="Remote folder URL" type="url" value={remoteFolder} onChange={(event) => setRemoteFolder(event.target.value)} placeholder="https://example.com/folder" className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none transition-colors focus:border-stone-400 focus:ring-2 focus:ring-stone-200" /><button type="button" onClick={() => { const value = remoteFolder.trim(); if (!value) return; try { const url = new URL(value); setSourceFolders((current) => current.some((item) => item.kind === "remote" && item.path === url.toString()) ? current : [...current, { kind: "remote", name: url.hostname + url.pathname, path: url.toString() }]); setRemoteFolder(""); setError(""); } catch { setError("Enter a valid remote folder URL."); } }} className="rounded-lg border border-stone-200 px-3 text-sm text-stone-700 transition-colors hover:bg-stone-50 focus-visible:outline focus-visible:outline- focus-visible:outline-stone-500 active:scale-[0.97]">Add</button></div>}
            {sourceFolders.length > 0 && <ul aria-label="Added source folders" className="mt-3 space-y-1.5">{sourceFolders.map((folder) => { const key = `${folder.kind}-${folder.path}`; return <li key={key} data-removing={removingFolderKeys.includes(key)} className="project-dialog-folder flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2 text-sm"><span className="min-w-0 truncate text-stone-700">{folder.name}<span className="ml-2 text-xs text-stone-400">{folder.kind}</span></span><button type="button" aria-label={`Remove ${folder.name}`} onClick={() => removeSourceFolder(folder)} className="rounded-md p-1 text-stone-400 transition-colors hover:bg-stone-200 hover:text-stone-800 focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.97]"><X size={15} /></button></li>; })}</ul>}
            <p className="mt-2.5 text-xs leading-relaxed text-stone-500">Local folders are selected in your browser. Remote folders need a shareable URL.</p>
          </div>
          {error && <p role="alert" className="project-dialog-error mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <footer className="mt-5 flex justify-end gap-2 border-t border-stone-100 pt-4"><button type="button" onClick={() => closeCreateDialog()} disabled={saving} className="rounded-lg px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 focus-visible:outline  focus-visible:outline-stone-500 active:scale-[0.98] disabled:opacity-50">Cancel</button><button type="submit" disabled={saving || removingFolderKeys.length > 0} className="rounded-lg bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 focus-visible:outline  focus-visible:outline-offset-2 focus-visible:outline-stone-500 active:scale-[0.98] disabled:cursor-wait disabled:opacity-50">{saving ? "Creating…" : "Create project and session"}</button></footer>
        </form>
      </div>}
    </section>
  );
}
