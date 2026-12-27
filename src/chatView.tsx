import { useCallback, useEffect, useRef, useState } from "react";
import { BACKEND_HOST, fetchModels, fetchParticipants, getSessionRepos, updateSessionModel, type ModelOption, type Participant } from "./api";
import {
  Plus,
  GitCompareArrows,
  CornerDownLeft,
  Upload,
  FileText,
  Loader2,
  X,
  PanelRight,
} from "lucide-react";
import { useToast } from "./Toast";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import MermaidDiagram from "./MermaidDiagram";
import InviteModal from "./InviteModal";
import RepoPanel from "./RepoPanel";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import PatchPane from "./features/patches/PatchPane";
import { usePatches } from "./features/patches/usePatches";
import ChatToolsSidebar from "./ChatToolsSidebar";

type ChatMessage = {
  type: "message" | "thinking" | "error" | "document_shared";
  author?: string;
  content?: string;
  title?: string;
  shared_by?: string;
  thumb?: string;
  kind: "pdf" | "text";
};

type ChatViewProps = {
  sessionId: string;
  displayName: string;
  isHost: boolean;
  modelId: string | null;
  modelName: string;
  onModelUpdate?: (sessionId: string, modelId: string | null, modelName: string) => void;
  title: string | null;
  onTitleUpdate?: (sessionId: string, title: string) => void;
  onUsageUpdate?: (tokensUsed: number, tokensLimit: number) => void;
};

type Attachment = {
  id: string;
  name: string;
  kind: "pdf" | "text";
  status: "loading" | "ready";
  text: string;
  truncated: boolean;
  thumb?: string;
};

const PARTICIPANT_COLORS = [
  {
    text: "text-emerald-700",
    bg: "bg-emerald-700",
    bubble: "bg-emerald-100 text-emerald-900",
  },
  {
    text: "text-amber-700",
    bg: "bg-amber-700",
    bubble: "bg-amber-100 text-amber-900",
  },
  {
    text: "text-rose-700",
    bg: "bg-rose-700",
    bubble: "bg-rose-100 text-rose-900",
  },
  {
    text: "text-violet-700",
    bg: "bg-violet-700",
    bubble: "bg-violet-100 text-violet-900",
  },
  {
    text: "text-cyan-700",
    bg: "bg-cyan-700",
    bubble: "bg-cyan-100 text-cyan-900",
  },
];

const MAX_DOC_CHARS = 20_000;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 3;

const CONNECTOR_SUGGESTIONS = [
  { id: "github", name: "GitHub", terms: ["github", "repo", "repository", "pull request", "prs", "pr", "github issue", "commit"], logo: "/logos/GitHub_light.svg", darkLogo: "/logos/GitHub_dark.svg", detail: "Choose a repository to add it to this chat", action: "Choose repo", available: true },
  { id: "slack", name: "Slack", terms: ["slack", "channel", "workspace message"], logo: "/logos/slack.svg", detail: "Bring team conversations into this chat", action: "Coming soon", available: false },
  { id: "gmail", name: "Gmail", terms: ["gmail", "email", "inbox", "mail"], logo: "/logos/gmail.svg", detail: "Find and discuss email in this chat", action: "Coming soon", available: false },
  { id: "google-drive", name: "Google Drive", terms: ["google drive", "drive", "google docs", "docs", "sheets", "spreadsheet"], detail: "Find and discuss your files", action: "Coming soon", available: false },
  { id: "notion", name: "Notion", terms: ["notion", "wiki", "knowledge base"], detail: "Connect your team notes and docs", action: "Coming soon", available: false },
  { id: "linear", name: "Linear", terms: ["linear", "roadmap", "linear issue"], detail: "Bring projects and roadmaps into this chat", action: "Coming soon", available: false },
  { id: "jira", name: "Jira", terms: ["jira", "jira issue", "sprint", "ticket"], detail: "Explore project work alongside your team", action: "Coming soon", available: false },
  { id: "confluence", name: "Atlassian Confluence", terms: ["confluence", "atlassian"], detail: "Find and discuss team documentation", action: "Coming soon", available: false },
];

