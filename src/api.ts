const BACKEND_HOST =
  import.meta.env.VITE_BACKEND_HOST || "huddle-6j42.onrender.com";
const isLocal =
  BACKEND_HOST.includes("localhost") || BACKEND_HOST.includes("127.0.0.1");
const BASE_URL = `${isLocal ? "http" : "https"}://${BACKEND_HOST}`;

export function avatarImageUrl(url: string): string {
  return url.startsWith("/avatars/") ? `${BASE_URL}${url}` : url;
}

export type SessionRepo = {
  id: string;
  name: string;
  status: "pending" | "syncing" | "ready" | "failed";
  error: string | null;
  file_count: number;
  branch: string | null;
  indexed: boolean;
  last_synced_at: string | null;
}

export class ConfirmPrivateError extends Error {
  constructor() {
    super("confirm_private_required")
    this.name = "ConfirmPrivateError"
  }
}

export type Patch = {
  id: string;
  path: string;
  summary: string;
  status: "pending" | "accepted" | "applied" | "rejected" | "stale" | "superseded";
  version?: number;
  supersedes_id?: string | null;
  plan_id?: string | null;
  proposed_by: string;
  requested_by?: string | null;
  requested_by_name?: string | null;
  decided_by?: string | null;
  decided_by_name?: string | null;
  created_at: string;
  decided_at: string | null;
  diff: string;
  new_content?: string;
  branch: string | null;
  commit_sha: string | null;
  pr_number: number | null;
  pr_url: string | null;
  applied_at: string | null;
  apply_error: string | null;
};

export class PatchStaleError extends Error {
  constructor(message = "This patch is stale because the file changed.") {
    super(message);
    this.name = "PatchStaleError";
  }
}

export type PatchComment = {
  id: string; patch_id: string; side: "old" | "new"; line: number;
  body: string; author_name: string; created_at: string;
};

export type PatchPlan = {
  id: string; files: string[]; lines: string[]; status: "pending" | "generating" | "approved" | "objected";
  objection: string | null; revision_patch_id: string | null; created_at: string; generation_started_at?: string | null;
};

export async function getPatchPlans(sessionId: string): Promise<PatchPlan[]> {
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/patch-plans`);
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

export async function decidePatchPlan(sessionId: string, planId: string, objection?: string): Promise<PatchPlan> {
  const action = objection === undefined ? "approve" : "object";
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/patch-plans/${encodeURIComponent(planId)}/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    ...(objection === undefined ? {} : { body: JSON.stringify({ reason: objection }) }),
  });
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

export async function getPatchComments(sessionId: string, patchId: string): Promise<PatchComment[]> {
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/patches/${encodeURIComponent(patchId)}/comments`);
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

export async function addPatchComment(sessionId: string, patchId: string, comment: Pick<PatchComment, "side" | "line" | "body">): Promise<PatchComment> {
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/patches/${encodeURIComponent(patchId)}/comments`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(comment),
  });
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

export async function revisePatch(sessionId: string, patchId: string, instruction: string): Promise<PatchPlan> {
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/patches/${encodeURIComponent(patchId)}/revise`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ instruction }),
  });
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

async function patchRequestError(res: Response): Promise<Error> {
  const body = await res.json().catch(() => null);
  const detail = typeof body?.detail === "string" ? body.detail : "Patch request failed";
  if (res.status === 409 && /stale|file changed/i.test(detail)) {
    return new PatchStaleError(detail);
  }
  return new Error(detail);
}

