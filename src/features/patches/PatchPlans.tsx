import { useCallback, useEffect, useState, type FormEvent } from "react";
import { decidePatchPlan, getPatchPlans, type PatchPlan } from "../../api";

type Props = { sessionId: string; revision: number; isHost: boolean; onRefreshPatches: () => Promise<unknown> };

export default function PatchPlans({ sessionId, revision, isHost, onRefreshPatches }: Props) {
  const [plans, setPlans] = useState<PatchPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [objecting, setObjecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const load = useCallback(async () => {
    try { setPlans(await getPatchPlans(sessionId)); setError(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Couldn't load plans."); }
  }, [sessionId]);
  useEffect(() => { void load(); }, [load, revision]);

  async function decide(planId: string, objection?: string) {
    if (busy) return;
    setBusy(planId); setError(null);
    try {
      await decidePatchPlan(sessionId, planId, objection);
      setObjecting(null); setReason("");
      await load();
      if (objection === undefined) await onRefreshPatches();
    } catch (cause) {
      await load();
      setError(cause instanceof Error ? cause.message : "Couldn't update the plan.");
    } finally { setBusy(null); }
  }
  function object(event: FormEvent, id: string) {
    event.preventDefault();
    if (reason.trim()) void decide(id, reason.trim());
  }
  if (!plans.length && !error) return null;
  return <section aria-label="Patch plans" className="max-h-72 shrink-0 space-y-2 overflow-y-auto border-b border-stone-200 p-3 dark:border-stone-800">
    <h2 className="text-xs font-semibold text-stone-600 dark:text-stone-300">Change plans</h2>
    {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error} <button type="button" onClick={() => void load()} className="underline">Reload</button></p>}
    {plans.map((plan) => <article key={plan.id} className="rounded-lg border border-stone-200 p-3 text-xs dark:border-stone-800">
      <p className="font-medium capitalize">{plan.status === "pending" ? "Awaiting host approval" : plan.status}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-stone-600 dark:text-stone-300">{plan.lines.map((line, index) => <li key={index}>{line}</li>)}</ul>
      <p className="mt-1 break-all font-mono text-stone-500">{plan.files.join(", ")}</p>
      {plan.objection && <p className="mt-1 text-rose-700 dark:text-rose-300">Objection: {plan.objection}</p>}
      {plan.status === "generating" && isHost && plan.generation_started_at && Date.now() - Date.parse(plan.generation_started_at) >= 600000 &&
        <button type="button" onClick={() => void decide(plan.id)} className="mt-2 font-medium text-sky-700">Retry generation</button>}
      {plan.status === "pending" && <div className="mt-2 flex gap-3">
        {isHost && <button type="button" disabled={busy !== null} onClick={() => void decide(plan.id)} className="font-medium text-sky-700 disabled:opacity-50 dark:text-sky-300">{busy === plan.id ? "Working…" : "Approve plan"}</button>}
        <button type="button" disabled={busy !== null} onClick={() => { setObjecting(plan.id); setReason(""); }} className="font-medium text-stone-600 dark:text-stone-300">Object</button>
      </div>}
      {objecting === plan.id && plan.status === "pending" && <form onSubmit={(event) => object(event, plan.id)} className="mt-2 space-y-1">
        <textarea aria-label="Reason for objection" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={2000} className="w-full rounded border border-stone-300 bg-transparent p-1 dark:border-stone-700" />
        <button type="submit" disabled={!reason.trim() || busy !== null} className="mr-3 font-medium text-rose-700 disabled:opacity-50">Post objection</button>
        <button type="button" onClick={() => setObjecting(null)}>Cancel</button>
      </form>}
    </article>)}
  </section>;
}
