/** Creates an element with a class and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  node.append(...children);
  return node;
}

/** Text that is written every frame but touches the page only when it changes. */
export class LiveText {
  readonly node: HTMLElement;
  private shown = '';

  constructor(className: string) {
    this.node = el('span', className);
  }

  set(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    this.node.textContent = text;
  }
}