export async function getPatches(sessionId: string): Promise<Patch[]> {
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/patches`);
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

export async function acceptPatch(sessionId: string, patchId: string): Promise<Patch> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 90000);
  try {
    const res = await apiFetch(
      `/sessions/${encodeURIComponent(sessionId)}/patches/${encodeURIComponent(patchId)}/accept`,
      { method: "POST", signal: controller.signal },
    );
    if (!res.ok) throw await patchRequestError(res);
    return await res.json();
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new Error("The request timed out. Refresh the patch status and check GitHub before retrying.");
    }
    throw cause;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function rejectPatch(sessionId: string, patchId: string): Promise<Patch> {
  const res = await apiFetch(
    `/sessions/${encodeURIComponent(sessionId)}/patches/${encodeURIComponent(patchId)}/reject`,
    { method: "POST" },
  );
  if (!res.ok) throw await patchRequestError(res);
  return res.json();
}

export async function getSessionRepos(sessionId: string): Promise<SessionRepo[]> {
  const res = await apiFetch(`/sessions/${sessionId}/repos`)
  if (!res.ok) throw new Error("Couldn't load repos")
    return res.json()
}

export async function attachRepo(
  sessionId: string,
  payload: { installation_id: number; full_name: string; confirm_private?: boolean},
): Promise<void> {
  const res = await apiFetch(`/sessions/${sessionId}/repos`, {
    method: "POST",
    headers: { "Content-Type" : "application/json"},
    body: JSON.stringify(payload)
  })
  if(!res.ok) {
    const body = await res.json().catch(() => null)
    if (res.status === 409 && body?.detail === "confirm_private_required") {
      throw new ConfirmPrivateError()
    }
    throw new Error(typeof body?.detail === "string" ? body.detail : "Couldn't attach that repo")

  }
}

export async function removeRepo(sessionId: string, repoId: string): Promise<void> {
  const res = await apiFetch(`/sessions/${sessionId}/repos/${repoId}`, {method: "DELETE"})
  if (res.status === 404) return;
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(typeof body?.detail === "string" ? body.detail : "Couldn't remove that repo")
  }
}

export type SessionSummary = {
  id: string;
  title: string | null;
  project_id?: string | null;
  model_id?: string | null;
  model_name?: string;
  created_by: string;
  created_at: string;
};

export type ProjectSession = Pick<SessionSummary, "id" | "title" | "created_at">;

export type ProjectSummary = {
  id: string;
  name: string;
  icon?: string;
  description: string | null;
  source_folders?: ProjectSourceFolder[];
  created_at: string;
  updated_at: string;
  archived_at?: string | null; 
  session_count: number;
};

export type ProjectSourceFolder = { kind: "local" | "remote"; name: string; path: string };

export type ProjectDetail = ProjectSummary & { sessions: ProjectSession[] };

export type ModelOption = {
  id: string;
  display_name: string;
  min_plan: "free" | "standard" | "pro";
};

export type Participant = {
  user_id: string;
  display_name: string;
  avatar_url?: string | null;
};

export type LoginResponse = {
  access_token: string;
  refresh_token: string;
  user_id: string;
  display_name: string;
  email_verified: boolean;
  plan: string;
};

export type UserSearchResult = { id: string; display_name: string };

export type GithubInstallation = {
  installation_id: number; account: string; account_type: string; selection: string;
}

export type GithubRepo = {
  id: number; 
  full_name: string;
  private: boolean;
  default_branch: string;
  installation_id: number;
  account: string;

}

export type MemoryDoc = {
  id: string;
  scope_type: "user" | "session";
  scope_id: string;
  kind: "semantic" | "procedural";
  path: string;
  description: string;
  content: string;
  version: number;
  updated_at: string;
  session_title?: string;
  can_edit?: boolean;
  can_delete?: boolean;
};

export type MemoryEpisode = {
  id: string;
  session_id: string;
  session_title: string;
  summary: string;
  first_message_at: string;
  last_message_at: string;
  message_count: number;
};

export class ConflictError extends Error {
  current_version: number;
  current_content: string;

  constructor(message: string, currentVersion: number, currentContent: string) {
    super(message);
    this.name = "ConflictError";
    this.current_version = currentVersion;
    this.current_content = currentContent;
  }
}

export type ProcedureWrite = {
  description: string;
  content: string;
  if_version?: number;
};

export type SemanticMemoryEdit = {
  content: string;
  description?: string;
  if_version: number;
};

async function memoryResponseError(res: Response): Promise<Error> {
  const body = await res.json().catch(() => null);
  const detail = body?.detail;
  if (res.status === 409 && detail && typeof detail === "object") {
    return new ConflictError(
      typeof detail.detail === "string" ? detail.detail : "This memory changed elsewhere.",
      Number(detail.current_version),
      String(detail.current_content ?? ""),
    );
  }
  const message = typeof detail === "string"
    ? detail
    : Array.isArray(detail)
      ? detail.map((item) => typeof item?.msg === "string" ? item.msg : "").filter(Boolean).join(" ") || `Memory request failed (${res.status})`
      : `Memory request failed (${res.status})`;
  const error = new Error(message);
  error.name = res.status === 403 || res.status === 422 ? "MemoryValidationError" : "MemoryApiError";
  return error;
}

export async function putProcedure(path: string, payload: ProcedureWrite): Promise<MemoryDoc> {
  const res = await apiFetch(`/memory/procedures/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await memoryResponseError(res);
  return res.json();
}

