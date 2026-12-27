import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { decidePatchPlan, getPatchPlans, type PatchPlan } from "../../api";
import PatchPlans from "./PatchPlans";

vi.mock("../../api", () => ({ getPatchPlans: vi.fn(), decidePatchPlan: vi.fn() }));

const plan: PatchPlan = { id: "plan-1", files: ["README.md"], lines: ["Read README", "Add notes", "Review wording"],
  status: "pending", objection: null, revision_patch_id: null, created_at: "2026-01-01T00:00:00Z" };

describe("change plans", () => {
  it("lets the host approve a plan", async () => {
    vi.mocked(getPatchPlans).mockResolvedValue([plan]);
    vi.mocked(decidePatchPlan).mockResolvedValue({ ...plan, status: "approved" });
    const refresh = vi.fn().mockResolvedValue(undefined);
    render(<PatchPlans sessionId="s1" revision={0} isHost onRefreshPatches={refresh} />);
    fireEvent.click(await screen.findByRole("button", { name: "Approve plan" }));
    await waitFor(() => expect(decidePatchPlan).toHaveBeenCalledWith("s1", "plan-1", undefined));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("lets participants object with a reason", async () => {
    vi.mocked(getPatchPlans).mockResolvedValue([plan]);
    vi.mocked(decidePatchPlan).mockResolvedValue({ ...plan, status: "objected", objection: "Clarify scope" });
    render(<PatchPlans sessionId="s1" revision={0} isHost={false} onRefreshPatches={vi.fn()} />);
    expect(await screen.findByText("Read README")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Approve plan" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Object" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Reason for objection" }), { target: { value: "Clarify scope" } });
    fireEvent.click(screen.getByRole("button", { name: "Post objection" }));
    await waitFor(() => expect(decidePatchPlan).toHaveBeenCalledWith("s1", "plan-1", "Clarify scope"));
  });
});
