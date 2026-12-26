import { describe, expect, it } from 'vitest';
import makeBlocks from '../../../examples/blocks.ts';
import makeTempting from '../../../examples/tempting.ts';
import makeTowers from '../../../examples/towers.ts';
import { choice } from '../game/controls.ts';
import type { Controls, Problem } from '../game/game.types.ts';
import { Worker } from '../play/worker.ts';
import { replay } from '../game/replay.ts';
import { resultOf, search as searchIn } from './run.ts';
import { Search } from './search.ts';
import type { SearchOptions } from './search.ts';

function searchFor<C extends Controls>(problem: Problem<unknown, C>, ticks: number, options: SearchOptions = {}): Search<C> {
  const search = new Search(problem, options);
  const worker = new Worker(problem, search.setup);
  while (search.ticks < ticks) search.apply(worker.run(search.nextJob()));
  return search;
}

/** Crate 3 is a must, so the skip can not be on the best run. */
const makeRuled = () => ({ ...makeTowers(), through: [{ min: [2, 6.6], max: [4, 9] }] as const });

/** Lets it go on until the best run was measured. */
function worksOf(search: Search<ReturnType<typeof makeBlocks>['game']['controls']>): number {
  const worker = new Worker(makeBlocks(), search.setup);
  while (search.best !== null && search.best.works === null) search.apply(worker.run(search.nextJob()));
  return search.best?.works ?? 0;
}

const namesOf = (search: Pick<Search<Controls>, 'skips'>) => search.skips.map(({ edge }) => `${edge.from.name} > ${edge.to.name}`);

describe('Search', () => {
  it('finds the skip in the towers and what it leaves out', () => {
    const search = searchFor(makeTowers(), 3e6);
    const skip = search.skips.find(({ edge }) => edge.from.name === 'crate 1' && edge.to.name === 'tower 1');
    expect(skip?.leavesOut.map(({ name }) => name)).toEqual(expect.arrayContaining(['crate 2', 'crate 3', 'bridge']));
    expect(skip?.saves).toBeGreaterThan(search.rate);
    expect(skip?.edge.works).toBeGreaterThan(0);
  });

  it('does not claim the jump that nobody can make', () => {
    const search = searchFor(makeTempting(), 2e6);
    expect(search.best).not.toBeNull();
    expect(namesOf(search)).not.toContain('cliff > far cliff');
    const cliff = search.places.find(({ name }) => name === 'cliff');
    expect([...(cliff?.out.keys() ?? [])].map(({ name }) => name)).not.toContain('far cliff');
  });

  it('gives runs that work again in a new game', () => {
    const { found, moves } = resultOf(searchFor(makeBlocks(), 2e6));
    expect(found).toBe(true);
    expect(replay(makeBlocks(), moves)).toBe(true);
    expect(replay(makeBlocks(), moves.slice(0, -1))).toBe(false);
  });

  it('finds the same things for the same seed', () => {
    const [a, b, other] = [1, 1, 2].map((seed) => searchFor(makeTowers(), 1e6, { seed }));
    expect(b?.best?.plan).toEqual(a?.best?.plan);
    expect(b?.tries).toBe(a?.tries);
    expect(other?.tries).not.toBe(a?.tries);
  });

  it('keeps to the rules: a run goes through all areas in order', () => {
    const search = searchFor(makeRuled(), 6e6);
    const { found, moves, seconds } = resultOf(search);
    expect(found).toBe(true);
    expect(replay(makeRuled(), moves)).toBe(true);
    expect(search.best?.stops.map(({ place }) => place.name)).toContain('crate 3');
    expect(seconds).toBeGreaterThan(7);
  });

  it('does not take a platform called goal for the goal', () => {
    let x = 0;
    const game = {
      rate: 60,
      controls: { move: choice(-1, 0, 1) },
      save: () => x,
      load: (saved: number) => {
        x = saved;
      },
      step: ({ move }: { readonly move: number }) => {
        x += move * 0.1;
      },
      position: () => [x, 0] as const,
      touching: () => (x >= 5 ? 'goal' : 'floor'),
    };
    const problem = { game, goal: { min: [6, -1], max: [8, 1] }, through: [{ min: [-5, -1], max: [-4, 1] }] } as const;
    const { found, moves } = searchIn(problem, { tries: 3000 });
    expect(found).toBe(true);
    expect(replay(problem, moves)).toBe(true);
  });

  it('goes on from what another search kept', () => {
    const first = searchFor(makeTowers(), 1e6);
    const next = new Search(makeTowers());
    const worker = new Worker(makeTowers(), next.setup);
    next.recall(first.keepsakes());
    for (let count = 0; count < 10; count++) next.apply(worker.run(next.nextJob()));
    expect(next.best?.ticks).toBeLessThanOrEqual(first.best?.ticks ?? 0);
  });

  it('takes a run that works more often when it should be safe', () => {
    const [fast, safe] = (['fastest', 'safest'] as const).map((prefer) => worksOf(searchFor(makeBlocks(), 4e6, { prefer })));
    expect(safe).toBeGreaterThan(0.9);
    expect(safe).toBeGreaterThan(fast ?? 1);
  });
});