export async function patchMemoryDoc(id: string, payload: SemanticMemoryEdit): Promise<MemoryDoc> {
  const res = await apiFetch(`/memory/docs/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await memoryResponseError(res);
  return res.json();
}

export async function deleteMemoryDoc(id: string): Promise<void> {
  const res = await apiFetch(`/memory/docs/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (res.status === 404) return;
  if (!res.ok) throw await memoryResponseError(res);
}

export async function putSessionProcedure(
  sessionId: string,
  path: string,
  payload: ProcedureWrite,
): Promise<MemoryDoc> {
  const res = await apiFetch(`/sessions/${encodeURIComponent(sessionId)}/procedures/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await memoryResponseError(res);
  return res.json();
}

export async function getSharedMemoryDocs(): Promise<MemoryDoc[]> {
  const res = await apiFetch("/memory/shared-docs");
  if (!res.ok) throw await memoryResponseError(res);
  return res.json();
}

export async function getMemoryEpisodes(): Promise<MemoryEpisode[]> {
  const res = await apiFetch("/memory/episodes");
  if (!res.ok) throw await memoryResponseError(res);
  return res.json();
}

export async function deleteMemoryEpisode(id: string): Promise<void> {
  const res = await apiFetch(`/memory/episodes/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok) throw await memoryResponseError(res);
}

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("huddle_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function clearSession() {
  localStorage.removeItem("huddle_token");
  localStorage.removeItem("huddle_refresh_token");
  localStorage.removeItem("huddle_user_id");
  localStorage.removeItem("huddle_display_name");
  localStorage.removeItem("huddle_email_verified");
  localStorage.removeItem("huddle_plan");
}

// Deduplicates concurrent refreshes — several calls hitting 401 at once
// should trigger one /refresh, not one per call.
let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const refreshToken = localStorage.getItem("huddle_refresh_token");
  if (!refreshToken) {
    clearSession();
    throw new Error("No refresh token");
  }

  const res = await fetch(`${BASE_URL}/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });

  if (!res.ok) {
    clearSession();
    throw new Error("Session expired");
  }

  const data: LoginResponse = await res.json();
  localStorage.setItem("huddle_token", data.access_token);
  localStorage.setItem("huddle_refresh_token", data.refresh_token);
  localStorage.setItem("huddle_plan", data.plan);
  return data.access_token;
}

export async function apiFetch(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { ...options.headers, ...authHeaders() },
  });

  if (res.status !== 401) return res;

  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }

  try {
    const newToken = await refreshPromise;
    return fetch(`${BASE_URL}${path}`, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${newToken}` },
    });
  } catch {
    window.location.href = "/login";
    throw new Error("Session expired");
  }
}

export async function getMe(): Promise<{
  id: string;
  email_verified: boolean;
  display_name: string;
  plan: string;
  avatar_url: string | null;
}> {
  const res = await apiFetch("/me");
  if (!res.ok) throw new Error("Failed to fetch user status");
  return res.json();
}

