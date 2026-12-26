import type { Report, RunView, Skip, Watched } from '../report/report.types.ts';
import { clock, count, percent, plural, runTime, shortCount, works, worksExactly } from './format.ts';
import { mechanicRows } from './moves-view.ts';
import { LINES, TEXT } from './terminal.config.ts';
import { clean, table } from './text.ts';

const SEPARATOR = ', ';

function skipKey(skip: Skip): string {
  return `${skip.from} ${skip.to}`;
}

/** Finds out what is new since the last look, and says it in one line each. */
class News {
  #best = Infinity;
  readonly #skips = new Set<string>();
  #told = 0;

  lines(report: Report): string[] {
    const lines = [...this.#faster(report), ...this.#newSkips(report)];
    if (lines.length > 0) this.#told = report.elapsed;
    else if (report.elapsed - this.#told >= LINES.secondsBetween) {
      this.#told = report.elapsed;
      lines.push(standing(report));
    }
    return lines.map((line) => clean(`${clock(report.elapsed)}  ${line}`));
  }

  #faster({ best, tries }: Report): string[] {
    if (!best || best.seconds >= this.#best) return [];
    this.#best = best.seconds;
    return [`best run ${runTime(best.seconds)} after ${plural(tries, 'try', 'tries')}`];
  }

  #newSkips({ skips }: Report): string[] {
    const fresh = skips.filter((skip) => !this.#skips.has(skipKey(skip)));
    for (const skip of fresh) this.#skips.add(skipKey(skip));
    const lines = fresh.slice(0, LINES.mostSkips).map((skip) => `new skip: ${skip.fromName} to ${skip.toName}, saves ${runTime(skip.saves)}`);
    const more = fresh.length - lines.length;
    return more > 0 ? [...lines, `and ${plural(more, 'more new skip')}`] : lines;
  }
}

function standing({ best, progress, tries, triesPerSecond }: Report): string {
  const result = best ? `best run ${runTime(best.seconds)}` : `${percent(progress)} of the way to the goal`;
  return `${count(tries)} tries, ${shortCount(triesPerSecond)} a second, ${result}`;
}

/** What was found, for people. One text without a line break at the end. */
export function summary(report: Report): string {
  const { best, person, skips, mechanics, warnings } = report;
  const effort = `${count(report.tries)} tries in ${clock(report.elapsed)}, seed ${report.seed}`;
  const parts = [
    clean(best ? `Best run of ${report.name}: ${runTime(best.seconds)}, ${count(best.ticks)} ticks (${effort})` : `${report.name}: ${TEXT.noRun} ${percent(report.progress)} of the way (${effort})`),
    ...(best && person ? [organicLine(best)] : []),
    skips.length === 0 ? TEXT.noSkipsAtAll : [plural(skips.length, 'skip'), ...skipRows(skips)].join('\n'),
  ];
  if (mechanics.length > 0) parts.push(['Learned in this game', ...mechanicRows(report)].join('\n'));
  if (warnings.length > 0) parts.push(['Warnings', ...warnings.map(clean)].join('\n'));
  return parts.join('\n\n');
}

function organicLine({ isOrganic, works: part, exact }: RunView): string {
  if (!isOrganic) return `Organic: no, it ${TEXT.brokenLimits}.`;
  const single = exact.length === 0 ? '' : ` ${plural(exact.length, 'change')} of the controls only ${exact.length === 1 ? 'works' : 'work'} on one exact tick.`;
  return `Organic: ${TEXT.withinLimits}. With small mistakes in timing and aim it works: ${works(part)}.${single}`;
}

function skipRows(skips: readonly Skip[]): string[] {
  return table(
    [{ title: 'from' }, { title: 'to' }, { title: 'saves', isNumber: true }, { title: 'works', isNumber: true }, { title: 'leaves out' }, { title: 'looks like a bug' }],
    skips.map((skip) => [skip.fromName, skip.toName, runTime(skip.saves), worksExactly(skip.works, skip.exact), skip.leavesOut.join(SEPARATOR), skip.marks.join(SEPARATOR)]),
  );
}

/**
 * Follows a search in plain lines, for output that is not a terminal. `write`
 * gets whole lines, each with its line break.
 */
export async function printLines(watched: Watched, write: (text: string) => void): Promise<void> {
  const news = new News();
  const tell = (): void => {
    for (const line of news.lines(watched.report())) write(`${line}\n`);
  };
  const timer = setInterval(tell, LINES.pollMs);
  try {
    await watched.ended;
  } finally {
    clearInterval(timer);
  }
  tell();
  write(`\n${summary(watched.report())}\n`);
}
