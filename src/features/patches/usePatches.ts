import { useCallback, useEffect, useRef, useState } from "react";
import {
  acceptPatch,
  getPatches,
  PatchStaleError,
  rejectPatch,
  type Patch,
} from "../../api";

export function usePatches(sessionId: string) {
  const [patches, setPatches] = useState<Patch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const currentRequest = ++requestId.current;
    try {
      const next = await getPatches(sessionId);
      if (requestId.current === currentRequest) {
        setPatches(next);
        setError(null);
      }
      return next;
    } catch (cause) {
      if (requestId.current === currentRequest) {
        setError(cause instanceof Error ? cause.message : "Couldn't load patches.");
      }
      throw cause;
    } finally {
      if (requestId.current === currentRequest) setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    setPatches([]);
    setLoading(true);
    setError(null);
    void refresh().catch(() => undefined);
    return () => {
      requestId.current += 1;
    };
  }, [refresh]);

  const decide = useCallback(async (patchId: string, decision: "accept" | "reject") => {
    try {
      const updated = decision === "accept"
        ? await acceptPatch(sessionId, patchId)
        : await rejectPatch(sessionId, patchId);
      const status = decision === "accept" ? "applied" : "rejected";
      setPatches((current) => current.map((patch) =>
        patch.id === patchId ? { ...patch, ...updated, status } : patch,
      ));
    } catch (cause) {
      if (cause instanceof PatchStaleError) {
        setPatches((current) => current.map((patch) =>
          patch.id === patchId ? { ...patch, status: "stale", apply_error: cause.message, decided_at: new Date().toISOString() } : patch,
        ));
      }
      throw cause;
    }
  }, [sessionId]);

  return { patches, loading, error, refresh, decide };
}
