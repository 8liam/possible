#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { usualWorkers } from '../lib/crew/crew.ts';
import type { Report, Watched } from '../lib/report/report.types.ts';
import { Session } from '../lib/session/session.ts';
import { fileFor, readSaved } from '../lib/session/saved-file.ts';
import { printLines, summary } from '../lib/terminal/lines.ts';
import { showInTerminal } from '../lib/terminal/terminal.ts';
import { HELP, SHOW, UNWATCHED } from './cli.config.ts';
import { readLimits } from './read-limits.ts';

const OPTIONS = {
  seconds: { type: 'string' },
  workers: { type: 'string' },
  seed: { type: 'string' },
  safest: { type: 'boolean', default: false },
  organic: { type: 'boolean', default: false },
  limits: { type: 'string' },
  fresh: { type: 'boolean', default: false },
  out: { type: 'string' },
  plain: { type: 'boolean', default: false },
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
} as const;

const print = (text: string): void => {
  process.stdout.write(text);
};

function numberFrom(name: string, text: string | undefined, isWhole: boolean): number | undefined {
  if (text === undefined) return undefined;
  const value = Number(text);
  if (!(value > 0) || (isWhole && !Number.isInteger(value))) throw new Error(`--${name} needs a ${isWhole ? 'whole ' : ''}number above 0, not "${text}".`);
  return value;
}

function asWatched(report: Report): Watched {
  return { report: () => report, trails: () => [], ended: Promise.resolve(), stop: () => {} };
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: OPTIONS });
  const [first, second] = positionals;
  if (values.help || first === undefined || (first === SHOW && second === undefined)) {
    print(HELP);
    process.exitCode = values.help ? 0 : 1;
    return;
  }
  const isWatched = process.stdout.isTTY && process.stdin.isTTY && !values.plain && !values.json;
  if (first === SHOW && second !== undefined) {
    const { report } = await readSaved(second);
    if (values.json) print(`${JSON.stringify(report)}\n`);
    else if (isWatched) await showInTerminal(asWatched(report));
    else print(summary(report));
    return;
  }
  const workers = numberFrom('workers', values.workers, true) ?? usualWorkers();
  const seconds = numberFrom('seconds', values.seconds, false) ?? (isWatched ? undefined : UNWATCHED);
  const seed = numberFrom('seed', values.seed, true);
  const isOrganic = values.organic || values.limits !== undefined;
  // A run that no person can play is no good place to go on from.
  const file = values.out ?? fileFor(first, isOrganic);
  const session = await Session.open(first, {
    workers, file, isFresh: values.fresh, ...(values.safest ? { prefer: 'safest' as const } : {}),
    organic: values.limits === undefined ? values.organic : await readLimits(values.limits),
    ...(seconds === undefined ? {} : { seconds }),
    ...(seed === undefined ? {} : { seed }),
  });
  if (values.json) {
    await session.ended;
    print(`${JSON.stringify(session.report())}\n`);
  } else if (isWatched) {
    await showInTerminal(session, { canStop: true });
    session.stop();
    await session.ended;
    print(summary(session.report()));
  } else await printLines(session, print);
  if (!values.json) print(`Kept in ${file}. Look at it again with: possible show ${file}\n`);
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
