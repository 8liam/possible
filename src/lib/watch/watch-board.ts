import { LiveText, el } from '../../utils/dom.js';
import type { Result, Try } from '../search/search.types.js';
import { ProgressChart } from './progress-chart.js';
import { COLORS, ENDINGS, FEED_LENGTH, IDEAS, LAYERS, NOT_FASTER, PACES, TEXT, THEN } from './watch.config.js';
import type { Layer, Pace } from './watch.types.js';

export interface BoardHandlers {
  readonly onPace: (pace: Pace) => void;
  readonly onLayer: (layer: Layer, isOn: boolean) => void;
  readonly onSave: () => void;
}

/** How a try ended, in words. */
export function endingOf({ ending, failure, idea }: Try): string {
  if (ending === 'reached') return ENDINGS.reached;
  if (failure !== null) return ending === 'further' ? `${THEN} ${failure}` : failure;
  return idea === 'tuned' ? NOT_FASTER : ENDINGS[ending];
}

function css([red, green, blue]: readonly [number, number, number]): string {
  return `rgb(${[red, green, blue].map((part) => Math.round(part * 255)).join(' ')})`;
}

/** The numbers and words next to the picture. */
export class WatchBoard {
  readonly root: HTMLElement;
  readonly chart = new ProgressChart();
  private readonly status = new LiveText('');
  private readonly note = el('p', 'note', TEXT.help);
  private readonly tries = new LiveText('');
  private readonly places = new LiveText('');
  private readonly why = new LiveText('');
  private readonly feed = el('ul', 'feed');
  private readonly paces: ReadonlyMap<Pace, HTMLButtonElement>;
  private isFound = false;

  constructor(title: string, pace: Pace, { onPace, onLayer, onSave }: BoardHandlers) {
    this.paces = new Map(
      (['one', 'slow', 'fast', 'best'] as const).map((id) => {
        const button = el('button', '', PACES[id].title);
        button.type = 'button';
        button.addEventListener('click', () => {
          this.showPace(id);
          onPace(id);
        });
        return [id, button] as const;
      }),
    );
    const layers = LAYERS.map(({ id, title: name, color, isOn }) => {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = isOn;
      box.addEventListener('change', () => onLayer(id, box.checked));
      const swatch = el('i');
      swatch.style.background = css(COLORS[color]);
      return el('label', '', box, swatch, name);
    });
    const save = el('button', 'save', TEXT.save);
    save.type = 'button';
    save.addEventListener('click', onSave);
    this.root = el(
      'aside',
      'possible-board',
      el('h1', '', title),
      el('p', 'status', this.status.node),
      this.note,
      el('div', 'paces', ...this.paces.values()),
      el('p', 'numbers', this.tries.node, this.places.node),
      this.chart.root,
      el('p', 'why', this.why.node),
      this.feed,
      el('div', 'layers', ...layers),
      save,
    );
    this.showPace(pace);
    this.status.set(TEXT.looking);
    this.chart.measure(TEXT.closest, '');
  }

  /** The numbers after some tries, from the last one. */
  show(last: Try, failures: Readonly<Record<string, number>>, isOne: boolean): void {
    this.tries.set(`${last.number.toLocaleString('en')} tries${isOne ? `, ${TEXT.oneNote}` : ''}`);
    this.places.set(`${last.places.toLocaleString('en')} places reached`);
    this.why.set(
      Object.entries(failures)
        .toSorted(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([failure, count]) => `${Math.round((100 * count) / last.number)}% ${failure}`)
        .join(', '),
    );
    if (!this.isFound) this.chart.add(last.number, last.closest);
  }

  found({ number, best }: Try): void {
    if (best === null) return;
    if (!this.isFound) {
      this.isFound = true;
      this.status.set(TEXT.tuning);
      this.chart.measure(TEXT.seconds, ' s');
    }
    this.chart.add(number, best.seconds);
    this.push(`${best.seconds.toFixed(2)} s, try ${number.toLocaleString('en')}`, true);
  }

  tuned(tries: number, seconds: number): void {
    this.chart.add(tries, seconds);
  }

  finish({ found, tries, run }: Result): void {
    this.status.set(found ? `${TEXT.done}, in ${run.seconds.toFixed(2)} s` : `${TEXT.notFound} in ${tries.toLocaleString('en')} tries`);
    if (!found) this.note.textContent = TEXT.notFoundNote;
  }

  say(report: Try): void {
    this.push(`${IDEAS[report.idea]}: ${endingOf(report)}`, report.ending === 'reached' || report.ending === 'further');
  }

  showPace(pace: Pace): void {
    for (const [id, button] of this.paces) button.ariaPressed = `${id === pace}`;
  }

  private push(text: string, isGood: boolean): void {
    this.feed.append(el('li', isGood ? 'good' : '', text));
    while (this.feed.children.length > FEED_LENGTH) this.feed.firstChild?.remove();
  }
}
