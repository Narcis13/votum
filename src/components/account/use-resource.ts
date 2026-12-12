"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/client/api";

export type Resource<T> = {
  data: T | undefined;
  error: ApiError | Error | null;
  /** true la prima încărcare (fără date încă). */
  loading: boolean;
  /** true în timpul unei reîncărcări (datele vechi rămân afișate). */
  refreshing: boolean;
  reload: () => Promise<T | undefined>;
  /** Actualizare optimistă / locală a datelor. */
  mutate: (fn: (prev: T | undefined) => T | undefined) => void;
};

/**
 * GET pe un endpoint `/api/**` cu stări de încărcare / eroare.
 * `url = null` → nu încarcă nimic (ex. lipsă drepturi).
 */
export function useResource<T>(url: string | null): Resource<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);
  const hasData = useRef(false);

  const reload = useCallback(async () => {
    if (!url) return undefined;
    const mine = ++seq.current;
    if (hasData.current) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api<T>(url);
      if (mine !== seq.current) return res;
      hasData.current = true;
      setData(res);
      setError(null);
      return res;
    } catch (e) {
      if (mine !== seq.current) return undefined;
      setError(e instanceof Error ? e : new Error(String(e)));
      return undefined;
    } finally {
      if (mine === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [url]);

  useEffect(() => {
    let active = true;
    // pornit dintr-un callback, nu sincron din efect
    void Promise.resolve().then(() => {
      if (active) void reload();
    });
    return () => {
      active = false;
    };
  }, [reload]);

  const mutate = useCallback((fn: (prev: T | undefined) => T | undefined) => {
    setData((prev) => fn(prev));
  }, []);

  return { data, error, loading, refreshing, reload, mutate };
}
