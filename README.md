# possible

Finds skips. Give it your game and a goal, and it plays thousands of tries a second in your terminal. It asks which places can be reached from which other places, also when the level never meant you to go that way, and ends with the fastest run and a list of every shortcut it found.

![A search in the terminal: the level with its best run and a skip, the numbers of the search, and a list of skips with the time each one saves](docs/possible.png)

Use it to check that a level can be finished, to find the shortcut you did not plan, or to get a bot that knows the way.

## Try it

You need Node 22.18 or newer. There is nothing to install for this one:

```sh
git clone https://github.com/8liam/possible && cd possible
npm run demo
```

The tower in this level is too high to jump on from the floor, so the way goes back over three crates and a bridge. After a few seconds you see a jump from the first crate straight to the tower. Press `2` to watch the run, `3` to look at the skips and `q` to quit.

## Use it on your game

It is not on npm yet. From GitHub:

```sh
npm install github:8liam/possible
npx possible my-game.js
```

The search saves a moment, tries something, and goes back to that moment. So it needs a game that you can save, load and step from JavaScript or TypeScript. This is a whole one:

```js
import { button, choice } from '@unsurf/possible';

// Your level and your physics. This one is a floor, two platforms and a pit.
const blocks = [
  { name: 'floor', from: 0, to: 10, top: 0 },
  { name: 'ledge', from: 13, to: 15, top: 2 },
  { name: 'end', from: 18, to: 24, top: 0 },
];
let player = { x: 1, y: 0, speedY: 0, on: 'floor' };

const game = {
  rate: 60,
  controls: { move: choice('left', 'none', 'right'), jump: button() },
  save: () => ({ ...player }),
  load: (saved) => { player = { ...saved }; },
  step: ({ move, jump }) => {
    if (jump && player.on !== null) player.speedY = 12;
    player.speedY -= 30 / 60;
    if (move !== 'none') player.x += (move === 'right' ? 8 : -8) / 60;
    const before = player.y;
    player.y += player.speedY / 60;
    const under = blocks.find(({ from, to, top }) => player.x >= from && player.x <= to && before >= top && player.y <= top);
    if (under) { player.y = under.top; player.speedY = 0; }
    player.on = under?.name ?? null;
  },
  position: () => [player.x, player.y],
  touching: () => player.on,
  failure: () => (player.y < -5 ? 'fell' : null),
};

export default {
  name: 'My level',
  game,
  goal: { min: [18, 0], max: [24, 1], when: () => player.on === 'end' },
  level: { boxes: blocks.map(({ from, to, top }) => ({ min: [from, top - 1], max: [to, top] })) },
};
```

The default export can also be a function that makes this object. Each thread loads the file for itself.