function decorateComposerMention(root: HTMLElement, participants: Participant[]): string | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  let editableTail: Text | null = null;
  while ((node = walker.nextNode())) {
    if (!node.parentElement?.closest("[data-composer-token]")) editableTail = node as Text;
  }
  if (!editableTail) return null;

  const value = editableTail.data;
  const trimmed = value.trimEnd();
  const candidates = [
    ...CONNECTOR_SUGGESTIONS.flatMap((connector) => connector.terms.map((term) => ({
      kind: "connector" as const,
      id: connector.id,
      name: connector.name,
      term,
      logo: connector.logo,
      darkLogo: connector.darkLogo,
    }))),
    ...participants.filter((person) => person.display_name.trim()).map((person) => ({
      kind: "participant" as const,
      id: person.user_id,
      name: person.display_name.trim(),
      term: `@${person.display_name.trim()}`,
    })),
  ];
  const match = candidates
    .map((candidate) => {
      const index = trimmed.length - candidate.term.length;
      if (index < 0 || trimmed.slice(index).toLocaleLowerCase() !== candidate.term.toLocaleLowerCase()) return null;
      const previous = trimmed[index - 1];
      if (previous && /[\p{L}\p{N}_]/u.test(previous)) return null;
      return { ...candidate, index, text: trimmed.slice(index) };
    })
    .filter((candidate) => candidate !== null)
    .sort((a, b) => b!.index - a!.index || b!.text.length - a!.text.length)[0];
  if (!match) return null;

  const before = value.slice(0, match.index);
  const after = value.slice(match.index + match.text.length);
  const chip = document.createElement("span");
  chip.contentEditable = "false";
  chip.dataset.composerToken = match.kind;
  chip.className = match.kind === "participant"
    ? `connector-mention participant-mention ${colorForAuthor(match.name).bg}`
    : "connector-mention";
  if (match.kind === "connector" && match.logo) {
    const logo = document.createElement("img");
    logo.src = match.logo;
    logo.alt = "";
    logo.className = "connector-mention-logo connector-logo-light";
    chip.append(logo);
  }
  if (match.kind === "connector" && match.darkLogo) {
    const logo = document.createElement("img");
    logo.src = match.darkLogo;
    logo.alt = "";
    logo.className = "connector-mention-logo connector-logo-dark";
    chip.append(logo);
  }
  const label = document.createElement("span");
  label.textContent = match.name;
  chip.append(label);

  const fragment = document.createDocumentFragment();
  if (before) fragment.append(document.createTextNode(before));
  fragment.append(chip);
  const afterNode = document.createTextNode(after);
  if (after) fragment.append(afterNode);
  editableTail.parentNode?.replaceChild(fragment, editableTail);

  const range = document.createRange();
  if (after) range.setStart(afterNode, 0);
  else range.setStartAfter(chip);
  range.collapse(true);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return root.textContent;
}

async function readPdf(file: File): Promise<{ text: string; thumb?: string }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;

  const pages: string[] = [];
  let total = 0;
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    const pageText = content.items
      .map((it: any) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : ""))
      .join("");
    pages.push(pageText);
    total += pageText.length;
    if (total > MAX_DOC_CHARS) break; // we only keep this much anyway
  }

  let thumb: string | undefined;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 180 / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      thumb = canvas.toDataURL("image/jpeg", 0.7);
    }
  } catch {
    /* the thumbnail is optional */
  }
  return {
    text: pages
      .join("\n\n")
      .replace(/[ \t]+\n/g, "\n")
      .trim(),
    thumb,
  };
}

// async function extractPdfText(file: File): Promise<string> {
//   const pdfjs = await import("pdfjs-dist");
//   pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
//   const data = new Uint8Array(await file.arrayBuffer());
//   const pdf = await pdfjs.getDocument({ data }).promise;
//   const pages: string[] = [];
//   for (let i = 1; i <= pdf.numPages; i++) {
//     const content = await (await pdf.getPage(i)).getTextContent();
//     pages.push(
//       content.items
//         .map((it: any) =>
//           "str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "",
//         )
//         .join(""),
//     );
//   }
//   return pages
//     .join("\n\n")
//     .replace(/[ \t]+\n/g, "\n")
//     .trim();
// }

function colorForAuthor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PARTICIPANT_COLORS[Math.abs(hash) % PARTICIPANT_COLORS.length];
}

function Avatar({ name }: { name: string }) {
  const initial = name.charAt(0).toUpperCase();
  const colorClass = colorForAuthor(name).bg;
  return (
    <div
      className={`w-7 h-7 rounded-full ${colorClass} text-white text-xs font-medium flex items-center justify-center border-2 border-white`}
      title={name}
    >
      {initial}
    </div>
  );
}