export async function updateAvatar(avatarUrl: string | null): Promise<Awaited<ReturnType<typeof getMe>>> {
  const res = await apiFetch("/me/avatar", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ avatar_url: avatarUrl }),
  });
  if (!res.ok) throw new Error("Couldn't save your profile photo.");
  return res.json();
}

export async function signup(
  email: string,
  name: string,
  password: string,
): Promise<{ id: string }> {
  const res = await fetch(`${BASE_URL}/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, display_name: name, password }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Signup failed: ${res.status}`);
  }
  return res.json();
}

export async function fetchSessions(): Promise<SessionSummary[]> {
  const res = await apiFetch("/sessions");
  if (!res.ok) throw new Error(`Failed to fetch sessions: ${res.status}`);
  return res.json();
}

export async function createSession(
  title: string,
  projectId?: string,
): Promise<SessionSummary> {
  const res = await apiFetch("/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, ...(projectId ? { project_id: projectId } : {}) }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Failed to create session: ${res.status}`);
  }
  return res.json();
}

export async function fetchProjects(archived = false): Promise<ProjectSummary[]> {
  const res = await apiFetch(`/projects?archived=${archived}`);
  if (!res.ok) throw new Error(`Couldn't load projects (${res.status})`);
  return res.json();
}

export async function fetchProject(projectId: string): Promise<ProjectDetail> {
  const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}`);
  if (!res.ok) throw new Error(`Couldn't load project (${res.status})`);
  return res.json();
}

export async function createProject(payload: {
  name: string;
  icon: string;
  source_folders: ProjectSourceFolder[];
}): Promise<ProjectSummary> {
  const res = await apiFetch("/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't create project");
  }
  return res.json();
}

export async function updateProject(
  projectId: string,
  payload: { name?: string; icon?: string; description?: string | null; source_folders?: ProjectSourceFolder[]; archived?: boolean },
): Promise<ProjectSummary> {
  const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't update project");
  }
  return res.json();
}

