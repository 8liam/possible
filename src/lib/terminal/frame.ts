import { clock } from './format.ts';
import { bodyOf, isTooSmall } from './layout.ts';
import { drawLive } from './live-view.ts';
import type { LevelCache } from './map.ts';
import { drawMoves } from './moves-view.ts';
import { drawRun } from './run-view.ts';
import { Pane, type Screen } from './screen.ts';
import { drawSkipsView } from './skips-view.ts';
import { HELP, LAYOUT, TABS, TEXT } from './terminal.config.ts';
import type { Scene, Segment } from './terminal.types.ts';
import { textWidth, truncate } from './text.ts';

/** One whole picture. */
export function drawFrame(screen: Screen, scene: Scene, cache: LevelCache): void {
  screen.clear();
  if (isTooSmall(screen)) {
    drawTooSmall(screen);
    return;
  }
  const { report } = scene;
  const [warning] = report.warnings;
  const body = bodyOf(screen, warning !== undefined);
  drawTitle(new Pane(screen, { x: 1, y: 0, width: screen.width - 2, height: 1 }), scene);
  switch (scene.state.tab) {
    case 'live': drawLive(screen, body, scene, cache); break;
    case 'run': drawRun(screen, body, scene, cache); break;
    case 'skips': drawSkipsView(screen, body, scene, cache); break;
    case 'moves': drawMoves(screen, body, scene); break;
  }
  if (warning !== undefined) {
    const more = report.warnings.length > 1 ? ` (${report.warnings.length - 1} more in ${TEXT.tabs.moves})` : '';
    const row = new Pane(screen, { x: 1, y: screen.height - 2, width: screen.width - 2, height: 1 });
    row.write(0, 0, truncate(warning, row.width - more.length) + more, 'warning');
  }
  drawKeys(new Pane(screen, { x: 1, y: screen.height - 1, width: screen.width - 2, height: 1 }), scene);
}

function drawTooSmall(screen: Screen): void {
  const { leastWidth, leastHeight } = LAYOUT;
  const text = `Needs ${leastWidth}x${leastHeight}, this is ${screen.width}x${screen.height}. q quits.`;
  new Pane(screen, { x: 0, y: 0, width: screen.width, height: 1 }).write(0, 0, text);
}

function drawTitle(pane: Pane, { report, state, isStopping }: Scene): void {
  const isSearching = report.phase === 'searching';
  const phase = isSearching ? (isStopping ? 'stopping' : 'searching') : 'done';
  const status = `${phase} ${clock(report.elapsed)}`;
  const tabs = TABS.flatMap((tab, at): Segment[] => [
    [' ', 'text'],
    [` ${at + 1} ${TEXT.tabs[tab]} `, tab === state.tab ? 'tab' : 'dim'],
  ]);
  const tabsWidth = tabs.reduce((sum, [text]) => sum + textWidth(text), 0);
  const organic = report.person === null ? '' : `  ${TEXT.organic}`;
  const room = pane.width - TEXT.app.length - organic.length - tabsWidth - status.length - 2 * LAYOUT.gap;
  const end = pane.line(0, [[TEXT.app, 'strong'], [organic, 'accent'], [`  ${truncate(report.name, room)}`, 'dim']]);
  pane.line(0, tabs, end + 1);
  pane.write(pane.width - status.length, 0, status, isSearching ? 'text' : 'good');
}

function drawKeys(pane: Pane, { report, state, canStop }: Scene): void {
  const keys: (readonly [string, string])[] = [['q', 'quit']];
  if (!report.level.isFlat && state.tab !== 'moves') keys.push(['v', 'turn']);
  keys.push(...HELP[state.tab]);
  if (canStop && report.phase === 'searching') keys.push(['s', 'stop']);
  let at = 0;
  for (const [key, what] of keys) {
    if (at + textWidth(`${key} ${what}`) > pane.width) return;
    at = pane.line(0, [[key, 'text'], [` ${what}`, 'dim']], at) + LAYOUT.gap;
  }
}
