import { el } from '../../utils/dom.js';
import { CHART } from './watch.config.js';

const SVG = 'http://www.w3.org/2000/svg';

function shape<K extends keyof SVGElementTagNameMap>(tag: K, className: string): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  node.setAttribute('class', className);
  return node;
}

interface Step {
  readonly tries: number;
  readonly value: number;
}

/** One number that goes down in steps while the tries go up. */
export class ProgressChart {
  readonly root: HTMLElement;
  private readonly title = el('span');
  private readonly value = el('b');
  private readonly plot = shape('svg', 'plot');
  private readonly line = shape('path', 'line');
  private readonly cross = shape('line', 'cross');
  private readonly tip = el('span', 'tip');
  private steps: Step[] = [];
  private tries = 1;
  private unit = '';

  constructor() {
    const { width, height } = CHART;
    this.plot.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.plot.setAttribute('preserveAspectRatio', 'none');
    this.plot.append(this.line, this.cross);
    this.cross.setAttribute('y1', '0');
    this.cross.setAttribute('y2', `${height}`);
    this.tip.hidden = true;
    this.cross.style.display = 'none';
    this.root = el('figure', 'chart', el('figcaption', '', this.title, this.value), this.plot, this.tip);
    this.plot.addEventListener('pointermove', (event) => this.point(event));
    this.plot.addEventListener('pointerleave', () => {
      this.tip.hidden = true;
      this.cross.style.display = 'none';
    });
  }

  /** Starts over with something else to measure. */
  measure(title: string, unit: string): void {
    this.title.textContent = title;
    this.unit = unit;
    this.steps = [];
    this.value.textContent = '';
  }

  add(tries: number, value: number): void {
    this.tries = Math.max(tries, 1);
    const last = this.steps.at(-1);
    if (last === undefined || value < last.value) {
      this.steps.push({ tries, value });
      this.value.textContent = this.format(value);
    }
    // Every second one goes when there are too many. The shape stays.
    if (this.steps.length > CHART.most) this.steps = this.steps.filter((_, index) => index % 2 === 0 || index === this.steps.length - 1);
    this.draw();
  }

  get history(): readonly Step[] {
    return this.steps;
  }

  private format(value: number): string {
    return `${value.toFixed(2)}${this.unit}`;
  }

  private draw(): void {
    const { width, height, pad } = CHART;
    const first = this.steps[0];
    if (first === undefined) return;
    const lowest = this.steps.at(-1)?.value ?? first.value;
    const span = Math.max(1e-9, first.value - lowest);
    const begun = first.tries;
    const x = (tries: number): number => ((tries - begun) / Math.max(1, this.tries - begun)) * width;
    const y = (value: number): number => pad + (1 - (value - lowest) / span) * (height - 2 * pad);
    const [, ...rest] = this.steps;
    const path = rest.map(({ tries, value }) => `H${x(tries).toFixed(1)}V${y(value).toFixed(1)}`).join('');
    this.line.setAttribute('d', `M0 ${y(first.value).toFixed(1)}${path}H${width}`);
  }

  private point({ clientX }: PointerEvent): void {
    const { left, width } = this.plot.getBoundingClientRect();
    const first = this.steps[0];
    if (first === undefined || width === 0) return;
    const part = Math.min(1, Math.max(0, (clientX - left) / width));
    const tries = first.tries + part * (this.tries - first.tries);
    const step = this.steps.findLast((candidate) => candidate.tries <= tries) ?? first;
    const at = `${part * CHART.width}`;
    this.cross.setAttribute('x1', at);
    this.cross.setAttribute('x2', at);
    this.cross.style.display = '';
    this.tip.textContent = `${this.format(step.value)} after ${Math.round(tries).toLocaleString('en')} tries`;
    this.tip.hidden = false;
    this.tip.style.left = `${part * 100}%`;
    this.tip.style.translate = `${-part * 100}% 0`;
  }
}
