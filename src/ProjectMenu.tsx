import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArchiveRestore,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { updateProject, deleteProject } from "./api";
import { useToast } from "./Toast";
import ConfirmDialog from "./ConfirmDialog";

type ProjectMenuProps = {
  projectId: string;
  currentName: string;
  archived?: boolean;
  onRenamed: (projectId: string, name: string) => void;
  onDeleted: (projectId: string) => void;
  onArchivedChange: (projectId: string, archived: boolean) => void
};

export default function ProjectMenu(
  { projectId, currentName, archived = false, onRenamed, onDeleted, onArchivedChange, }: ProjectMenuProps,  
) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState(currentName);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const showToast = useToast();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function toggleOpen(e: React.MouseEvent) {
    e.stopPropagation();
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 4, left: rect.right - 144 });
    }
    setOpen((prev) => !prev);
  }

  async function handleArchive(next: boolean) {
    setOpen(false);
    try {
      await updateProject(projectId, { archived: next });
      onArchivedChange(projectId, next);
      showToast("success", next ? "Project archived" : "Project restored");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Couldn't update project",
      );
    }
  }

  async function handleRename() {
    const name = newName.trim();
    if (!name || name === currentName) {
      setNewName(currentName);
      setRenaming(false);
      return;
    }
    if (name.length > 100) {
      showToast("error", "Project name must be 100 characters or fewer");
      return;
    }
    try {
      await updateProject(projectId, { name });
      onRenamed(projectId, name);
      showToast("success", "Project renamed");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Couldn't rename project",
      );
      setNewName(currentName);
    } finally {
      setRenaming(false);
    }
  }

  async function confirmDelete() {
    setConfirmOpen(false);
    try {
      await deleteProject(projectId);
      onDeleted(projectId);
      showToast("success", "Project deleted");
    } catch (err) {
      showToast(
        "error",
        err instanceof Error ? err.message : "Couldn't delete project",
      );
    }
  }

  if (renaming) {
    return (
      <input
        autoFocus
        value={newName}
        maxLength={100}
        onChange={(e) => setNewName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void handleRename();
          if (e.key === "Escape") {
            setNewName(currentName);
            setRenaming(false);
          }
        }}
        onBlur={() => void handleRename()}
        onClick={(e) => e.stopPropagation()}
        aria-label="Project name"
        className="w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm outline-none"
      />
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        aria-label={`${currentName} project options`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="menu-no-inset rounded p-1 opacity-0 transition-opacity hover:bg-stone-200 group-hover:opacity-100 focus-visible:opacity-100"
      >
        <MoreHorizontal size={14} />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: "fixed", top: menuPos.top, left: menuPos.left }}
            className="menu-no-inset z-9999 w-36 rounded-lg border border-stone-200 bg-white py-1 shadow-lg"
          >
            <button
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                setNewName(currentName);
                setRenaming(true);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50"
            >
              <Pencil size={13} /> Rename
            </button>

            <button
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                void handleArchive(!archived);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50"
            >
              {archived ? (
                <>
                  <ArchiveRestore size={13} /> Restore
                </>
              ) : (
                <>
                  <Archive size={13} /> Archive
                </>
              )}
            </button>

            <button
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                setConfirmOpen(true);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-rose-600 hover:bg-rose-50"
            >
              <Trash2 size={13} /> Delete
            </button>
          </div>,
          document.body,
        )}

      {confirmOpen &&
        createPortal(
          <ConfirmDialog
            title="Delete project"
            message="This deletes the project and its source folders. Its sessions are kept and move to your general sessions."
            confirmLabel="Delete"
            danger
            onConfirm={confirmDelete}
            onCancel={() => setConfirmOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
