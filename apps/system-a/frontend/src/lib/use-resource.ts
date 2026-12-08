"use client";

import { useCallback, useEffect, useState } from "react";
import { errorText } from "./api";

export interface Resource<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
  /** Replace the data locally, e.g. with the object a mutation returned. */
  setData: (data: T) => void;
}

/**
 * Loads `load()` on mount and whenever `deps` change; ignores stale responses.
 * `load` may return null to skip (e.g. until a token is available).
 * An optional interval refreshes visible pages without overlapping requests.
 */
export function useResource<T>(load: () => Promise<T> | null, deps: unknown[], refreshMs = 0): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let current = true;
    let pending = false;
    // `load` is re-created every render; `deps` says when it actually changes.
    const run = () => {
      if (!current || pending) return;
      const promise = load();
      if (!promise) return;
      pending = true;
      setLoading(true);
      promise
        .then((value) => {
          if (!current) return;
          setData(value);
          setError(null);
        })
        .catch((err) => current && setError(errorText(err)))
        .finally(() => {
          pending = false;
          if (current) setLoading(false);
        });
    };
    const refresh = () => { if (document.visibilityState !== "hidden") run(); };
    run();
    const timer = refreshMs > 0 ? setInterval(refresh, refreshMs) : undefined;
    if (refreshMs > 0) {
      window.addEventListener("focus", refresh);
      document.addEventListener("visibilitychange", refresh);
    }
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, refreshMs]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}
