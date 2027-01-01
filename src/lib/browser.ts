// Clipboard and download helpers for client components.

import { toast } from "sonner";

/** Copies text and reports the outcome. The clipboard is unavailable on plain http outside localhost. */
export async function copyText(text: string, label = "Copied to clipboard"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label);
    return true;
  } catch {
    toast.error("The browser did not allow access to the clipboard");
    return false;
  }
}

export function downloadText(filename: string, content: string, type = "text/plain"): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
