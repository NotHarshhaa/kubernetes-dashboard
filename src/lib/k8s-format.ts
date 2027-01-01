// Kubernetes quantity, age and date formatting shared by the API routes and the screens.

const BINARY_UNITS: Record<string, number> = {
  Ki: 1024,
  Mi: 1024 ** 2,
  Gi: 1024 ** 3,
  Ti: 1024 ** 4,
  Pi: 1024 ** 5,
};

const DECIMAL_UNITS: Record<string, number> = { k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15 };

/** Parses a CPU quantity ("250m", "2", "1500000n") into cores. */
export function parseCpu(value?: string | number | null): number {
  if (value === undefined || value === null || value === "") return 0;
  const text = String(value);
  const amount = Number.parseFloat(text);
  if (Number.isNaN(amount)) return 0;
  if (text.endsWith("n")) return amount / 1e9;
  if (text.endsWith("u")) return amount / 1e6;
  if (text.endsWith("m")) return amount / 1e3;
  return amount;
}

/** Parses a memory or storage quantity ("16Gi", "16384000Ki", "512M") into bytes. */
export function parseBytes(value?: string | number | null): number {
  if (value === undefined || value === null || value === "") return 0;
  const match = String(value)
    .trim()
    .match(/^([0-9.]+(?:e[0-9]+)?)([a-zA-Z]*)$/);
  if (!match) return 0;
  const amount = Number.parseFloat(match[1]);
  if (Number.isNaN(amount)) return 0;
  if (match[2] === "m") return amount / 1000;
  return amount * (BINARY_UNITS[match[2]] ?? DECIMAL_UNITS[match[2]] ?? 1);
}

export const bytesToGib = (bytes: number): number => bytes / BINARY_UNITS.Gi;

const trim = (value: number, digits: number): string => String(Number(value.toFixed(digits)));

/** Formats bytes as a readable binary quantity ("15.6 GiB"). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  for (const [unit, size] of Object.entries(BINARY_UNITS).reverse()) {
    if (bytes >= size) return `${trim(bytes / size, 1)} ${unit}B`;
  }
  return `${Math.round(bytes)} B`;
}

export function formatCores(cores: number): string {
  if (cores > 0 && cores < 1) return `${Math.round(cores * 1000)}m`;
  return trim(cores, 2);
}

/** kubectl-style quantities, used when building patches and commands. */
export const toCpuQuantity = (cores: number): string => `${Math.max(1, Math.round(cores * 1000))}m`;
export const toMemoryQuantity = (bytes: number): string => `${Math.max(1, Math.round(bytes / BINARY_UNITS.Mi))}Mi`;

function parseDate(value?: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return seconds % 60 && minutes < 10 ? `${minutes}m ${seconds % 60}s` : `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 && hours < 10 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** kubectl-style age for an ISO timestamp. Values that are not timestamps are returned unchanged. */
export function formatAge(value?: string | null): string {
  if (!value) return "-";
  const date = parseDate(value);
  return date ? formatDuration(Date.now() - date.getTime()) : value;
}

export function formatTimeAgo(value?: string | null): string {
  if (!value) return "never";
  const date = parseDate(value);
  if (!date) return value;
  const elapsed = Date.now() - date.getTime();
  return elapsed < 5000 ? "just now" : `${formatDuration(elapsed)} ago`;
}

export function formatDateTime(value?: string | null): string {
  const date = parseDate(value);
  return date ? date.toLocaleString() : (value ?? "-");
}

/** Service, ConfigMap and release names must be valid DNS-1123 labels. */
export const isDnsLabel = (value: string): boolean =>
  value.length <= 63 && /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(value);