export async function deleteProject(projectId: string): Promise<void> {
  const res = await apiFetch(`/projects/${encodeURIComponent(projectId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't delete project");
  }
}

export async function fetchModels(): Promise<ModelOption[]> {
  const res = await apiFetch("/models");
  if (!res.ok) throw new Error(`Failed to fetch models: ${res.status}`);
  return res.json();
}

export async function updateSessionModel(
  sessionId: string,
  modelId: string,
): Promise<SessionSummary & { model_id: string | null; model_name: string }> {
  const res = await apiFetch(`/sessions/${sessionId}/model`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model_id: modelId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't change the session model");
  }
  return res.json();
}

export async function fetchParticipants(
  sessionId: string,
): Promise<Participant[]> {
  const res = await apiFetch(`/sessions/${sessionId}/participants`);
  if (!res.ok) throw new Error(`Failed to fetch participants: ${res.status}`);
  return res.json();
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const res = await fetch(`${BASE_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    if (res.status === 429) {
      throw new Error("RATE_LIMITED");
    }
    throw new Error(`Login failed: ${res.status}`);
  }
  const data: LoginResponse = await res.json();
  localStorage.setItem("huddle_token", data.access_token);
  localStorage.setItem("huddle_refresh_token", data.refresh_token);
  localStorage.setItem("huddle_plan", data.plan);
  return data;
}

export async function logout(): Promise<void> {
  const refreshToken = localStorage.getItem("huddle_refresh_token");
  if (refreshToken) {
    try {
      await fetch(`${BASE_URL}/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
    } catch {
      // Best-effort — clear local session regardless of whether the server call succeeded
    }
  }
  clearSession();
}

export async function forgotPassword(
  email: string,
): Promise<{ message: string }> {
  const res = await fetch(`${BASE_URL}/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Something went wrong. Try again.");
  }
  return res.json();
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{ message: string }> {
  const res = await fetch(`${BASE_URL}/reset-password`, {
    method: "POST",
    headers: { "Content-type": "application/json" },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Invalid or expired link.");
  }
  return res.json();
}

export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  const res = await apiFetch(
    `/users/search?query=${encodeURIComponent(query)}`,
  );
  if (!res.ok) throw new Error("Search failed");
  return res.json();
}

export async function inviteToSession(
  sessionId: string,
  payload: { email?: string; user_id?: string },
): Promise<void> {
  const res = await apiFetch(`/sessions/${sessionId}/invite`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Failed to send invite");
  }
}

export async function getMemoryDocs(
  kind?: "semantic" | "procedural",
): Promise<MemoryDoc[]> {
  const query = kind ? `?kind=${kind}` : "";
  const res = await apiFetch(`/memory/docs${query}`);
  if (!res.ok) throw new Error(`Failed to fetch memory: ${res.status}`);
  return res.json();
}

export async function getMemoryProcedures(): Promise<MemoryDoc[]> {
  const res = await apiFetch("/memory/procedures");
  if (!res.ok) throw new Error(`Failed to fetch instructions: ${res.status}`);
  return res.json();
}

export async function createSessionInviteLink(
  sessionId: string,
): Promise<{ token: string }> {
  const res = await apiFetch(`/sessions/${sessionId}/invite-link`, {
    method: "POST",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't create an invite link");
  }
  return res.json();
}

export async function startSubscription(
  plan: "standard" | "pro",
): Promise<string> {
  const res = await apiFetch(`/billing/subscribe?plan=${plan}`, {
    method: "POST",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't start your subscription");
  }
  const data: { checkout_url?: string } = await res.json();
  if (!data.checkout_url) throw new Error("Bachs didn't return a checkout link");
  return data.checkout_url;
}

export type PlanPricing = {
  amount: string;
  currency: string;
  interval: string | null;
  frequency: number;
};

export async function getPlanPricing(): Promise<Record<"standard" | "pro", PlanPricing>> {
  const res = await apiFetch("/billing/plans");
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Couldn't load current plan prices");
  }
  const data: { plans: Record<"standard" | "pro", PlanPricing> } = await res.json();
  return data.plans;
}

export async function redeemSessionInviteLink(
  token: string,
): Promise<SessionSummary> {
  const res = await apiFetch("/sessions/invite-link/redeem", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "This invite link couldn't be redeemed");
  }
  return res.json();
}

export async function renameSession(
  sessionId: string,
  title: string,
): Promise<SessionSummary> {
  const res = await apiFetch(`/sessions/${sessionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error("Failed to rename session");
  return res.json();
}

export async function deleteSession(sessionId: string): Promise<void> {
  const res = await apiFetch(`/sessions/${sessionId}`, { method: "DELETE" });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Failed to delete session");
  }
}

export async function verifyEmail(token: string): Promise<{ message: string }> {
  const res = await fetch(
    `${BASE_URL}/verify-email?token=${encodeURIComponent(token)}`,
    {
      method: "POST",
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? "Invalid or expired link.");
  }
  return res.json();
}

export async function resendVerification(): Promise<{ message: string }> {
  const res = await apiFetch("/resend-verification", { method: "POST" });
  if (!res.ok) throw new Error("Couldn't resend verification email");
  return res.json();
}

export async function getGithubInstallations(): Promise<GithubInstallation[]> {
  const res = await apiFetch("/github/installations")
  if (!res.ok) throw new Error("Couldn't load Github installations")
  return res.json()
}

export async function getGithubRepos(): Promise<GithubRepo[]> {
  const res = await apiFetch("/github/repos");
  if (!res.ok) throw new Error("Couldn't load GitHub repos");
  return res.json();
}

export async function getGithubInstallUrl(): Promise<string> {
  const res = await apiFetch("/github/install-url")
  if (!res.ok) throw new Error("Couldn't start the Github connection")
    const data: { url: string } = await res.json()
  return data.url
}





export { BACKEND_HOST };
