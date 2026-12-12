"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

/**
 * Istoric undo/redo peste o valoare controlată din exterior.
 * `commit(next)` salvează starea curentă în trecut și cheamă onChange(next).
 */
export function useHistory<T>(value: T, onChange: (next: T) => void, limit = 100) {
  const current = useRef(value);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });
  const sync = useCallback(() => setCounts({ undo: past.current.length, redo: future.current.length }), []);
  const onChangeRef = useRef(onChange);

  useLayoutEffect(() => {
    current.current = value;
    onChangeRef.current = onChange;
  });

  const commit = useCallback(
    (next: T) => {
      past.current.push(current.current);
      if (past.current.length > limit) past.current.shift();
      future.current = [];
      current.current = next;
      sync();
      onChangeRef.current(next);
    },
    [limit, sync],
  );

  const undo = useCallback((sanitize?: (v: T) => T) => {
    const prev = past.current.pop();
    if (prev === undefined) return false;
    future.current.push(current.current);
    const v = sanitize ? sanitize(prev) : prev;
    current.current = v;
    sync();
    onChangeRef.current(v);
    return true;
  }, [sync]);

  const redo = useCallback((sanitize?: (v: T) => T) => {
    const next = future.current.pop();
    if (next === undefined) return false;
    past.current.push(current.current);
    const v = sanitize ? sanitize(next) : next;
    current.current = v;
    sync();
    onChangeRef.current(v);
    return true;
  }, [sync]);

  return {
    commit,
    undo,
    redo,
    /** Valoarea cea mai recentă (inclusiv înainte ca părintele să re-randeze). */
    latest: () => current.current,
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
  };
}
