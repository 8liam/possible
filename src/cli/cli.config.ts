export const HELP = `Finds the fastest way through a game, and the skips on it.

  possible <game file>      search, and watch it
  possible show <file>      look at a search that was saved

  --seconds <n>   end after this long. Without it, press q
  --workers <n>   threads to use
  --seed <n>      another seed is another search (1)
  --safest        prefer runs that work more often
  --organic       only runs that a person could play
  --limits <file> JSON with what that person can do, see the README
  --fresh         do not go on from the last search
  --out <file>    where to keep everything (.possible/<game>.json)
  --plain         plain lines instead of the full screen
  --json          print everything as JSON at the end
  --help

A game file exports a game and a goal. See the README for how to connect one.
`;
/** Seconds of a search that nobody watches. */
export const UNWATCHED = 60;
export const SHOW = 'show';
