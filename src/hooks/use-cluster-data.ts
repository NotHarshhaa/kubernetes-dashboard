"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getRefreshInterval } from "@/lib/dashboard-settings";

export interface ClusterData<T> {
  data: T | undefined;
  /** Message of the last failed load. Data from an earlier load stays available. */
  error: string | null;
  /** True until the first load has finished. */
  loading: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

/**
 * Loads data when the screen opens and whenever `key` changes, then keeps it fresh at the interval chosen in
 * Settings while the browser tab is visible.
 */
export function useClusterData<T>(
  load: () => Promise<T>,
  { key = "", auto = true }: { key?: string; auto?: boolean } = {},
): ClusterData<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const loadRef = useRef(load);
  const latestRequest = useRef(0);

  useEffect(() => {
    loadRef.current = load;
  });

  const refresh = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    setRefreshing(true);
    try {
      const result = await loadRef.current();
      if (!isLatest()) return;
      setData(result);
      setError(null);
    } catch (err) {
      if (isLatest()) setError(err instanceof Error ? err.message : "The request failed");
    } finally {
      if (isLatest()) setRefreshing(false);
    }
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new key means the loader asks for something else
  useEffect(() => {
    void refresh();
  }, [refresh, key]);

  useEffect(() => {
    const seconds = getRefreshInterval();
    if (!auto || seconds === 0) return;
    const interval = setInterval(() => {
      if (!document.hidden) void refresh();
    }, seconds * 1000);
    return () => clearInterval(interval);
  }, [auto, refresh]);

  return { data, error, loading: data === undefined && error === null, refreshing, refresh };
}
