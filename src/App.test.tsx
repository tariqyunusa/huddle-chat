import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { ToastProvider } from "./Toast";
import { createSession } from "./api";

vi.mock("./api", () => ({
  fetchSessions: vi.fn().mockResolvedValue([
    { id: "session-1", title: "Design review", project_id: "project-1" },
  ]),
  fetchProjects: vi.fn().mockResolvedValue([
    { id: "project-1", name: "Website", description: null, created_at: "2026-01-01", updated_at: "2026-01-01", session_count: 1 },
  ]),
  fetchProject: vi.fn().mockResolvedValue({
    id: "project-1", name: "Website", description: null, created_at: "2026-01-01", updated_at: "2026-01-01", session_count: 1,
    sessions: [{ id: "session-1", title: "Design review", created_at: "2026-01-01" }],
  }),
  getMe: vi.fn().mockResolvedValue({ plan: "free" }),
  createSession: vi.fn(),
  logout: vi.fn(),
  redeemSessionInviteLink: vi.fn(),
  renameSession: vi.fn(),
  deleteSession: vi.fn(),
}));

vi.mock("./chatView", () => ({
  default: ({ sessionId }: { sessionId: string }) => (
    <output aria-label="Active session">{sessionId}</output>
  ),
}));

vi.mock("./ThemeMenu", () => ({ default: () => null }));

function renderSignedInApp() {
  localStorage.setItem("huddle_user_id", "user-1");
  localStorage.setItem("huddle_email_verified", "true");

  return render(
    <ToastProvider>
      <App />
    </ToastProvider>,
  );
}

describe("session navigation", () => {
  it("shows project sessions under a collapsible project instead of General", async () => {
    const user = userEvent.setup();
    renderSignedInApp();

    const project = await screen.findByRole("button", { name: "Website", expanded: false });
    await user.click(project);

    const projectSessions = await screen.findByRole("region", { name: "Website sessions" });
    expect(within(projectSessions).getByRole("button", { name: "Design review" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "General sessions" })).queryByRole("button", { name: "Design review" })).not.toBeInTheDocument();
  });

  it("puts a newly created project session in that project's sidebar", async () => {
    const user = userEvent.setup();
    vi.mocked(createSession).mockResolvedValue({
      id: "session-2", title: "New session", project_id: "project-1",
      created_at: "2026-01-02", created_by: "user-1",
    });
    renderSignedInApp();

    await user.click(await screen.findByRole("button", { name: "Website" }));
    await user.click(screen.getByRole("button", { name: "Open Website project" }));
    await user.click(await screen.findByRole("button", { name: "New session in this project" }));

    const projectSessions = await screen.findByRole("region", { name: "Website sessions" });
    expect(within(projectSessions).getByRole("button", { name: "New session" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "General sessions" })).queryByRole("button", { name: "New session" })).not.toBeInTheDocument();
  });

  it("opens a session when its focused row is activated with the keyboard", async () => {
    const user = userEvent.setup();
    renderSignedInApp();

    await user.click(await screen.findByRole("button", { name: "Website" }));
    const session = await screen.findByRole("button", { name: "Design review" });
    session.focus();
    expect(session).toHaveFocus();

    await user.keyboard("{Enter}");

    expect(await screen.findByLabelText("Active session")).toHaveTextContent(
      "session-1",
    );
  });

  it("exposes the mobile sessions drawer through an accessible toggle", async () => {
    const user = userEvent.setup();
    const { container } = renderSignedInApp();

    const toggle = screen.getByRole("button", { name: "Open sessions sidebar" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "session-sidebar");

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const backdrop = container.querySelector('div[aria-hidden="true"]');
    expect(backdrop).not.toBeNull();
    await user.click(backdrop!);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("marks the primary create action for press feedback", async () => {
    renderSignedInApp();

    expect(
      await screen.findByRole("button", { name: "New session" }),
    ).toHaveClass("button-press");
  });
});
