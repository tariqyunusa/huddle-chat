import { useCallback, useEffect, useRef, useState } from "react";
import SignupForm from "./SignupForm";
import ChatView from "./chatView";
import {
  fetchSessions,
  fetchProjects,
  fetchProject,
  createSession,
  type SessionSummary,
  type ProjectSummary,
  type ProjectSession,
  getMe,
  redeemSessionInviteLink,
} from "./api";
import { getProjectIcon } from "./projectIcon";
import Login from "./Login";
import { useToast } from "./Toast";
import ForgotPasswordForm from "./ForgotPasswordForm";
import ResetPasswordPage from "./ResetPasswordPage";
import {
  Menu,
  PanelLeft,
  PanelRight,
  ChevronRight,
  Plus,
  SquarePen,
  FolderKanban,
  AtSign,
  Plug,
  Archive,
} from "lucide-react";
import SessionMenu from "./SessionMenu";
import { AnimatePresence } from "motion/react";
import VerifyEmailPage from "./VerifyEmailPage";
import VerifyEmailPendingScreen from "./VerifyEmailPendingScreen";
import UsageIndicator from "./UsageIndicator";
import { logout as apiLogout } from "./api";
import UserMenu from "./UserMenu";
import ThemeMenu from "./ThemeMenu";
import BillingModal from "./BillingModal";
import BillingCallbackPage from "./BillingCallbackPage";
import SettingsModal from "./SettingsModal";
import OnboardingInviteScreen from "./OnboardingInviteScreen";
import ProjectsView from "./ProjectsView";
import PluginsView from "./PluginsView";
import ProjectMenu from "./ProjectMenu";

function getSessionFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("session");
}

function getViewFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("view");
}

function getInviteTokenFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("invite");
}

function getResetTokenFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("token");
}

