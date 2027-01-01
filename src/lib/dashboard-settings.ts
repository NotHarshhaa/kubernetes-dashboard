// Dashboard preferences kept in the browser and edited on the Settings screen.

const CLUSTER_NAME_KEY = "k8s-cluster-name";
const REFRESH_INTERVAL_KEY = "k8s-refresh-interval";

export const DEFAULT_REFRESH_INTERVAL = 10;

/** Seconds between automatic refreshes. 0 turns them off. */
export function getRefreshInterval(): number {
  if (typeof window === "undefined") return DEFAULT_REFRESH_INTERVAL;
  const stored = window.localStorage.getItem(REFRESH_INTERVAL_KEY);
  const seconds = Number(stored ?? DEFAULT_REFRESH_INTERVAL);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_REFRESH_INTERVAL;
}

/** Name shown for the cluster on the Overview screen. Empty means the name of its context. */
export function getClusterDisplayName(): string {
  return typeof window === "undefined" ? "" : (window.localStorage.getItem(CLUSTER_NAME_KEY) ?? "");
}

export function saveDashboardSettings(settings: { clusterName: string; refreshInterval: number }) {
  window.localStorage.setItem(CLUSTER_NAME_KEY, settings.clusterName.trim());
  window.localStorage.setItem(REFRESH_INTERVAL_KEY, String(settings.refreshInterval));
}
