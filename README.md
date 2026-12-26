# possible

Is this jump possible? Give `possible` your game and a goal. It plays thousands of tries, shows you each one while it learns, and ends with the fastest run it found.

![Tries in red and blue run into pits and spikes until one gets through, then the best run plays](docs/possible.gif)

Use it to check that a level can be finished, to find the shortcut you did not plan, or to make a bot that knows the way.

## Install

It is not on npm yet. From GitHub:

```sh
npm install github:8liam/possible
npm install three   # only for the viewer
```

## Connect a game

The search saves a moment, tries something, and goes back to that moment. So it needs a game that you can save, load and step from JavaScript.

```js
import { button, choice, search } from '@unsurf/possible';

let player = { x: 0, y: 0, speedY: 0 };

const game = {
  rate: 60,
  controls: { move: choice(-1, 0, 1), jump: button() },
  save: () => ({ ...player }),
  load: (saved) => { player = { ...saved }; },
  step: ({ move, jump }) => { /* one tick of your game */ },
  position: () => [player.x, player.y],
  failure: () => (player.y < -10 ? 'fell' : null),
};

const { found, run, tries } = search({ game, goal: { at: [120, 4], within: 1 } });
```

`run.moves` holds the controls and how many ticks to hold each of them. `replay` plays them again, and `run.path` has the position after every tick.

| Part of the game | What it is |
|---|---|
| `rate` | Ticks in a second |
| `controls` | What the player can do: `button()`, `choice(...)` or `range(min, max)` for a stick or a mouse |
| `save()` and `load(saved)` | Everything that decides what happens next, speed and cooldowns included. Return a copy |
| `step(input)` | One tick with these controls held |
| `position()` | `[x, y]` or `[x, y, z]` |
| `failure()` | Optional. A few words that end the try, or `null` |
| `details()` | Optional. Numbers that tell two moments in one place apart, like speed. A difference of 1 should matter |

Before it starts, `possible` plays the same controls twice. If they lead to different places it stops with an error, because no run would work again.

## Set the goal

A goal is a round area or a box. `when` makes it count only at the right time.

```js
{ at: [120, 4], within: 1 }
{ min: [118, 0], max: [122, 8], when: () => player.isOnGround }
```

For a long way, add points to go through. The search takes them in order.

```js
search({ game, goal, through: [{ at: [40, 6], within: 2 }, { at: [80, 0], within: 2 }] });
```

## Watch it learn

```js
import { watch } from '@unsurf/possible/watch';
import '@unsurf/possible/watch.css';

const watching = watch(document.querySelector('main'), { game, goal }, {
  title: 'Level 3',
  boxes: [{ min: [0, -2, -2], max: [40, 0, 2] }],
});
```

The element needs a size and `position: relative`. `boxes` draws your level. Set `up` to `'z'` or `'-y'` if your game does not have y pointing up. Call `watching.stop()` to end it.

Red tries failed and blue ones reached new ground. You can watch single tries in real time or let it run fast. Two more layers show every place it reached and every failure. "Save data" writes all of it to `possible.json`: the best run, the progress, the places with the time it took to get there, and where each try failed.

## Options

| Option | Default | What it does |
|---|---|---|
| `tries` | 50,000 | Gives up after this many |
| `tune` | 4,000 | Tries to spend on making a found run faster |
| `seed` | 1 | The same seed gives the same search |
| `hold` | `[0.05, 0.6]` | Shortest and longest time to hold controls, in seconds |
| `longest` | 1.5 | Longest try, in seconds, from the moment it goes on from |
| `cell` | a 40th of the way | Two moments closer than this are the same place |

## How it works

It keeps the fastest way to every place it has been, picks one of those moments, and goes on from there. New ideas are random, repeated from something that worked elsewhere, or changes to the run that came closest. Once a run reaches the goal, small changes make it faster. The first half is close to [Go-Explore](https://arxiv.org/abs/1901.10995). There is no neural network and nothing to train beforehand.

## Limits

- "Not found" is not "impossible". Luck matters: with some seeds the 230 unit jump in the examples is not found in 60,000 tries. Try another seed, more tries, or a point to go through.
- The best run is the fastest one it found. There may be a faster one.
- The game has to repeat itself exactly. Random numbers must be part of what you save.
- It cannot play a closed game like a live Counter-Strike server, where nobody can save and load the moment.
- Speed depends on your `save`, `load` and `step`.

## Examples

```sh
git clone https://github.com/8liam/possible && cd possible
npm install
npm run dev
```

[`examples/blocks`](examples/blocks) is a small platform game with pits and spikes. [`examples/long-jump`](examples/long-jump) is a Counter-Strike jump built on [`@unsurf/cs-movement`](https://github.com/unsurf/cs-movement), with gaps of 180, 210 and 230 units, and one of 300 that it does not get over.

## Licence

[MIT](LICENSE). The long jump example uses `@unsurf/cs-movement`, which has its own licence and notice. It is a development dependency and not part of this package.
