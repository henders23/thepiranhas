# The Piranhas: how the game works

## The idea

The Concord runs the planet Ostra. You have five people and a ship nobody's looking at. You can't beat an army, so you make it fight everywhere at once.

Three things set it apart from XCOM 2:

1. **Cells act on their own.** You don't own territory. You train people, tell them how to behave, and live with what they do.
2. **Missions change the empire for good.** Blow up a works and the Lattice slows. Kill a governor and their bonus goes. The Concord also learns from how you fight.
3. **You're always at risk.** Every loud job raises your signature, and the brighter the ship, the likelier a patrol finds it.

## A week

1. Pick up to two jobs from the list on the globe.
2. Fight them.
3. Heal, recruit, research, build rooms, and give the cells their orders.
4. End the week. Cells act, the Lattice grows, reinforcements land, and sometimes something goes wrong at home.

## A mission

Squads of four to six on a 20 by 14 grid, with two actions each.

- **Hidden.** You start unseen. Red tiles show where guards are looking. Knives are silent. Guns, satchels and bodies raise the alarm, and then reinforcements come every couple of turns.
- **Swarm.** Every different fighter who has already attacked a target this turn adds 10 aim and 1 damage.
- **Graze.** A near miss does half damage.
- **Down isn't dead.** Fighters bleed for a few turns. A medic gets them up. Anybody can stop the bleeding and carry them out. Anybody left behind alive is taken, and can be rescued later.

| Mission | What it does to the war |
| --- | --- |
| Sabotage | Destroys a Lattice works |
| Heist | Supplies |
| Prison break | Recruits, and your own people back |
| Assassination | Removes a governor and their bonus |
| Convoy ambush | Supplies, and a weaker garrison |
| Hijack the signal | Unrest there and next door |
| Cell defence | Saves a cell they've found |
| Repel boarders | Saves the ship |
| The strike | The opening. Steals the ship |
| The Lattice core | Ends the war |

Trades: Saboteur (satchels), Ghost (harder to notice, can vanish), Gunner (pins people down), Slicer (takes over drones), Medic.