| Part of the game | What it is |
|---|---|
| `rate` | Ticks in a second |
| `controls` | What the player can do: `button()`, `choice(...)`, `range(min, max)` for a stick, `mouse({ most, degrees, count })` for a view that a mouse turns |
| `save()` and `load(saved)` | Everything that decides what happens next, speed and cooldowns included. A copy, and plain data |
| `step(input)` | One tick with these controls held |
| `position()` | `[x, y]` or `[x, y, z]` |
| `failure()` | Optional. A few words that end the try, or `null` |
| `touching()` | Optional, but give it if you can. The name of what the player stands on, or `null` in the air. These names are the places that skips go between. Without it, places are spots on a grid |
| `details()` | Optional. Numbers that tell two moments in one spot apart, like a key that was picked up. A difference of 1 should matter |
| `skills` | Optional. Things that the player can do and the search should not have to work out, see [below](#skills) |
| `nudge(random)` | Optional. Puts the player a little off, to measure how often a move works |

Next to `game` and `goal` you can give:

- `through`: areas that every run must pass, in this order. These are rules, and no skip gets around them.
- `hints`: points on a way that leads to the goal. A run may ignore them.
- `level`: boxes to draw. They are also used to mark skips that go through a wall or leave the map, because those may be bugs in the level.
- `name` and `person`, which is about `--organic` below.

A goal is a round area, `{ at: [120, 4], within: 1 }`, or a box, `{ min, max }`. With `when` it only counts at the right time.

Before it starts, `possible` plays the same controls twice. If they lead to different places it stops with an error, because no run would work again.

## Skills

Some games need a correction on every tick. To ride a slope in a surf map, the view has to follow the slope the whole time, and a search that holds controls for a while and then changes them hardly ever gets far. If you can write down how a player does such a thing, give it to the search as a skill:

```js
import { range, skill } from '@unsurf/possible';

const game = {
  // ...
  skills: {
    ride: skill({ height: range(0, 10) }, ({ height }) => {
      if (!player.isOnSlope) return null;
      return { forward: false, turn: (height - player.y) * 0.4 };
    }),
  },
};
```

The first part is what the search may choose, with the same kinds of controls. The function gives the controls for the next tick, and `null` when it is over or can not be done here. The search tries skills in any order, with any numbers, and mixes them with bare controls, so it still finds ways that you did not think of.

A skill may only look at the game as it is now and at its own numbers. If it has to remember something, put that into what `save()` returns.

The run that comes out has only controls in it. You can play it with `replay` in a game that has no skills. With `--organic` they go through the hand like everything else, and a hand can not change the sweep of the mouse on every tick.

## Options

| Option | What it does |
|---|---|
| `--seconds <n>` | Ends after this long. Without it, press `q` |
| `--workers <n>` | Threads to use |
| `--seed <n>` | Another seed is another search |
| `--safest` | Prefers runs that also work when the player is a little off |
| `--organic` | Only runs that a person could play |
| `--limits <file>` | What that person can do, as JSON. Turns `--organic` on |
| `--fresh` | Does not go on from the last search |
| `--out <file>` | Where to keep everything. Usually `.possible/<game>.json` |
| `--plain` | Plain lines, for logs |
| `--json` | Prints the whole report at the end |

What was found stays in a file. The next search of the same game goes on from there, and `possible show <file>` opens it again.

## Only what a person can do

A search has perfect fingers. It taps a key for a sixtieth of a second and turns the view by any angle at once. With `--organic` a hand stands between the search and the game: keys have a shortest press, the mouse speeds up, slows down and trembles, and each change of controls comes a little early or late. Whatever the search asks for, only what a hand can do reaches the game. The finished run is then checked once more, for the times of its keys and the speed of its mouse.

The report says how often the run still works with small mistakes in timing and aim. It also counts changes of the controls that only work on one exact tick, so you see them.

Sometimes only a run that nobody could play gets there. Then it says so, and names the input:

```sh
node src/cli/main.ts examples/low-ceiling.ts --organic
# Possible, but not for a person: jump held 0.033 s at 1.67 s (limit 0.056).
```

It only says that after it played at least 20 times as much as the slowest of three searches without limits needed for a first run. It is a strong hint and no proof.

Every limit is in [`person.config.ts`](src/lib/person/person.config.ts) with where its number comes from. Some are from published measurements and the others are marked as estimates. Change them with `--limits`, with `person` in the game file, or in the API:

```json
{ "press": 0.04, "pressesPerSecond": 10, "turnSpeed": 2000 }
```

Only a control made with `mouse` gets the rules of a mouse. `degrees` is how far one unit turns the view, `most` is the most units in a tick, and `count` is how many units one count of the mouse gives, if your game cares.

## From code

```js
import { replay, search } from '@unsurf/possible';

const { found, moves, seconds, verdict } = search(problem, { tries: 100_000, organic: true });
```

This searches in the thread that calls it, which is handy in a test: a change to a level that makes it impossible fails the build. `moves` has the input for each stretch of ticks, and `replay(problem, moves)` plays them in the game and returns whether they reach the goal. Other options are `seed`, `prefer: 'safest'`, `hold`, `longest` and `cell`.

## How it works

Every try answers more than one question. It may fail to reach the ledge above and still show the first way to the one below, so the search writes down every place that each try touches. That gives a map of places and of proven moves between them. The rest of the work goes three ways:

- Explore from moments that look promising or are hardly known, close to [Go-Explore](https://arxiv.org/abs/1901.10995).
- Try to link two places that have no proven move between them, first the pairs that would save the most time and were missed by the least. The closest misses are mixed and changed until one gets there.
- Make the best run faster, also by putting a new link into it and mending what comes after.

It also remembers what gained speed, height or distance, and tries those moves first in other places. The `Moves` tab shows them. There is no neural network and nothing to train beforehand.

## How fast it is

Each cell is the middle of 5 seeds, with 10 seconds for each search, on an Apple M6 that had other work to do at the same time. "First run" is when any run reached the goal, "best" is the time of the best run after 10 seconds.

| Level | 0.1, 1 thread: first run | best | Now, 1 thread: first run | best | Now, 4 threads: first run | best | Now, 4 threads, `--organic`: first run | best |
|---|---|---|---|---|---|---|---|---|
| `blocks` | 0.28 s | 8.12 s | 0.25 s | 8.12 s | 0.23 s | 8.05 s | 0.25 s | 8.50 s |
| `towers` | 0.23 s | 5.38 s | 0.32 s | 5.38 s | 0.27 s | 5.38 s | 0.31 s | 5.38 s |
| `tempting` | 0.23 s | 5.15 s | 0.24 s | 5.17 s | 0.15 s | 5.15 s | 0.18 s | 5.75 s |
| `long-course` | 0.75 s | 18.83 s | 1.19 s | 18.50 s | 0.43 s | 18.50 s | 0.47 s | 18.72 s |
| `long-jump` | 1 of 5 seeds | - | 1.58 s | 2.02 s | 1.37 s | 2.02 s | 1.01 s | 2.13 s |

On the short levels version 0.1 found its first run in fewer tries: 2,534 against 13,385 in `towers`. One thread now plays 4 to 9 times as many tries in the same time, which mostly makes up for it. What is new is the map of places, the skips, the long jump that 0.1 mostly missed, and less luck: the worst of 5 seeds in `long-course` went from 22.57 to 18.90 seconds.

Skills make the difference between something and nothing where a game needs them. This is [`surf`](examples/surf.ts), one thread and 10 seconds for each of 5 seeds:

| | Got to the end | First run, middle seed | Best run after 10 s, middle seed |
|---|---|---|---|
| Bare controls | 0 of 5 | - | - |
| With two skills | 5 of 5 | 5.40 s | 8.41 s |

They do not help everywhere. In a game with one button that a plain search plays well, a skill made it slower.

Measure it yourself with [`bench/compare.ts`](bench/compare.ts).

## Limits

- "Not found" is not "impossible". Try more time, another seed, or a hint.
- The best run is the fastest one it found. There may be a faster one.
- Long and hard courses are still hard. A course where every part needs many exact turns of a mouse can keep it stuck for many minutes.
- "Works 70% of the time" comes from 40 plays that each start a little off, or that are timed a little off with `--organic`. The inputs stay as planned and nobody corrects on the way, so a real player may do better.
- A skill that turns the view on every tick may be too much for `--organic`. The surf example finds no run with it in 8 seconds, with any of 3 seeds.
- The game has to repeat itself exactly. Random numbers must be part of what you save.
- It can not play a closed game like a live server, where nobody can save and load the moment.
- The speed depends on your `save`, `load` and `step`.

## Examples

Each one is a level you can search with `node src/cli/main.ts examples/<name>.ts`. All but the long jump and the surf ramps work without installing anything.

| Level | What it shows |
|---|---|
| [`towers`](examples/towers.ts) | A skip that leaves out three places |
| [`tempting`](examples/tempting.ts) | A jump that looks possible and is not |
| [`blocks`](examples/blocks.ts) | Pits and spikes |
| [`long-course`](examples/long-course.ts) | A longer way |
| [`low-ceiling`](examples/low-ceiling.ts) | Possible, but not for a person |
| [`long-jump`](examples/long-jump.ts) | A Counter-Strike jump over 230 units, in 3D and with a mouse. Needs `npm install` |
| [`surf`](examples/surf.ts) | Four ramps that take a correction on every tick, with skills for it. Needs `npm install` |

## Licence

[MIT](LICENSE). The package has no dependencies, so nothing else comes with it. The random numbers are Mulberry32 by Tommy Ettinger, which is in the public domain (CC0). The papers named in `person.config.ts` are cited for their figures only.

The long jump and surf examples are a special case. They run on `@unsurf/cs-movement`, which is not MIT: it has parts ported from Valve's code, and its [notice](https://github.com/unsurf/cs-movement/blob/main/NOTICE) says that there is no licence for those. This repository only imports it. It is installed when you work on `possible` itself, and it is not in the package.