export default function ChatView({
  sessionId,
  displayName,
  isHost,
  modelId,
  modelName,
  onModelUpdate,
  title,
  onTitleUpdate,
  onUsageUpdate,
}: ChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [dismissedConnectorSuggestion, setDismissedConnectorSuggestion] = useState(false);
  const [repoPanelOpen, setRepoPanelOpen] = useState(false);
  const [toolsSidebarOpen, setToolsSidebarOpen] = useState(false);
  const [hasAttachedRepo, setHasAttachedRepo] = useState(false);
  const [patchPaneOpen, setPatchPaneOpen] = useState(false);
  const [commentRevision, setCommentRevision] = useState(0);
  const [planRevision, setPlanRevision] = useState(0);
  const [requestedPatch, setRequestedPatch] = useState<{ id: string; requestId: number } | null>(null);
  const lastPatchFocusAt = useRef(0);
  const { patches, loading: patchesLoading, error: patchesError, refresh: refreshPatches, decide: decidePatch } = usePatches(sessionId);
  const pendingPatchCount = patches.filter((patch) => patch.status === "pending").length;
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const attachmentsRef = useRef<Attachment[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelSaving, setModelSaving] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [memorySaving, setMemorySaving] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const composerInputRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsCallbacksRef = useRef({ onTitleUpdate, onUsageUpdate });
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const attachButtonRef = useRef<HTMLButtonElement>(null);
  const menuItemsRef = useRef<Array<HTMLButtonElement | null>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const suggestedConnector = CONNECTOR_SUGGESTIONS.find((connector) =>
    connector.terms.some((term) => new RegExp(`\\b${term}\\b`, "i").test(input)),
  );
  const MIN_STATUS_MS = 800;
  const statusShownAt = useRef(0);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function updateAttachments(fn: (prev: Attachment[]) => Attachment[]) {
    const next = fn(attachmentsRef.current);
    attachmentsRef.current = next;
    setAttachments(next);
  }

  function showStatus(label: string) {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    const wait = Math.max(
      0,
      MIN_STATUS_MS - (Date.now() - statusShownAt.current),
    );
    statusTimer.current = setTimeout(() => {
      setThinking(true);
      setStatusLabel(label);
      statusShownAt.current = Date.now();
    }, wait);
  }

  function clearStatus() {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    setThinking(false);
    setStatusLabel(null);
    statusShownAt.current = 0;
  }

  const showToast = useToast();
  wsCallbacksRef.current = { onTitleUpdate, onUsageUpdate };

  useEffect(() => {
    setPatchPaneOpen(false);
    setToolsSidebarOpen(false);
    setRequestedPatch(null);
    lastPatchFocusAt.current = 0;
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    getSessionRepos(sessionId)
      .then((repos) => { if (active) setHasAttachedRepo(repos.length > 0); })
      .catch(() => { if (active) setHasAttachedRepo(false); });
    return () => { active = false; };
  }, [sessionId, repoPanelOpen]);

  const markPatchFocused = useCallback(() => {
    lastPatchFocusAt.current = Date.now();
  }, []);
  const consumeRequestedPatch = useCallback(() => {
    setRequestedPatch(null);
  }, []);
  const closeToolsSidebar = useCallback(() => {
    setToolsSidebarOpen(false);
  }, []);

  useEffect(() => {
    setMessages([]);
    nearBottomRef.current = true;
    setShowJumpToLatest(false);
    setThinking(false);
    setStatusLabel(null);
    setMemorySaving(false);
    updateAttachments(() => []);

    const token = localStorage.getItem("huddle_token");
    const isLocal =
      BACKEND_HOST.includes("localhost") || BACKEND_HOST.includes("127.0.0.1");
    const wsScheme = isLocal ? "ws" : "wss";
    const ws = new WebSocket(
      `${wsScheme}://${BACKEND_HOST}/ws/session/${sessionId}?token=${token}`,
    );
    wsRef.current = ws;

    ws.onmessage = (event) => {
      let data: any;
      try { data = JSON.parse(event.data); } catch { return; }
      if (!data || typeof data.type !== "string") return;

      if (data.type === "thinking") {
        setThinking(true);
        return;
      }
      if (data.type === "document_shared") {
        setMessages((prev) => [...prev, data]);
        return;
      }
      if (data.type === "talon_status") {
        if (data.phase === "idle") clearStatus();
        else showStatus(data.label);
        return;
      }
      if (data.type === "memory_status") {
        setMemorySaving(data.active);
        return;
      }

      if (data.type === "patch_proposed") {
        if (data.session_id && data.session_id !== sessionId) return;
        const patchId = data.patch?.id;
        if (typeof patchId !== "string") return;
        void refreshPatches().then(() => {
          if (Date.now() - lastPatchFocusAt.current < 4000) return;
          setToolsSidebarOpen(false);
          setPatchPaneOpen(true);
          setRequestedPatch({ id: patchId, requestId: Date.now() });
        }).catch(() => undefined);
        return;
      }

      if (data.type === "patch_updated") {
        if (data.session_id && data.session_id !== sessionId) return;
        void refreshPatches().catch(() => undefined);
        return;
      }

      if (data.type === "patch_comment") {
        if (data.session_id && data.session_id !== sessionId) return;
        setCommentRevision((current) => current + 1);
        return;
      }

      if (data.type === "patch_plan") {
        if (data.session_id && data.session_id !== sessionId) return;
        setPlanRevision((current) => current + 1);
        if (data.status === "pending") {
          setToolsSidebarOpen(false);
          setPatchPaneOpen(true);
        }
        return;
      }

      if (data.type === "session_title") {
        wsCallbacksRef.current.onTitleUpdate?.(sessionId, data.title);
        return;
      }

      if (data.type === "model_changed") {
        onModelUpdate?.(sessionId, data.model_id, data.model_name);
        return;
      }

      if (data.type === "usage") {
        wsCallbacksRef.current.onUsageUpdate?.(data.tokens_used, data.tokens_limit);
        return;
      }
      if (data.type === "error") {
        setThinking(false);
        setStatusLabel(null);
        showToast("error", data.content);
        return;
      }
      if (data.type === "message") {
        setThinking(false);
        setStatusLabel(null);
        setMessages((prev) => [...prev, data]);
      }
    };
    ws.onerror = () => {
      showToast("error", "Connection lost. Try refreshing the page.");
    };

    ws.onclose = (event) => {
      if (event.code === 4001) {
        showToast("error", "Your session expired. Please log in again.");
      }
    };

    return () => ws.close();
  }, [sessionId, displayName, onModelUpdate, refreshPatches, showToast]);

  useEffect(() => {
    fetchModels()
      .then(setModels)
      .catch(() => showToast("error", "Couldn't load available models."));
  }, [sessionId]);

  async function handleModelChange(nextModelId: string) {
    setModelSaving(true);
    try {
      const session = await updateSessionModel(sessionId, nextModelId);
      onModelUpdate?.(sessionId, session.model_id, session.model_name);
    } catch (error) {
      showToast("error", error instanceof Error ? error.message : "Couldn't change the session model.");
    } finally {
      setModelSaving(false);
    }
  }

  useEffect(() => {
    if (!attachMenuOpen) return;
    menuItemsRef.current[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!attachMenuRef.current?.contains(event.target as Node))
        setAttachMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAttachMenuOpen(false);
        attachButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [attachMenuOpen]);

  useEffect(() => {
    fetchParticipants(sessionId)
      .then(setParticipants)
      .catch(() => showToast("error", "Couldn't load participants."));
  }, [sessionId]);

  useEffect(() => {
    if (nearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    } else {
      setShowJumpToLatest(true);
    }
  }, [messages, thinking]);

  async function addFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (fileInputRef.current) fileInputRef.current.value = ""; // lets you re-pick the same file

    for (const file of files) {
      if (attachmentsRef.current.length >= MAX_ATTACHMENTS) {
        showToast("error", `You can attach up to ${MAX_ATTACHMENTS} files.`);
        break;
      }
      const used = attachmentsRef.current.reduce(
        (n, a) => n + a.text.length,
        0,
      );
      const room = MAX_DOC_CHARS - used;
      if (room <= 0) {
        showToast(
          "error",
          "No room left. The combined limit is 20,000 characters.",
        );
        break;
      }
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      if (isPdf && file.size > MAX_PDF_BYTES) {
        showToast(
          "error",
          `${file.name} is too large. The PDF limit is 10 MB.`,
        );
        continue;
      }

      const id = crypto.randomUUID();
      updateAttachments((prev) => [
        ...prev,
        {
          id,
          name: file.name,
          kind: isPdf ? "pdf" : "text",
          status: "loading",
          text: "",
          truncated: false,
        },
      ]);

      try {
        let raw: string;
        let thumb: string | undefined;
        try {
          if (isPdf) ({ text: raw, thumb } = await readPdf(file));
          else raw = await file.text();
        } catch {
          throw new Error(
            isPdf
              ? `Couldn't read ${file.name}.`
              : `${file.name} doesn't look like text.`,
          );
        }
        if (!raw.trim()) {
          throw new Error(
            isPdf
              ? `No selectable text found in ${file.name}. It may be a scanned PDF.`
              : `${file.name} is empty.`,
          );
        }
        if (raw.includes("\0"))
          throw new Error(`${file.name} doesn't look like text.`);

        const truncated = raw.length > room;
        const text = truncated ? raw.slice(0, room) : raw;
        updateAttachments((prev) =>
          prev.map((a) =>
            a.id === id ? { ...a, status: "ready", text, truncated, thumb } : a,
          ),
        );
      } catch (e) {
        updateAttachments((prev) => prev.filter((a) => a.id !== id));
        showToast(
          "error",
          e instanceof Error ? e.message : `Couldn't attach ${file.name}.`,
        );
      }
    }
  }

  function removeAttachment(id: string) {
    updateAttachments((prev) => prev.filter((a) => a.id !== id));
  }

  const anyLoading = attachments.some((a) => a.status === "loading");
  const canSend =
    !anyLoading && (input.trim().length > 0 || attachments.length > 0);

  function sendMessage() {
    const trimmed = input.trim();
    const ready = attachmentsRef.current.filter((a) => a.status === "ready");
    if (anyLoading || (!trimmed && ready.length === 0)) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      showToast("error", "Not connected. Try refreshing the page.");
      return;
    }
    for (const a of ready) {
      wsRef.current.send(
        JSON.stringify({
          type: "share_document",
          title: a.truncated ? `${a.name} (truncated)` : a.name,
          content: a.text,
          kind: a.kind,
          thumb: a.thumb,
        }),
      );
    }
    if (trimmed) wsRef.current.send(JSON.stringify({ content: trimmed }));
    setInput("");
    if (composerInputRef.current) composerInputRef.current.replaceChildren();
    updateAttachments(() => []);
  }

  return (
    <div className="flex flex-col h-screen bg-white">
      <header className=" px-6 py-3 flex justify-between items-center">
        <p className="text-sm font-medium text-stone-700">{title || "Talon"}</p>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {participants.map((p) => (
              <Avatar key={p.user_id} name={p.display_name} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!toolsSidebarOpen) setPatchPaneOpen(false);
              setToolsSidebarOpen(!toolsSidebarOpen);
            }}
            aria-label={toolsSidebarOpen ? "Close tools sidebar" : "Open tools sidebar"}
            aria-expanded={toolsSidebarOpen}
            aria-controls="chat-tools-sidebar"
            title="Tools"
            className={`flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors ${toolsSidebarOpen ? "bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-100" : "text-stone-500 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"}`}
          >
            <PanelRight size={18} />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        className="relative min-h-0 flex-1 overflow-y-auto w-full"
        onScroll={(event) => {
          const element = event.currentTarget;
          nearBottomRef.current =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            80;
          if (nearBottomRef.current) setShowJumpToLatest(false);
        }}
      >
        <div className="chat-fog-edge chat-fog-top" aria-hidden="true" />
        <div className="max-w-2xl mx-auto px-6 py-6 space-y-5">
          {messages.map((msg, i) =>
            msg.type === "document_shared" ? (
              <SharedDocument
                key={i}
                msg={msg}
                isSelf={msg.shared_by === displayName}
              />
            ) : (
              <MessageRow
                key={i}
                msg={msg}
                isSelf={msg.author === displayName}
              />
            ),
          )}
          {thinking && (
            <div className="flex items-center gap-2 text-sm text-stone-400">
              <span className="font-medium text-stone-500">Talon</span>
              <span className="italic">
                {statusLabel ? `${statusLabel.toLowerCase()}…` : "is thinking…"}
              </span>
            </div>
          )}
          {memorySaving && !thinking && (
            <div className="text-xs italic text-stone-400">
              Saving to memory…
            </div>
          )}
          <div ref={bottomRef} />
        </div>
        {showJumpToLatest && (
          <button
            type="button"
            onClick={() => {
              nearBottomRef.current = true;
              setShowJumpToLatest(false);
              bottomRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
            className="no-inset absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-md  focus-visible:outline-2 focus-visible:outline-stone-500 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
          >
            Jump to latest
          </button>
        )}
      </div>

      <div className="chat-input-area px-6 py-4">
        <div className="chat-fog-input" aria-hidden="true" />
        <div className="relative z-10 max-w-2xl mx-auto">
          {suggestedConnector && !dismissedConnectorSuggestion && !(suggestedConnector.id === "github" && repoPanelOpen) && (
            <div className="connector-suggestion" role="region" aria-label={`Suggested connector: ${suggestedConnector.name}`}>
              <div className="flex min-w-0 items-center gap-3">
                {suggestedConnector.logo ? <span className="connector-logo-wrap flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 p-2 dark:bg-stone-800"><img src={suggestedConnector.logo} alt="" className="connector-logo-light h-full w-full object-contain" />{suggestedConnector.darkLogo && <img src={suggestedConnector.darkLogo} alt="" className="connector-logo-dark h-full w-full object-contain" />}</span> : <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"><GitCompareArrows size={17} /></div>}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{suggestedConnector.name}</p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">{suggestedConnector.detail}</p>
                </div>
                <button type="button" disabled={!suggestedConnector.available} className="connector-suggestion-action" onClick={() => suggestedConnector.id === "github" && setRepoPanelOpen(true)}>{suggestedConnector.action}</button>
                <button type="button" aria-label={`Dismiss ${suggestedConnector.name} suggestion`} className="no-inset rounded-md p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200" onClick={() => setDismissedConnectorSuggestion(true)}><X size={15} /></button>
              </div>
            </div>
          )}
          <div
            ref={attachMenuRef}
            className="chat-composer relative rounded-2xl px-1 py-0.5 transition-colors"
          >
            {attachments.length > 0 && (
              <div className="flex gap-2 overflow-x-auto px-2 pt-2 pb-1">
                {attachments.map((a) => {
                  const label =
                    a.kind === "pdf"
                      ? "PDF"
                      : (a.name.split(".").pop() ?? "FILE")
                          .slice(0, 4)
                          .toUpperCase();
                  return (
                    <div
                      key={a.id}
                      className="attachment-tile group relative h-28 w-24 shrink-0 overflow-hidden rounded-lg"
                      title={
                        a.truncated ? `${a.name} (truncated to fit)` : a.name
                      }
                    >
                      {a.thumb ? (
                        <img
                          src={a.thumb}
                          alt=""
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center">
                          <FileText size={22} />
                          <span className="line-clamp-2 break-all text-[10px] leading-tight">
                            {a.name}
                          </span>
                        </div>
                      )}
                      <span className="attachment-badge absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-semibold">
                        {label}
                      </span>
                      {a.truncated && (
                        <span className="attachment-badge absolute bottom-1 right-1 rounded px-1.5 py-0.5 text-[10px] font-semibold">
                          Truncated
                        </span>
                      )}
                      {a.status === "loading" && (
                        <div className="attachment-loading absolute inset-0 flex items-center justify-center">
                          <Loader2 size={18} className="animate-spin" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => removeAttachment(a.id)}
                        aria-label={`Remove ${a.name}`}
                        className="attachment-remove no-inset absolute right-1 top-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                ref={attachButtonRef}
                aria-label="Add"
                aria-haspopup="menu"
                aria-expanded={attachMenuOpen}
                onClick={() => setAttachMenuOpen((open) => !open)}
                className="button-press composer-btn no-inset flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors"
              >
                <Plus size={18} />
              </button>

              {attachMenuOpen && (
                <div className="composer-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="composer-menu-item no-inset"
                    ref={(node) => {
                      menuItemsRef.current[0] = node;
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "ArrowDown" ||
                        event.key === "ArrowUp"
                      ) {
                        event.preventDefault();
                        menuItemsRef.current[1]?.focus();
                      }
                    }}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                  >
                    <Upload size={16} />
                    <span>Upload from computer</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="composer-menu-item no-inset"
                    ref={(node) => {
                      menuItemsRef.current[1] = node;
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "ArrowDown" ||
                        event.key === "ArrowUp"
                      ) {
                        event.preventDefault();
                        menuItemsRef.current[0]?.focus();
                      }
                    }}
                    onClick={() => {
                      setAttachMenuOpen(false);
                      setRepoPanelOpen(true);
                    }}
                  >
                    <GitCompareArrows size={16} />
                    <span>Add from GitHub</span>
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                accept=".pdf,.txt,.md,.markdown,.csv,.json,.yml,.yaml,.toml,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.sql,.sh,.log"
                onChange={(event) => void addFiles(event.target.files)}
              />

              <div
                ref={composerInputRef}
                role="textbox"
                aria-label="Write a message"
                aria-multiline="false"
                contentEditable
                suppressContentEditableWarning
                data-placeholder="Write a message…"
                className="composer-textbox min-w-0 flex-1 px-2 py-2 text-base text-stone-800 outline-none dark:text-stone-100"
                onInput={(event) => {
                  const root = event.currentTarget;
                  const value = root.textContent ?? "";
                  const decorated = decorateComposerMention(root, participants);
                  setInput(decorated ?? value);
                  setDismissedConnectorSuggestion(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
              />

              <button
                onClick={sendMessage}
                disabled={!canSend}
                aria-label="Send"
                className="button-press composer-send no-inset flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-opacity hover:bg-stone-200 disabled:cursor-default disabled:opacity-40"
              >
                <CornerDownLeft size={16} />
              </button>
            </div>
          </div>
          <div className="mt-2 flex w-full min-w-0 justify-end">
            {isHost ? (
              <select
                aria-label="Talon model"
                value={modelId ?? "talon-default"}
                disabled={modelSaving}
                onChange={(event) => void handleModelChange(event.target.value)}
                className="w-full max-w-40 min-w-0 rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs text-stone-700 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
              >
                {!models.some((model) => model.id === (modelId ?? "talon-default")) && (
                  <option value={modelId ?? "talon-default"}>{modelName}</option>
                )}
                {models.map((model) => (
                  <option key={model.id} value={model.id}>{model.display_name}</option>
                ))}
              </select>
            ) : (
              <span className="max-w-40 truncate text-xs text-stone-500" aria-label="Talon model">{modelName}</span>
            )}
          </div>
        </div>
      </div>
      </div>
      {toolsSidebarOpen && (
        <ChatToolsSidebar
          hasAttachedRepo={hasAttachedRepo}
          pendingPatchCount={pendingPatchCount}
          onOpenRepositories={() => {
            setToolsSidebarOpen(false);
            setRepoPanelOpen(true);
          }}
          onOpenPatchReview={() => {
            setToolsSidebarOpen(false);
            setPatchPaneOpen(true);
          }}
          onUploadFile={() => {
            setToolsSidebarOpen(false);
            fileInputRef.current?.click();
          }}
          onInvitePeople={() => {
            setToolsSidebarOpen(false);
            setInviteModalOpen(true);
          }}
          onClose={closeToolsSidebar}
        />
      )}
      {patchPaneOpen && (
        <PatchPane
          sessionId={sessionId}
          commentRevision={commentRevision}
          planRevision={planRevision}
          onRefresh={refreshPatches}
          onRetry={() => void refreshPatches().catch(() => undefined)}
          patches={patches}
          loading={patchesLoading}
          loadError={patchesError}
          isHost={isHost}
          requestedPatch={requestedPatch}
          onRequestedPatchConsumed={consumeRequestedPatch}
          onDecision={decidePatch}
          onClose={() => setPatchPaneOpen(false)}
          onUserFocus={markPatchFocused}
        />
      )}
      </div>

      {inviteModalOpen && (
        <InviteModal
          sessionId={sessionId}
          onClose={() => setInviteModalOpen(false)}
        />
      )}
      {repoPanelOpen && (
        <RepoPanel
          sessionId={sessionId}
          onClose={() => setRepoPanelOpen(false)}
        />
      )}
    </div>
  );
}

const markdownComponents = {
  pre({ children }: any) {
    const child: any = Array.isArray(children) ? children[0] : children;
    if (/language-mermaid/.test(child?.props?.className || ""))
      return <>{children}</>;
    return (
      <pre className="my-3 overflow-x-auto rounded-lg bg-stone-900 p-4 text-[13px] leading-relaxed text-stone-100 dark:bg-black/60">
        {children}
      </pre>
    );
  },
  code({ className, children, ...props }: any) {
    const match = /language-(\w+)/.exec(className || "");
    const lang = match?.[1];
    const text = String(children);
    if (lang === "mermaid") {
      return <MermaidDiagram code={text.trim()} />;
    }
    const isBlock = !!lang || text.includes("\n");
    if (isBlock) {
      return (
        <code className="bg-transparent p-0 font-mono text-inherit" {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        className="rounded bg-stone-100 px-1 py-0.5 text-xs text-stone-800 dark:bg-stone-800 dark:text-stone-100"
        {...props}
      >
        {children}
      </code>
    );
  },
  table({ children, ...props }: any) {
    return (
      <div
        className="my-4 max-w-full overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2 dark:border-stone-700 dark:bg-stone-900 dark:focus-visible:ring-stone-500 dark:focus-visible:ring-offset-stone-950"
        tabIndex={0}
        role="region"
        aria-label="Scrollable table"
      >
        <table className="w-full min-w-120 border-separate border-spacing-0 text-left text-[13px] leading-5 text-stone-700 dark:text-stone-300" {...props}>
          {children}
        </table>
      </div>
    );
  },
  thead({ children, ...props }: any) {
    return <thead className="bg-stone-50 dark:bg-stone-800/80" {...props}>{children}</thead>;
  },
  tr({ children, ...props }: any) {
    return <tr className="transition-colors duration-150 even:bg-stone-50/60 hover:bg-stone-50 dark:even:bg-stone-800/35 dark:hover:bg-stone-800/60" {...props}>{children}</tr>;
  },
  th({ children, ...props }: any) {
    return (
      <th className="whitespace-nowrap border-b border-stone-200 px-4 py-3 text-left text-xs font-semibold tracking-wide text-stone-600 first:pl-4 last:pr-4 dark:border-stone-700 dark:text-stone-300 not-last:border-r not-last:border-stone-200 dark:not-last:border-stone-700" {...props}>
        {children}
      </th>
    );
  },
  td({ children, ...props }: any) {
    return <td className="border-b border-stone-100 px-4 py-3 align-top leading-6 text-stone-700 last:border-r-0 dark:border-stone-800 dark:text-stone-300 not-last:border-r not-last:border-stone-100 dark:not-last:border-stone-800" {...props}>{children}</td>;
  },
};

function MessageRow({ msg, isSelf }: { msg: ChatMessage; isSelf: boolean }) {
  const isTalon = msg.author === "Talon";

  if (isSelf) {
    return (
      <div className="flex justify-end items-end gap-2">
        <div
          className={`max-w-lg rounded-2xl rounded-br-md px-4 py-2.5 text-sm ${colorForAuthor(msg.author ?? "").bubble}`}
        >
          {msg.content}
        </div>
        <Avatar name={msg.author ?? ""} />
      </div>
    );
  }

  if (!isTalon) {
  const color = colorForAuthor(msg.author ?? "");
  return (
    <div className="flex items-end gap-2">
      <Avatar name={msg.author ?? ""} />
      <div className="flex max-w-lg flex-col gap-1">
        <span className={`text-xs font-medium ${color.text}`}>{msg.author}</span>
        <div className={`rounded-2xl rounded-bl-md px-4 py-2.5 text-sm ${color.bubble}`}>
          {msg.content}
        </div>
      </div>
    </div>
  );
}

  return (
    <div className="flex flex-col gap-1">
      <span
        className={`text-sm font-medium ${
          isTalon ? "text-stone-800" : colorForAuthor(msg.author ?? "").text
        }`}
      >
        {msg.author}
      </span>
      <div className="text-sm text-stone-700 leading-relaxed prose prose-sm prose-stone max-w-none">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={markdownComponents}
        >
          {msg.content}
        </ReactMarkdown>
      </div>
    </div>
  );
}
function SharedDocument({
  msg,
  isSelf,
}: {
  msg: ChatMessage;
  isSelf: boolean;
}) {
  const title = msg.title ?? "Document";
  const base = title.replace(/ \(truncated\)$/, "");
  const label =
    msg.kind === "pdf"
      ? "PDF"
      : (base.split(".").pop() ?? "FILE").slice(0, 4).toUpperCase();
  return (
    <div
      className={`flex flex-col gap-1 ${isSelf ? "items-end" : "items-start"}`}
    >
      {!isSelf && (
        <span
          className={`text-sm font-medium ${colorForAuthor(msg.shared_by ?? "").text}`}
        >
          {msg.shared_by}
        </span>
      )}
      <div
        className="attachment-tile relative h-28 w-24 overflow-hidden rounded-lg"
        title={title}
      >
        {msg.thumb ? (
          <img
            src={msg.thumb}
            alt={`Preview of ${base}`}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-2 text-center">
            <FileText size={22} />
            <span className="line-clamp-2 break-all text-[10px] leading-tight">
              {base}
            </span>
          </div>
        )}
        <span className="attachment-badge absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-semibold">
          {label}
        </span>
      </div>
      <span className="max-w-48 truncate text-xs text-stone-400">{title}</span>
    </div>
  );
}