function App() {
  const [googleProfile, setGoogleProfile] = useState<{
    name: string;
    avatarUrl?: string;
  } | null>(null);
  const [userId, setUserId] = useState<string | null>(
    localStorage.getItem("huddle_user_id"),
  );
  const [verificationPending, setVerificationPending] = useState(
    () =>
      !!localStorage.getItem("huddle_user_id") &&
      localStorage.getItem("huddle_email_verified") !== "true",
  );

  const [authMode, setAuthMode] = useState<"signup" | "login" | "forgot">(() =>
    window.location.pathname === "/billing/callback" ||
    window.location.pathname === "/login"
      ? "login"
      : "signup",
  );
  const resetToken = getResetTokenFromUrl();
  const [displayName] = useState<string>(
    localStorage.getItem("huddle_display_name") ?? "Anonymous",
  );
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sidebarProjects, setSidebarProjects] = useState<ProjectSummary[]>([]);
  const [expandedProjectIds, setExpandedProjectIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [archivedProjects, setArchivedProjects] = useState<ProjectSummary[]>(
    [],
  );
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [archivedLoaded, setArchivedLoaded] = useState(false);
  const [projectSessions, setProjectSessions] = useState<
    Record<string, ProjectSession[]>
  >({});
  const [loadedProjectIds, setLoadedProjectIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [loadingProjectIds, setLoadingProjectIds] = useState<Set<string>>(
    () => new Set(),
  );
  const inviteToken = getInviteTokenFromUrl();
  const redeemingInviteToken = useRef<string | null>(null);
  const sessionsRequestVersion = useRef(0);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    getSessionFromUrl(),
  );
  const [projectsOpen, setProjectsOpen] = useState(() => getViewFromUrl() === "projects");
  const [pluginsOpen, setPluginsOpen] = useState(() => getViewFromUrl() === "plugins");
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [sessionsExpanded, setSessionsExpanded] = useState(true);
  const [createProjectRequested, setCreateProjectRequested] = useState(false);
  const showToast = useToast();
  useEffect(() => {
    if (window.location.pathname !== "/auth/callback") return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const id = params.get("user_id");
    if (!accessToken || !refreshToken || !id) {
      window.history.replaceState({}, "", "/login");
      showToast("error", "Google sign-in didn't complete. Please try again.");
      setAuthMode("login");
      return;
    }
    const name = params.get("display_name") ?? "";
    const verified = params.get("email_verified") === "true";
    localStorage.setItem("huddle_token", accessToken);
    localStorage.setItem("huddle_refresh_token", refreshToken);
    localStorage.setItem("huddle_user_id", id);
    localStorage.setItem("huddle_display_name", name);
    localStorage.setItem("huddle_email_verified", String(verified));
    localStorage.setItem("huddle_plan", params.get("plan") ?? "free");
    localStorage.setItem("huddle_onboarding_invite_pending", "true");
    localStorage.setItem("huddle_google_profile_pending", "true");
    setGoogleProfile({ name, avatarUrl: params.get("picture") ?? undefined });
    setUserId(null);
    setAuthMode("signup");
    window.history.replaceState({}, "", "/");
  }, []);
  const [creating, setCreating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("huddle_sidebar_collapsed") === "true",
  );
  const settingsMenuFocusRef = useRef<(() => void) | null>(null);
  const [userPlan, setUserPlan] = useState<string>(
    localStorage.getItem("huddle_plan") ?? "free",
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [usage, setUsage] = useState<{
    tokensUsed: number;
    tokensLimit: number;
  } | null>(null);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    window.requestAnimationFrame(() => settingsMenuFocusRef.current?.());
  }, []);

  useEffect(() => {
    localStorage.setItem("huddle_sidebar_collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!userId) return;
    const url = new URL(window.location.href);
    const result = url.searchParams.get("github");
    if (!result) return;
    url.searchParams.delete("github");
    url.searchParams.set("view", "plugins");
    window.history.replaceState({}, "", url);
    if (result === "connected") showToast("success", "GitHub connected.");
    else showToast("error", "Couldn't connect GitHub. Try again.");
    setProjectsOpen(false);
    setPluginsOpen(true);
  }, [userId]);

  useEffect(() => {
    function handleNavigation() {
      const view = getViewFromUrl();
      setProjectsOpen(view === "projects");
      setPluginsOpen(view === "plugins");
      setActiveSessionId(getSessionFromUrl());
      setSidebarOpen(false);
    }
    window.addEventListener("popstate", handleNavigation);
    return () => window.removeEventListener("popstate", handleNavigation);
  }, []);

  useEffect(() => {
    if (!userId) return;
    fetchProjects()
      .then(setSidebarProjects)
      .catch(() => {
        showToast("error", "Couldn't load your projects. Try refreshing.");
      });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    getMe()
      .then((me) => { setUserPlan(me.plan); setAvatarUrl(me.avatar_url); })
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (
      !userId ||
      !inviteToken ||
      localStorage.getItem("huddle_email_verified") !== "true" ||
      redeemingInviteToken.current === inviteToken
    ) {
      return;
    }

    redeemingInviteToken.current = inviteToken;
    redeemSessionInviteLink(inviteToken)
      .then((session) => {
        sessionsRequestVersion.current += 1;
        setSessions((previous) => [
          session,
          ...previous.filter((item) => item.id !== session.id),
        ]);
        setActiveSessionId(session.id);
        const url = new URL(window.location.href);
        url.searchParams.delete("invite");
        url.searchParams.set("session", session.id);
        window.history.replaceState({}, "", url);
      })
      .catch((error: unknown) => {
        showToast(
          "error",
          error instanceof Error
            ? error.message
            : "This invite link couldn't be opened.",
        );
        const url = new URL(window.location.href);
        url.searchParams.delete("invite");
        window.history.replaceState({}, "", url);
        redeemingInviteToken.current = null;
      });
  }, [userId, inviteToken, showToast]);

  async function handleLogout() {
    await apiLogout();
    setUserId(null);
    setAvatarUrl(null);
    setSessions([]);
    setActiveSessionId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("session");
    window.history.pushState({}, "", url);
  }

  function handleUsageUpdate(tokensUsed: number, tokensLimit: number) {
    console.log("Usage update received:", tokensUsed, tokensLimit);
    setUsage({ tokensUsed, tokensLimit });
  }

  function toggleArchived() {
    const next = !archivedOpen;
    setArchivedOpen(next);
    if (next && !archivedLoaded) {
      fetchProjects(true)
        .then((list) => {
          setArchivedProjects(list);
          setArchivedLoaded(true);
        })
        .catch(() => showToast("error", "Couldn't load archived projects."));
    }
  }

  function handleProjectArchivedChange(projectId: string, archived: boolean) {
    if (archived) {
      const project = sidebarProjects.find((p) => p.id === projectId);
      setSidebarProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (project)
        setArchivedProjects((prev) => [
          { ...project, archived_at: new Date().toISOString() },
          ...prev,
        ]);
    } else {
      const project = archivedProjects.find((p) => p.id === projectId);
      setArchivedProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (project)
        setSidebarProjects((prev) => [
          { ...project, archived_at: null },
          ...prev,
        ]);
    }
  }

  useEffect(() => {
    if (!userId) return;
    const requestVersion = ++sessionsRequestVersion.current;
    fetchSessions()
      .then(async (loadedSessions) => {
        if (sessionsRequestVersion.current !== requestVersion) return;
        setSessions(loadedSessions);

        if (!getSessionFromUrl() && !getViewFromUrl() && !inviteToken) {
          if (loadedSessions.length > 0) {
            openSession(loadedSessions[0].id);
          } else {
            await handleCreateSession();
          }
        }

        if (sessionsRequestVersion.current === requestVersion) {
          setSessionsLoading(false);
        }
      })
      .catch(() => {
        if (sessionsRequestVersion.current !== requestVersion) return;
        setSessionsLoading(false);
        showToast("error", "Couldn't load your sessions. Try refreshing.");
      });
  }, [userId]);

  function openSession(id: string) {
    setActiveSessionId(id);
    setProjectsOpen(false);
    setPluginsOpen(false);
    setSidebarOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("view");
    url.searchParams.set("session", id);
    window.history.pushState({}, "", url);
  }

  function handleTitleUpdate(sessionId: string, title: string) {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, title } : s)),
    );
    setProjectSessions((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([projectId, projectItems]) => [
          projectId,
          projectItems.map((session) =>
            session.id === sessionId ? { ...session, title } : session,
          ),
        ]),
      ),
    );
  }

  const handleModelUpdate = useCallback(
    (sessionId: string, modelId: string | null, modelName: string) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? { ...s, model_id: modelId, model_name: modelName }
            : s,
        ),
      );
    },
    [],
  );

  function handleSessionDeleted(sessionId: string) {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setProjectSessions((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([projectId, projectItems]) => [
          projectId,
          projectItems.filter((session) => session.id !== sessionId),
        ]),
      ),
    );
    if (activeSessionId === sessionId) {
      setActiveSessionId(null);
      const url = new URL(window.location.href);
      url.searchParams.delete("session");
      window.history.pushState({}, "", url);
    }
  }

  function handleProjectRenamed(projectId: string, name: string) {
    setSidebarProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, name } : p)),
    );
    setArchivedProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, name } : p)),
    );
  }

  function handleProjectDeleted(projectId: string) {
    setSidebarProjects((prev) => prev.filter((p) => p.id !== projectId));
    setArchivedProjects((prev) => prev.filter((p) => p.id !== projectId));
    setProjectSessions((prev) => {
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
    setExpandedProjectIds((prev) => {
      const next = new Set(prev);
      next.delete(projectId);
      return next;
    });
    setLoadedProjectIds((prev) => {
      const next = new Set(prev);
      next.delete(projectId);
      return next;
    });
    setSessions((prev) =>
      prev.map((s) =>
        s.project_id === projectId ? { ...s, project_id: null } : s,
      ),
    );
  }

  function loadProjectSessions(projectId: string) {
    if (loadedProjectIds.has(projectId) || loadingProjectIds.has(projectId))
      return;
    setLoadingProjectIds((prev) => new Set(prev).add(projectId));
    fetchProject(projectId)
      .then((detail) => {
        setProjectSessions((current) => {
          const localSessions = current[projectId] ?? [];
          return {
            ...current,
            [projectId]: [
              ...localSessions,
              ...detail.sessions.filter(
                (session) =>
                  !localSessions.some((item) => item.id === session.id),
              ),
            ],
          };
        });
        setLoadedProjectIds((prev) => new Set(prev).add(projectId));
      })
      .catch(() => showToast("error", "Couldn't load this project's sessions."))
      .finally(() =>
        setLoadingProjectIds((prev) => {
          const next = new Set(prev);
          next.delete(projectId);
          return next;
        }),
      );
  }

  function toggleProjectSessions(projectId: string) {
    const isExpanded = expandedProjectIds.has(projectId);
    setExpandedProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
    if (!isExpanded) loadProjectSessions(projectId);
  }

  async function handleCreateSession(projectId?: string) {
    if (!userId) return;
    setCreating(true);
    try {
      const newSession = await createSession("New session", projectId);
      const createdSession = projectId
        ? { ...newSession, project_id: projectId }
        : newSession;
      setSessions((prev) => [createdSession, ...prev]);
      if (projectId) {
        const projectSession: ProjectSession = {
          id: createdSession.id,
          title: createdSession.title,
          created_at: createdSession.created_at,
        };
        setProjectSessions((prev) => ({
          ...prev,
          [projectId]: [
            projectSession,
            ...(prev[projectId] ?? []).filter(
              (session) => session.id !== projectSession.id,
            ),
          ],
        }));
        setExpandedProjectIds((prev) => new Set(prev).add(projectId));
        loadProjectSessions(projectId);
      }
      openSession(createdSession.id);
    } catch (err) {
      showToast("error", "Couldn't create a new session. Try again.");
    } finally {
      setCreating(false);
    }
  }

  function openProjects() {
    setProjectsOpen(true);
    setPluginsOpen(false);
    setSidebarOpen(false);
    setActiveSessionId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("session");
    url.searchParams.set("view", "projects");
    window.history.pushState({}, "", url);
  }

  function openPlugins() {
    setPluginsOpen(true);
    setProjectsOpen(false);
    setSidebarOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set("view", "plugins");
    if (url.href !== window.location.href) window.history.pushState({}, "", url);
  }

  if (window.location.pathname === "/reset-password" && resetToken) {
    return (
      <ResetPasswordPage
        token={resetToken}
        onDone={() => {
          window.history.pushState({}, "", "/");
          setAuthMode("login");
        }}
      />
    );
  }

  if (window.location.pathname === "/verify-email" && resetToken) {
    return (
      <VerifyEmailPage
        token={resetToken}
        onDone={() => window.history.pushState({}, "", "/")}
      />
    );
  }

  if (
    localStorage.getItem("huddle_google_profile_pending") === "true" &&
    googleProfile
  ) {
    return (
      <SignupForm
        initialProfile={googleProfile}
        onSignedUp={(id) => {
          setUserId(id);
          setGoogleProfile(null);
          setVerificationPending(
            localStorage.getItem("huddle_email_verified") !== "true",
          );
        }}
        onSwitchToLogin={() => setAuthMode("login")}
      />
    );
  }

  if (!userId) {
    return (
      <AnimatePresence mode="wait">
        {authMode === "signup" && (
          <SignupForm
            initialProfile={googleProfile ?? undefined}
            onSignedUp={(id) => {
              setUserId(id);
              setVerificationPending(
                localStorage.getItem("huddle_email_verified") !== "true",
              );
            }}
            onSwitchToLogin={() => setAuthMode("login")}
          />
        )}
        {authMode === "forgot" && (
          <ForgotPasswordForm
            key="forgot"
            onBackToLogin={() => setAuthMode("login")}
          />
        )}
        {authMode === "login" && (
          <Login
            key="login"
            onLoggedIn={(id) => {
              setUserId(id);
              setVerificationPending(
                localStorage.getItem("huddle_email_verified") !== "true",
              );
            }}
            onSwitchToSignup={() => setAuthMode("signup")}
            onForgotPassword={() => setAuthMode("forgot")}
          />
        )}
      </AnimatePresence>
    );
  }

  if (userId && verificationPending) {
    return (
      <VerifyEmailPendingScreen
        onVerified={() => setVerificationPending(false)}
      />
    );
  }

  if (
    userId &&
    localStorage.getItem("huddle_onboarding_invite_pending") === "true"
  ) {
    return <OnboardingInviteScreen onDone={() => window.location.reload()} />;
  }

  if (window.location.pathname === "/billing/callback") {
    return <BillingCallbackPage />;
  }

  const projectSessionIds = new Set(
    Object.values(projectSessions)
      .flat()
      .map((session) => session.id),
  );
  const generalSessions = sessions.filter(
    (session) => !session.project_id && !projectSessionIds.has(session.id),
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-stone-800">
      <div
        className={`fixed inset-0 z-30 bg-black/30 transition-opacity duration-200 ease-out motion-reduce:transition-none md:hidden ${sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />
      <aside
        id="session-sidebar"
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 shrink-0 overflow-hidden ${
          sidebarCollapsed ? "md:w-12" : "md:w-64"
        } bg-stone-50 border-r border-stone-200 flex flex-col transform transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Full sidebar. On mobile this is always the drawer content. */}
        <div
          className={`flex h-full min-h-0 w-64 shrink-0 flex-col ${sidebarCollapsed ? "md:hidden" : ""}`}
        >
          <div className="flex items-center gap-2 px-3 pt-3">
            <img src="/huddle-logo-side_bar.svg" alt="Huddle" className="h-10 w-10" />
            <span className="font-lora text-xl font-medium tracking-tight text-stone-900">Huddle</span>
            <button
              onClick={() => setSidebarCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="composer-btn no-inset ml-auto hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors md:flex"
            >
              <PanelLeft size={16} />
            </button>
          </div>

          <div className="px-3 py-3">
            <button
              onClick={() => void handleCreateSession()}
              disabled={creating}
              aria-label="New session"
              className="button-press no-inset w-full flex items-center gap-2 rounded-lg cursor-pointer px-3 py-1.5 text-base text-stone-600 hover:bg-stone-200 transition-colors disabled:opacity-50"
            >
              <SquarePen size={16} />
              {creating ? "Creating…" : "New"}
            </button>
            <button
              type="button"
              disabled
              title="Mentions are coming soon"
              className="no-inset mt-1 flex w-full cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-stone-400"
            >
              <AtSign size={16} /> Mentions
            </button>
            <button
              type="button"
              onClick={openPlugins}
              aria-current={pluginsOpen ? "page" : undefined}
              className="no-inset flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-stone-600 transition-colors hover:bg-stone-200"
            >
              <Plug size={16} /> Plugins
            </button>
            <button
              type="button"
              onClick={toggleArchived}
              aria-expanded={archivedOpen}
              aria-controls="sidebar-archived-projects"
              className="no-inset flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-stone-600 transition-colors hover:bg-stone-200"
            >
              <Archive size={16} /> Archived
            </button>
          </div>

          <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {archivedOpen && (
              <div
                id="sidebar-archived-projects"
                className="mx-2 border-l border-stone-200 pl-2"
              >
                {archivedProjects.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-stone-400">
                    {archivedLoaded ? "No archived projects" : "Loading…"}
                  </p>
                ) : (
                  archivedProjects.map((project) => {
                    const IconView = getProjectIcon(project.icon);
                    return (
                      <div
                        key={project.id}
                        className="group flex items-center gap-1"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate px-2 py-2 text-sm text-stone-400">
                          <IconView
                            size={14}
                            className="shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{project.name}</span>
                        </span>
                        <ProjectMenu
                          archived
                          projectId={project.id}
                          currentName={project.name}
                          onRenamed={handleProjectRenamed}
                          onDeleted={handleProjectDeleted}
                          onArchivedChange={handleProjectArchivedChange}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            )}
            <div className="group px-2 pb-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setProjectsExpanded((expanded) => !expanded)}
                  aria-expanded={projectsExpanded}
                  aria-controls="sidebar-projects"
                  className="no-inset flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-left text-md  text-stone-600 transition-colors hover:bg-stone-100"
                >
                  <ChevronRight
                    size={14}
                    className={`shrink-0 transition-transform ${projectsExpanded ? "rotate-90" : ""}`}
                    aria-hidden="true"
                  />
                  Projects
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateProjectRequested(true);
                    openProjects();
                  }}
                  aria-label="Add project"
                  title="Add project"
                  className="no-inset flex size-8 shrink-0 items-center justify-center rounded-lg text-stone-500 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-stone-100 hover:text-stone-800 focus-visible:opacity-100 focus-visible:outline  focus-visible:outline-offset-1 focus-visible:outline-stone-500"
                >
                  <Plus size={16} />
                </button>
              </div>
              <div
                id="sidebar-projects"
                hidden={!projectsExpanded}
                className="ml-5 mt-1 border-l border-stone-200 pl-2"
              >
                {sidebarProjects.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-stone-400">
                    No projects yet
                  </p>
                ) : (
                  sidebarProjects.map((project) => {
                    const expanded = expandedProjectIds.has(project.id);
                    const projectItems = projectSessions[project.id] ?? [];
                    return (
                      <div key={project.id}>
                        <div className="group flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleProjectSessions(project.id)}
                            aria-expanded={expanded}
                            aria-controls={`sidebar-project-${project.id}-sessions`}
                            className={`no-inset flex min-w-0 flex-1 items-center gap-1.5 truncate rounded-lg px-2 py-2 text-left text-base transition-colors ${expanded ? "text-stone-700" : "text-stone-500 hover:bg-stone-100 hover:text-stone-700"}`}
                          >
                            {(() => {
                              const ProjectIconView = getProjectIcon(
                                project.icon,
                              );
                              return (
                                <ProjectIconView
                                  size={14}
                                  className="shrink-0"
                                  aria-hidden="true"
                                />
                              );
                            })()}
                            <span className="truncate">{project.name}</span>
                          </button>
                          <ProjectMenu
                            projectId={project.id}
                            currentName={project.name}
                            onRenamed={handleProjectRenamed}
                            onDeleted={handleProjectDeleted}
                            onArchivedChange={handleProjectArchivedChange}
                          />
                        </div>
                        <div
                          id={`sidebar-project-${project.id}-sessions`}
                          role="region"
                          aria-label={`${project.name} sessions`}
                          hidden={!expanded}
                          className="ml-4 border-l border-stone-200 pl-2"
                        >
                          {loadingProjectIds.has(project.id) ? (
                            <p className="px-2 py-2 text-xs text-stone-400">
                              Loading sessions...
                            </p>
                          ) : projectItems.length === 0 ? (
                            <p className="px-2 py-2 text-xs text-stone-400">
                              No sessions yet
                            </p>
                          ) : (
                            projectItems.map((session) => (
                              <div
                                key={session.id}
                                className={`group flex items-center justify-between rounded-lg text-sm ${activeSessionId === session.id ? "bg-stone-200 text-stone-900" : "text-stone-600 hover:bg-stone-100"}`}
                              >
                                <button
                                  type="button"
                                  onClick={() => openSession(session.id)}
                                  aria-current={
                                    activeSessionId === session.id
                                      ? "page"
                                      : undefined
                                  }
                                  className="no-inset min-w-0 flex-1 rounded-lg px-2 py-2 text-left text-[13px] font-medium focus-visible:outline focus-visible:outline-stone-500"
                                >
                                  <span className="block truncate">
                                    {session.title || "Untitled session"}
                                  </span>
                                </button>
                                <SessionMenu
                                  sessionId={session.id}
                                  currentTitle={session.title || ""}
                                  onRenamed={handleTitleUpdate}
                                  onDeleted={handleSessionDeleted}
                                />
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="px-2">
              <div className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSessionsExpanded((expanded) => !expanded)}
                  aria-expanded={sessionsExpanded}
                  aria-controls="sidebar-sessions"
                  className="no-inset flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-left text-base  text-stone-600 transition-colors hover:bg-stone-100"
                >
                  <ChevronRight
                    size={14}
                    className={`shrink-0 transition-transform ${sessionsExpanded ? "rotate-90" : ""}`}
                    aria-hidden="true"
                  />
                  General
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateSession()}
                  disabled={creating}
                  aria-label="Create session"
                  title="Create session"
                  className="no-inset flex size-8 shrink-0 items-center justify-center rounded-lg text-stone-500 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-stone-100 hover:text-stone-800 focus-visible:opacity-100 focus-visible:outline  focus-visible:outline-offset-1 focus-visible:outline-stone-500 disabled:cursor-not-allowed"
                >
                  <Plus size={16} />
                </button>
              </div>
              <div
                id="sidebar-sessions"
                role="region"
                aria-label="General sessions"
                hidden={!sessionsExpanded}
              >
                {generalSessions.length === 0 && (
                  <p className="px-2 py-2 text-sm text-stone-400">
                    No sessions yet
                  </p>
                )}
                {generalSessions.map((s) => (
                  <div
                    key={s.id}
                    className={`group flex items-center justify-between rounded-lg text-base transition-colors ${
                      activeSessionId === s.id
                        ? "bg-stone-200 text-stone-900"
                        : "text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openSession(s.id)}
                      aria-current={
                        activeSessionId === s.id ? "page" : undefined
                      }
                      className="no-inset min-w-0 flex-1 rounded-lg px-3 py-2 text-left text-[14px] focus-visible:outline focus-visible:outline-stone-500"
                    >
                      <span className="block truncate">
                        {s.title || "Untitled session"}
                      </span>
                    </button>
                    <SessionMenu
                      sessionId={s.id}
                      currentTitle={s.title || ""}
                      onRenamed={handleTitleUpdate}
                      onDeleted={handleSessionDeleted}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="px-4 py-3 flex items-center justify-between">
            <UserMenu
              displayName={displayName}
              avatarUrl={avatarUrl}
              plan={userPlan}
              onLogout={handleLogout}
              onBilling={() => setBillingOpen(true)}
              onSettings={() => setSettingsOpen(true)}
              settingsFocusRef={settingsMenuFocusRef}
            />
            <div className="flex items-center gap-1">
              <ThemeMenu />
              {usage && (
                <UsageIndicator
                  tokensUsed={usage.tokensUsed}
                  tokensLimit={usage.tokensLimit}
                />
              )}
            </div>
          </div>
        </div>

        {/* Collapsed rail, desktop only */}
        {sidebarCollapsed && (
          <div className="hidden h-full w-12 flex-col items-center gap-1 py-3 md:flex">
            <img src="/huddle-logo-side_bar.svg" alt="Huddle" className="mb-1 h-8 w-8" />
            <button
              onClick={() => setSidebarCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="composer-btn no-inset flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors"
            >
              <PanelRight size={16} />
            </button>
            <button
              onClick={() => void handleCreateSession()}
              disabled={creating}
              aria-label="New session"
              title="New session"
              className="composer-btn no-inset flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:opacity-50"
            >
              <Plus size={16} />
            </button>
            <button
              disabled
              aria-label="Mentions"
              title="Mentions are coming soon"
              className="composer-btn no-inset flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg text-stone-400"
            >
              <AtSign size={16} />
            </button>
            <button
              onClick={openPlugins}
              aria-current={pluginsOpen ? "page" : undefined}
              aria-label="Plugins"
              title="Plugins"
              className="composer-btn no-inset flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors"
            >
              <Plug size={16} />
            </button>
            <button
              onClick={openProjects}
              aria-label="Projects"
              title="Projects"
              className="composer-btn no-inset flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors"
            >
              <FolderKanban size={16} />
            </button>
          </div>
        )}
      </aside>

      {billingOpen && (
        <BillingModal
          currentPlan={userPlan}
          onClose={() => setBillingOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsModal onClose={closeSettings} onAvatarChange={setAvatarUrl} />
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-stone-200">
          <button
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sessions sidebar"
            aria-expanded={sidebarOpen}
            aria-controls="session-sidebar"
            type="button"
            className="text-stone-600"
          >
            <Menu size={20} />
          </button>
          <span className="text-sm font-medium text-stone-700">
            {pluginsOpen ? "Plugins" : projectsOpen ? "Projects" : "Huddle"}
          </span>
        </div>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {pluginsOpen ? (
            <PluginsView />
          ) : projectsOpen ? (
            <ProjectsView
              createProjectRequested={createProjectRequested}
              onCreateProjectRequestHandled={() =>
                setCreateProjectRequested(false)
              }
              onProjectsChanged={() => fetchProjects().then(setSidebarProjects)}
              onCreateSession={async (projectId) =>
                handleCreateSession(projectId)
              }
            />
          ) : activeSessionId ? (
            <ChatView
              sessionId={activeSessionId}
              displayName={displayName}
              isHost={
                sessions.find((s) => s.id === activeSessionId)?.created_by ===
                userId
              }
              modelId={
                sessions.find((s) => s.id === activeSessionId)?.model_id ?? null
              }
              modelName={
                sessions.find((s) => s.id === activeSessionId)?.model_name ??
                "Talon (Default)"
              }
              onModelUpdate={handleModelUpdate}
              title={
                sessions.find((s) => s.id === activeSessionId)?.title ?? null
              }
              onTitleUpdate={handleTitleUpdate}
              onUsageUpdate={handleUsageUpdate}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <p className="text-sm text-stone-500">
                {sessionsLoading || creating
                  ? "Opening your chat…"
                  : "Your chat couldn't be opened. Try creating a new session from the sidebar."}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
