import { useEffect, useRef, useState } from "react";
import { ExternalLink, Globe, Lock, MoreHorizontal, Plus, Search } from "lucide-react";
import ConnectorLogo from "./ConnectorLogo";
import { useToast } from "./Toast";
import {
  getGithubInstallations, getGithubInstallUrl, getGithubRepos,
  type GithubInstallation, type GithubRepo,
} from "./api";

type Connector = {
  id: string;
  name: string;
  description: string;
  category: string;
  availability: "available" | "coming-soon";
};

const CONNECTORS: Connector[] = [
  { id: "github", name: "GitHub", description: "Bring repositories and code into your conversations.", category: "Development", availability: "available" },
  { id: "google-drive", name: "Google Drive", description: "Find and discuss your documents, spreadsheets, and files.", category: "Files & content", availability: "coming-soon" },
  { id: "slack", name: "Slack", description: "Bring team conversations and shared context into Huddle.", category: "Communication", availability: "coming-soon" },
  { id: "notion", name: "Notion", description: "Connect notes, docs, and knowledge your team has collected.", category: "Files & content", availability: "coming-soon" },
  { id: "linear", name: "Linear", description: "Give Huddle context from projects, issues, and roadmaps.", category: "Development", availability: "coming-soon" },
  { id: "jira", name: "Jira", description: "Explore project work and issue details alongside your team.", category: "Development", availability: "coming-soon" },
  { id: "confluence", name: "Atlassian Confluence", description: "Make team documentation easier to find and discuss.", category: "Files & content", availability: "coming-soon" },
];

function manageUrl(i: GithubInstallation) {
  return i.account_type === "Organization"
    ? `https://github.com/organizations/${i.account}/settings/installations/${i.installation_id}`
    : `https://github.com/settings/installations/${i.installation_id}`;
}

export default function ConnectorsSettings() {
  const showToast = useToast();
  const [installs, setInstalls] = useState<GithubInstallation[] | null>(null);
  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const accessRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function closeOnOutside(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await getGithubRepos();
        const i = await getGithubInstallations();
        if (!cancelled) { setRepos(r); setInstalls(i); }
      } catch {
        if (!cancelled) { setInstalls([]); showToast("error", "Couldn't load your GitHub connection."); }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  async function connect() {
    setBusy(true);
    try { window.location.href = await getGithubInstallUrl(); }
    catch { showToast("error", "Couldn't start the GitHub connection."); setBusy(false); }
  }

  const connectButton = (label: string) => (
    <button onClick={connect} disabled={busy} className="rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-stone-700 disabled:opacity-60 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-white">
      {busy ? "Opening GitHub…" : label}
    </button>
  );

  const filtered = CONNECTORS.filter((item) =>
    `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const categories = [...new Set(filtered.map((item) => item.category))];

  return (
    <div className="@container w-full space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-stone-500 dark:text-stone-400">Bring the tools your team uses into Huddle.</p>
          <p className="mt-1 text-xs text-stone-400 dark:text-stone-500">Connect a service to give conversations useful context.</p>
        </div>
        <label className="flex h-10 w-full items-center gap-2 rounded-xl border border-stone-200 px-3 text-stone-400 focus-within:border-stone-400 sm:max-w-64 dark:border-stone-700">
          <Search size={15} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a connector" aria-label="Find a connector" className="min-w-0 flex-1 border-0 bg-transparent text-sm text-stone-800 outline-none placeholder:text-stone-400 dark:text-stone-100" />
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 px-5 py-10 text-center text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400">No connectors match “{query}”. Try another search.</p>
      ) : (
          <div className="space-y-6">
            {categories.map((category) => (
              <section key={category} className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">{category}</h2>
                <div className="grid grid-cols-1 gap-2 @md:grid-cols-2">
            {filtered.filter((item) => item.category === category).map((item) => {
              const connected = item.id === "github" && installs !== null && installs.length > 0;
              const loading = item.id === "github" && installs === null;
              return (
                <article key={item.id} className="flex min-w-0 items-center gap-3 rounded-xl bg-stone-50 p-3 transition hover:bg-stone-100 dark:bg-stone-900 dark:hover:bg-stone-800">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg"><ConnectorLogo id={item.id} className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">{item.name}</h3>
                    <p className="mt-0.5 text-xs leading-4 text-stone-500 dark:text-stone-400">{item.description}</p>
                    {item.availability === "coming-soon" && <span className="text-[11px] text-stone-400">Coming soon</span>}
                  </div>
                  {connected ? (
                    <div ref={menuRef} className="relative shrink-0">
                      <button ref={menuButtonRef} type="button" aria-label={`${item.name} options`} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="no-inset flex size-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"><MoreHorizontal size={17} /></button>
                      {menuOpen && <div className="absolute right-0 top-full z-10 mt-1 w-40 rounded-lg border border-stone-200 bg-white p-1 shadow-lg dark:border-stone-700 dark:bg-stone-900">
                        <button type="button" onClick={() => { setMenuOpen(false); accessRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="no-inset w-full rounded-md px-2 py-1.5 text-left text-xs text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800">Manage access</button>
                        <button type="button" onClick={() => { setMenuOpen(false); void connect(); }} disabled={busy} className="no-inset w-full rounded-md px-2 py-1.5 text-left text-xs text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800">Add account</button>
                      </div>}
                    </div>
                  ) : (
                    <button type="button" aria-label={`Connect ${item.name}`} title={item.availability === "coming-soon" ? "Coming soon" : `Connect ${item.name}`} disabled={loading || busy || item.availability === "coming-soon"} onClick={() => void connect()} className="no-inset flex size-8 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-stone-800"><Plus size={17} /></button>
                  )}
                </article>
              );
            })}
                </div>
              </section>
            ))}
          </div>
      )}

      {installs && installs.length > 0 && (
        <section ref={accessRef} className="space-y-4 border-t border-stone-200 pt-6 dark:border-stone-800">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">GitHub access</h3>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">Choose which repositories Huddle can use. Access is read-only.</p>
          </div>
          <div className="space-y-2">
            {installs.map((installation) => (
              <div key={installation.installation_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 px-4 py-3 dark:bg-stone-900">
                <div><p className="text-sm font-medium text-stone-800 dark:text-stone-100">{installation.account}</p><p className="text-xs text-stone-500 dark:text-stone-400">GitHub account</p></div>
                <a href={manageUrl(installation)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100">Manage on GitHub <ExternalLink size={12} /></a>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 px-4 py-3 dark:bg-stone-900">
            <div><p className="text-sm font-medium text-stone-800 dark:text-stone-100">Accessible repositories</p><p className="text-xs text-stone-500 dark:text-stone-400">{repos.length} repositories · {repos.filter((repo) => repo.private).length} private</p></div>
            {connectButton("Add or change repos")}
          </div>
          {repos.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{repos.map((repo) => <li key={repo.id} className="flex min-w-0 items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">{repo.private ? <Lock size={13} className="shrink-0 text-stone-400" /> : <Globe size={13} className="shrink-0 text-stone-400" />}<span className="truncate">{repo.full_name}</span></li>)}</ul>}
          <p className="text-xs text-stone-400 dark:text-stone-500">To attach a repository to a chat, use the repos button in that chat’s header.</p>
        </section>
      )}
    </div>
  );
}
