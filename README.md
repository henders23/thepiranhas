# The Piranhas

A turn-based strategy game in the browser. You run a small crew of rebels from a stolen ship, the *Redbelly*, hidden in the debris around an occupied planet called Ostra. Fight small squad missions, build up rebel cells in eighteen regions, and start a planet-wide rising before the Concord finishes the Lattice, the surveillance network that will find you.

One piranha is nothing. A swarm strips a giant.

## Play it

```bash
npm install
```

```bash
npm run dev
```

It's made for a desktop browser with a mouse and keyboard, and needs WebGL 2. The war saves in your browser at the start of every job and every change you make on the ship. A mission in progress isn't saved.

## Work on it

| Command | What it does |
| --- | --- |
| `npm test` | Rules tests, including a bot that plays every mission |
| `npm run build` | Type check and production build into `dist/` |
| `node --experimental-strip-types tests/balance.ts heist prison` | How often a middling player wins those missions, at each threat |
| `node --experimental-strip-types tests/war.ts 1 2 3` | Plays whole wars with those seeds |
| `npm run planet` | Makes the planet again, after a change to `scripts/planet.mjs` |

- `src/rules/` is the game itself, with no drawing in it: `tactics.ts` for missions, `campaign.ts` for the war.
- `src/engine/` is how everybody moves and shoots, and the lighting. It started as the code from Rangers. The people and machines are made in Blender by `scripts/robots`.
- `src/view/` is the mission and ship scenes. `src/map/` is the globe. `src/ui/` is everything you click.

The plan, and what's left to do, is in [docs/design.md](docs/design.md). Where everything came from is in [NOTICES.md](NOTICES.md).
