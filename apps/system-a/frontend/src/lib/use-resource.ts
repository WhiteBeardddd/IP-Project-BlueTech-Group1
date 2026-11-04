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
 */
export function useResource<T>(load: () => Promise<T> | null, deps: unknown[]): Resource<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let current = true;
    // `load` is re-created every render; `deps` says when it actually changes.
    const promise = load();
    if (!promise) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    promise
      .then((value) => {
        if (!current) return;
        setData(value);
        setError(null);
      })
      .catch((err) => current && setError(errorText(err)))
      .finally(() => current && setLoading(false));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}
