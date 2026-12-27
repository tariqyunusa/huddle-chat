import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Patch } from "../../api";
import PatchPane from "./PatchPane";

vi.mock("../../api", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../api")>(),
  getPatchComments: vi.fn().mockResolvedValue([]),
  getPatchPlans: vi.fn().mockResolvedValue([]),
  addPatchComment: vi.fn().mockResolvedValue({ id: "c1", patch_id: "p1", side: "new", line: 1, body: "Please clarify", author_name: "Alex", created_at: "2026-01-01T00:00:00Z" }),
  revisePatch: vi.fn(),
}));

const patch: Patch = {
  id: "p1", path: "src/example.ts", summary: "Update example", status: "pending",
  proposed_by: "talon", created_at: "2026-01-01T00:00:00Z", decided_at: null,
  diff: "--- a/src/example.ts\n+++ b/src/example.ts\n@@ -1 +1 @@\n-old\n+new\n",
  new_content: "new\n", branch: null, commit_sha: null, pr_number: null,
  pr_url: null, applied_at: null, apply_error: null,
};

function renderPane(overrides: Partial<React.ComponentProps<typeof PatchPane>> = {}) {
  return render(<PatchPane sessionId="session-1" commentRevision={0} planRevision={0} onRefresh={vi.fn()} patches={[patch]} loading={false} loadError={null} isHost
    requestedPatch={{ id: patch.id, requestId: 1 }} onRequestedPatchConsumed={vi.fn()}
    onDecision={vi.fn()} onClose={vi.fn()} onUserFocus={vi.fn()} onRetry={vi.fn()} {...overrides} />);
}

describe("patch review pane", () => {
  it("posts a comment on a diff line", async () => {
    renderPane();
    fireEvent.click(screen.getByRole("button", { name: "Comment on new line 1" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Comment on new line 1" }), { target: { value: "Please clarify" } });
    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
    await waitFor(() => expect(screen.getByText("Please clarify")).toBeVisible());
  });

  it("shows requester and approver names", () => {
    renderPane({ patches: [{ ...patch, status: "applied", requested_by_name: "Alex", decided_by_name: "Sam" }] });
    expect(screen.getByText("Requested by Alex")).toBeVisible();
    expect(screen.getByText("Approved by Sam")).toBeVisible();
  });

  it("opens the proposed file alongside its diff and returns to the diff on close", () => {
    renderPane();
    fireEvent.click(screen.getByRole("button", { name: "Open proposed file" }));
    expect(screen.getByText("new", { selector: "pre" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Close example.ts file tab" }));
    expect(screen.getByRole("button", { name: "Accept" })).toBeVisible();
  });

  it.each([
    ["stale", "This file changed. Ask Talon to propose a fresh patch."],
    ["rejected", "This proposal was rejected."],
    ["applied", "Changes applied to GitHub."],
    ["accepted", "This proposal was accepted."],
  ] as const)("shows the %s state without decision actions", (status, message) => {
    renderPane({ patches: [{ ...patch, status }] });
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
  });

  it("shows loading and offers retry after a load error", () => {
    const onRetry = vi.fn();
    const view = renderPane({ patches: [], requestedPatch: null, loading: true, onRetry });
    expect(screen.getByRole("status")).toHaveTextContent("Loading patches");
    view.rerender(<PatchPane sessionId="session-1" commentRevision={0} planRevision={0} onRefresh={vi.fn()} patches={[]} loading={false} loadError="Unable to load" isHost
      requestedPatch={null} onRequestedPatchConsumed={vi.fn()} onDecision={vi.fn()}
      onClose={vi.fn()} onUserFocus={vi.fn()} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
