import { CODES } from './terminal.config.ts';

const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

export interface OpenTerminal {
  write(codes: string): void;
  /** Gives the terminal back as it was. */
  close(): void;
}

export interface TerminalEvents {
  readonly onInput: (input: string) => void;
  readonly onResize: () => void;
}

/** Full screen with raw keys. However the program ends, the terminal is given back. */
export function openTerminal({ onInput, onResize }: TerminalEvents): OpenTerminal {
  const { stdin, stdout } = process;
  let isOpen = true;

  const restore = (): void => {
    if (!isOpen) return;
    isOpen = false;
    if (stdin.isTTY) stdin.setRawMode(false);
    stdout.write(CODES.leave);
  };
  const onData = (data: Buffer | string): void => {
    onInput(data.toString());
  };
  const onSignal = (signal: NodeJS.Signals): void => {
    close();
    // Without this listener, the signal does what it always does.
    process.kill(process.pid, signal);
  };
  const close = (): void => {
    restore();
    stdin.off('data', onData);
    stdin.pause();
    stdout.off('resize', onResize);
    process.off('exit', restore);
    process.off('uncaughtExceptionMonitor', restore);
    for (const signal of SIGNALS) process.off(signal, onSignal);
  };

  process.on('exit', restore);
  process.on('uncaughtExceptionMonitor', restore);
  for (const signal of SIGNALS) process.on(signal, onSignal);
  stdout.on('resize', onResize);
  if (stdin.isTTY) stdin.setRawMode(true);
  stdin.on('data', onData);
  stdin.resume();
  stdout.write(CODES.enter);

  return {
    write: (codes) => {
      if (isOpen && codes !== '') stdout.write(codes);
    },
    close,
  };
}
