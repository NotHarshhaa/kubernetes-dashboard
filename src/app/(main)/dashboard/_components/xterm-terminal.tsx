"use client";

import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef, useState } from "react";

import "@xterm/xterm/css/xterm.css";

import { Check, Copy, Terminal as TerminalIcon, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { copyText } from "@/lib/browser";
import { TerminalLine } from "@/lib/terminal-line";

interface XtermTerminalProps {
  podName: string;
  namespace: string;
  container: string;
  height?: string;
}

// xterm draws on its own canvas and needs literal colors. The background is Tailwind's neutral-950.
const THEME = {
  background: "#0a0a0a",
  foreground: "#e5e5e5",
  cursor: "#bbf451",
  selectionBackground: "#404040",
  red: "#f87171",
  green: "#4ade80",
  yellow: "#facc15",
  blue: "#60a5fa",
  magenta: "#c084fc",
  cyan: "#38bdf8",
  brightBlack: "#737373",
};

const QUICK_COMMANDS = ["ps aux", "top -bn1", "df -h", "env", "netstat -tln", "cat /etc/os-release"];

/** Runs commands in a container, one at a time. Give it a `key` per container to start a new session. */
export function XtermTerminal({ podName, namespace, container, height = "520px" }: XtermTerminalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const lineRef = useRef<TerminalLine | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let isDisposed = false;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontSize: 13,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      lineHeight: 1.25,
      convertEol: true,
      theme: THEME,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    const write = (data: string) => {
      if (!isDisposed) term.write(data);
    };
    const prompt = `${podName}:${container} $ `;
    const line = new TerminalLine({
      prompt,
      styledPrompt: `\x1b[1;32m${podName}\x1b[0m:\x1b[1;34m${container}\x1b[0m $ `,
      write,
      getColumns: () => term.cols,
      onSubmit: async (command) => {
        try {
          const { output, exitCode } = await apiClient.execCommand(podName, namespace, container, command);
          if (output) write(output.endsWith("\n") ? output : `${output}\n`);
          if (exitCode !== 0) write(`\x1b[90m[exit code ${exitCode}]\x1b[0m\n`);
        } catch (err) {
          write(`\x1b[31m${err instanceof Error ? err.message : "The command could not be run"}\x1b[0m\n`);
        }
      },
    });

    write(`\x1b[90mConnected to ${namespace}/${podName}, container ${container}.\n`);
    write("Every command runs in its own shell: cd and variables do not carry over to the next one.\x1b[0m\n\n");
    line.prompt();
    term.focus();

    const input = term.onData((data) => void line.input(data));
    const observer = new ResizeObserver(() => {
      if (containerRef.current?.clientWidth) fitAddon.fit();
    });
    observer.observe(containerRef.current);
    termRef.current = term;
    lineRef.current = line;

    return () => {
      isDisposed = true;
      observer.disconnect();
      input.dispose();
      term.dispose();
      termRef.current = null;
      lineRef.current = null;
    };
  }, [podName, namespace, container]);

  const handleCopy = async () => {
    const term = termRef.current;
    if (!term) return;
    term.selectAll();
    const text = term.getSelection().trimEnd();
    term.clearSelection();
    if (!(await copyText(text, "Terminal output copied"))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClear = () => {
    if (!lineRef.current?.isBusy) lineRef.current?.clear();
    termRef.current?.focus();
  };

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-neutral-950">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-800 px-4 py-2 text-xs">
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-semibold text-neutral-200">
          <TerminalIcon className="size-3.5 shrink-0 text-lime-300" />
          <span className="truncate">
            {podName}:{container}
          </span>
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="text-neutral-300 hover:bg-neutral-800 hover:text-white"
            onClick={handleCopy}
          >
            {copied ? <Check className="text-lime-300" /> : <Copy />}
            Copy
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-neutral-300 hover:bg-neutral-800 hover:text-white"
            onClick={handleClear}
          >
            <Trash2 />
            Clear
          </Button>
        </div>
      </div>

      <div className="p-2.5">
        <div ref={containerRef} style={{ height }} className="w-full" />
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto border-t border-neutral-800 px-3 py-2">
        <span className="pr-1 text-[11px] whitespace-nowrap text-neutral-400">Quick run:</span>
        {QUICK_COMMANDS.map((command) => (
          <button
            key={command}
            type="button"
            onClick={() => {
              void lineRef.current?.run(command);
              termRef.current?.focus();
            }}
            className="rounded border border-neutral-700 bg-neutral-800 px-2 py-0.5 font-mono text-[11px] whitespace-nowrap text-neutral-300 transition-colors outline-none hover:bg-neutral-700 hover:text-white focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {command}
          </button>
        ))}
      </div>
    </div>
  );
}
