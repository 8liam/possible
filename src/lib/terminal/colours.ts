import { ESC, PAINTS, TONES } from './terminal.config.ts';
import type { ColourMode, Paint } from './terminal.types.ts';

const FULL = /truecolor|24bit/iu;

export function colourMode(env: Readonly<Record<string, string | undefined>>): ColourMode {
  if (env['NO_COLOR']) return 'none';
  return FULL.test(env['COLORTERM'] ?? '') ? 'full' : 'indexed';
}

function code(paint: Paint, mode: ColourMode): string {
  const parts = ['0'];
  if (paint.isBold) parts.push('1');
  if (paint.isReversed) parts.push('7');
  if (mode === 'full' && paint.rgb) parts.push('38;2', ...paint.rgb.map(String));
  if (mode === 'indexed' && paint.index !== undefined) parts.push('38;5', String(paint.index));
  return `${ESC}[${parts.join(';')}m`;
}

/** The code that starts each tone, in the order of TONES. */
export function toneCodes(mode: ColourMode): readonly string[] {
  return TONES.map((tone) => code(PAINTS[tone], mode));
}
