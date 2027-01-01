// Line editing for the web terminal: each submitted line is sent to the container as one command.

export interface TerminalLineOptions {
  /** Visible prompt text, without colors, used to work out how lines wrap. */
  prompt: string;
  /** Prompt as written to the terminal, including colors. */
  styledPrompt: string;
  write: (data: string) => void;
  getColumns: () => number;
  /** Runs a command and writes its output. */
  onSubmit: (command: string) => Promise<void>;
}

const CLEAR_SCREEN = "\x1b[2J\x1b[3J\x1b[H";

export class TerminalLine {
  private line = "";
  private cursor = 0;
  /** Row of the cursor, counted from the row the prompt starts on. */
  private cursorRow = 0;
  private history: string[] = [];
  private historyIndex = 0;
  private busy = false;

  constructor(private readonly options: TerminalLineOptions) {}

  get isBusy(): boolean {
    return this.busy;
  }

  /** Starts a new, empty line. The terminal's cursor must be at the start of a row. */
  prompt() {
    this.cursorRow = 0;
    this.setLine("");
  }

  clear() {
    this.options.write(CLEAR_SCREEN);
    this.cursorRow = 0;
    this.render();
  }

  /** Replaces the current line with a command and submits it. */
  async run(command: string) {
    if (this.busy) return;
    this.setLine(command);
    await this.submit();
  }

  /** Handles keyboard input and pasted text. */
  async input(data: string) {
    if (this.busy) return;
    if (data.length > 1 && !data.startsWith("\x1b")) {
      await this.paste(data);
      return;
    }
    await this.key(data);
  }

  private async paste(text: string) {
    const lines = text.replace(/\r\n|\n/g, "\r").split("\r");
    for (const [index, line] of lines.entries()) {
      this.insert(line.replace(/\t/g, " "));
      if (index < lines.length - 1) await this.submit();
    }
  }

  private async key(data: string) {
    switch (data) {
      case "\r":
        return this.submit();
      case "\x7f": // Backspace
        if (this.cursor > 0) {
          this.setLine(this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor), this.cursor - 1);
        }
        return;
      case "\x1b[3~": // Delete
        return this.setLine(this.line.slice(0, this.cursor) + this.line.slice(this.cursor + 1), this.cursor);
      case "\x1b[D":
        return this.moveTo(this.cursor - 1);
      case "\x1b[C":
        return this.moveTo(this.cursor + 1);
      case "\x1b[H":
      case "\x01": // Ctrl+A
        return this.moveTo(0);
      case "\x1b[F":
      case "\x05": // Ctrl+E
        return this.moveTo(this.line.length);
      case "\x15": // Ctrl+U
        return this.setLine(this.line.slice(this.cursor), 0);
      case "\x1b[A":
        return this.recall(-1);
      case "\x1b[B":
        return this.recall(1);
      case "\x0c": // Ctrl+L
        return this.clear();
      case "\x03": // Ctrl+C
        this.moveTo(this.line.length);
        this.options.write("^C\r\n");
        return this.prompt();
      default:
        // Other control keys and escape sequences have no meaning here.
        if (data >= " " && data !== "\x7f" && !data.startsWith("\x1b")) this.insert(data);
    }
  }

  private insert(text: string) {
    if (!text) return;
    this.setLine(this.line.slice(0, this.cursor) + text + this.line.slice(this.cursor), this.cursor + text.length);
  }

  private moveTo(cursor: number) {
    this.setLine(this.line, cursor);
  }

  private recall(step: number) {
    const index = this.historyIndex + step;
    if (index < 0 || index > this.history.length) return;
    this.historyIndex = index;
    this.setLine(this.history[index] ?? "");
  }

  private setLine(line: string, cursor = line.length) {
    this.line = line;
    this.cursor = Math.max(0, Math.min(cursor, line.length));
    this.render();
  }

  private render() {
    const { prompt, styledPrompt, write, getColumns } = this.options;
    const columns = Math.max(1, getColumns());
    const up = this.cursorRow > 0 ? `\x1b[${this.cursorRow}A` : "";
    // The trailing space makes the terminal wrap when the text ends exactly at the last column.
    write(`${up}\r\x1b[J${styledPrompt}${this.line} `);

    const endRow = Math.floor((prompt.length + this.line.length) / columns);
    const position = prompt.length + this.cursor;
    const row = Math.floor(position / columns);
    const column = position % columns;
    write(`${endRow > row ? `\x1b[${endRow - row}A` : ""}\r${column > 0 ? `\x1b[${column}C` : ""}`);
    this.cursorRow = row;
  }

  private async submit() {
    const command = this.line.trim();
    this.moveTo(this.line.length);
    this.options.write("\r\n");
    if (command === "clear") {
      this.options.write(CLEAR_SCREEN);
    } else if (command) {
      if (this.history.at(-1) !== command) this.history.push(command);
      this.busy = true;
      try {
        await this.options.onSubmit(command);
      } finally {
        this.busy = false;
      }
    }
    this.historyIndex = this.history.length;
    this.prompt();
  }
}