**Before you land.** Most jobs have a twist (night, an inspection, a storm, somebody's old friend on guard). Five intel scouts it, and finds a second way in. A cell at 3 strength opens a third. Getting in closer means a longer walk home, except through a cell's door.

**Something extra.** Every job but the opening and the core has an optional second goal: carry out Synth minds, the tax ledger or medical records, steal a sled, take a governor or officer alive, stay on the air, or catch an informer.

## The machines

Profiles are in `src/rules/units.ts`, what they do is in `src/rules/tactics.ts`, how they move is in `src/engine/robots.ts`. Their bodies are made in Blender by `scripts/robots`, and `src/engine/sculpt.ts` loads them. Each carries its mind in a lit jar. The Picket, Longarm, Rampart and Walker are shaped like people and share one set of bones, cut to each one's size.

| Machine | What it does |
| --- | --- |
| Tick | Runs at you and goes off. Goes off when it's shot, and sets off others |
| Picket | +5 aim for each other Picket close by |
| Hound | Runs you down and bites |
| Eye | Flies and spots |
| Longarm | Picks somebody, charges for a turn, then hardly ever misses. Break its line or pin it |
| Rampart | A moving shield for whatever's behind it |
| Mender | Mends machines, and gets one wreck back up. Drop it first |
| Walker | Armour stops 2 from every hit |
| Colossus | The core's guard. Marks ground, and missiles land there a turn later |

**Changing a robot's body.** The shapes are in `scripts/robots/people.py` and `machines.py`. With `pip install bpy pillow`, and a font as `font.ttf` in a work folder:

1. `node --experimental-transform-types scripts/robots/poses.mjs <work>/poses.json`
2. `python scripts/robots/build.py <work> picket --look` takes a quick picture. Without `--look` it paints and bakes, which takes a minute or two.
3. `node scripts/robots/thin.mjs <work>` packs it into `public/robots`.

**The people.** A person's a body, a head and a gun, made the same way and moved by one set of bones, fingers included (`src/engine/soldier.ts`). There's one body for each trade and each of the Concord's soldiers (`crew.py`), and a head for everybody who might join, made to match their portrait (`heads.py`). A new name in `src/rules/people.ts` needs a head there too, or they get the prisoner's.

Each gun in `guns.py` says how it's held: where each palm goes, which way the fingers point and how far each joint closes. The rifle's held under the barrel, the sniper's wrist and fore-end are wrapped, the pulse gun has a front handle, the cannon hangs at the hip from a top handle, and the pistol leaves a hand for the shield. `carries` in `soldier.ts` is where each one goes between shots. Fingers stay off the trigger until there's something to shoot.

To change one, in the same work folder: `python scripts/robots/crewbuild.py <work> medic --look` for a picture, the same without `--look` to bake it, then `node scripts/robots/thin.mjs <work> people` to pack it into `public/people`. A body takes about two minutes, a head ten seconds.

**Graphics.** People and machines drop to half their triangles or fewer on the board, and their pictures are at most 1,024 wide on medium and 512 on low. `src/view/quality.ts` has the steps from high to low. On auto it watches how long frames take and moves between them. No step changes a shader, so nothing stalls mid-fight.

## The story

Scenes and story jobs are in `src/rules/story.ts`, and every name on the planet is in `src/rules/world.ts`. The war opens with the dock strike (which can be skipped). Then three story jobs turn up once you've done enough: a shipping list, the works where the player learns the Lattice is made of living minds, and the ward where prisoners are next. A job you fail or ignore comes back. Scenes change with who's still alive.

Some dilemmas come back weeks later because of what you chose.

## The lab

Twenty-three techs in five branches, one for each group you learn from. All but the Dockyard are split: the deeper half opens when you win a convoy (Concord), carry a mind out of a works (Synth), run from or survive a boarding (Krell), or have three cells at 6 loyalty (Movement). Two more come later: Cutting gear, with the mission that boards a crippled ship, and Wake-up call, with the ending.

## Ship fights

The rules are in `src/rules/fight.ts`, the screen in `src/ui/fight.ts` and the view in `src/view/skirmish.ts`. Who finds you, and what it costs, is in the "Getting found" part of `src/rules/campaign.ts`.

- **Getting found.** From 40 signature there's a 15% chance a week of a picket, and from 70 a 35% chance of a hunter. Nobody comes within three weeks of the last one. At 100 a cutter comes, for certain. Stroud's cruiser comes up to twice. Killing Stroud halves the chances.
- **Before a fight** you can hide (every room shut for the week), run (the old price) or, with a picket, let it go (+25 signature).
- **A round.** You see their next move, share power between four stations, and everything happens at once. Nothing in a round is rolled, so the screen can show exactly how it'll turn out. Only their later moves are random.
- **Swarm.** Guns, a jam and a close pass at the same part of their ship do more together than apart.
- **Hits.** The first hit on a room puts it out and hurts whoever's in it. The rest go into the hull. At 2 hull they stop shooting and board, so a ship fight can't end the war by itself.
- **Boarding.** If clamps hold for a round, the fight goes on in the boarding mission. They come in only where the clamps are, and your people start at their stations.

`node --experimental-strip-types tests/fight.bot.ts` plays 25 of each fight, which is how the numbers were set.

## The war

- **Regions** have grip, unrest, a garrison of 1 to 5, and facilities: works, black sites, towers and barracks.
- **Cells** have strength, secrecy and loyalty, and four stances: lie low, recruit, sabotage, rise up. One of your veterans can leave the ship for good to lead one.
- **Governors.** Four, each with a bonus, until you kill them.
- **Winning.** Five regions need a cell at 5 strength and unrest at 60. Then you give the word, every ready region rises, and you take the core. More regions rising makes the core easier.
- **Losing.** The Lattice reaches 100, the hull reaches 0, or there's nobody left.

## What came from where

| From | What |
| --- | --- |
| Rangers | How soldiers move, gunfire, blood, deck kit and lighting, portraits, music and sound. Line of sight, cover and enemy judgement in the rules |
| Rangers, older version | The previous Kestrel, now the *Redbelly* |
| New here | Everybody's bodies, heads and guns, the machines, stealth, swarm, graze, carrying the wounded, all ten maps, the campaign, cells, governors, the ship's rooms, research, the planet Ostra and its map, and all the screens |

## Balance so far

A simple bot plays missions and whole wars. It wins nearly every light mission and few of the hardest. Its wars on the harder setting run from about 20 to 40 weeks and usually end in defeat. That measures the bot as much as the game: nobody has playtested it yet.

## Next

1. Play it, and tune threat, income and the Lattice clock.
2. The hulk, Prize crew, Walk them out and Cut the Quiet, and second maps for heist, convoy and sabotage.
3. The Quiet, the last supper, governors in the finale, and the better ending, which has to be earned.
4. Crew stories for the five starters.
