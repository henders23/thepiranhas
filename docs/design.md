# The Piranhas: how the game works

## The idea

The Concord runs the planet Ostra. You have five people and a ship nobody's looking at. You can't beat an army, so you make it fight everywhere at once.

Three things set it apart from XCOM 2:

1. **Cells act on their own.** You don't own territory. You train people, tell them how to behave, and live with what they do.
2. **Missions change the empire for good.** Blow up a works and the Lattice slows. Kill a governor and their bonus goes. The Concord also learns from how you fight.
3. **You're always at risk.** Every loud job raises your signature, and at 100 they board the ship.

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

## The story

Scenes and story jobs are in `src/rules/story.ts`, and every name on the planet is in `src/rules/world.ts`. The war opens with the dock strike (which can be skipped). Then three story jobs turn up once you've done enough: a shipping list, the works where the player learns the Lattice is made of living minds, and the ward where prisoners are next. A job you fail or ignore comes back. Scenes change with who's still alive.

Some dilemmas come back weeks later because of what you chose.

## The lab

Twenty techs in five branches, one for each group you learn from. All but the Dockyard are split: the deeper half opens when you win a convoy (Concord), carry a mind out of a works (Synth), run from or survive a boarding (Krell), or have three cells at 6 loyalty (Movement). Five more come later, because they need ship combat or the ending: Cutting gear, Point guns, Listening in, Ghost echo and Wake-up call.

## The war

- **Regions** have grip, unrest, a garrison of 1 to 5, and facilities: works, black sites, towers and barracks.
- **Cells** have strength, secrecy and loyalty, and four stances: lie low, recruit, sabotage, rise up. One of your veterans can leave the ship for good to lead one.
- **Governors.** Four, each with a bonus, until you kill them.
- **Winning.** Five regions need a cell at 5 strength and unrest at 60. Then you give the word, every ready region rises, and you take the core. More regions rising makes the core easier.
- **Losing.** The Lattice reaches 100, the hull reaches 0, or there's nobody left.

## What came from where

| From | What |
| --- | --- |
| Rangers | Soldiers, animation, gunfire, blood, deck kit and lighting, portraits, music and sound. Line of sight, cover and enemy judgement in the rules |
| Rangers, older version | The previous Kestrel, now the *Redbelly* |
| The War Atlas | The globe, the relief, region and frontier drawing, and the script that builds regions |
| New here | Stealth, swarm, graze, carrying the wounded, all ten maps, the campaign, cells, governors, the ship's rooms, research and all the screens |

## Balance so far

A simple bot plays missions and whole wars. It wins nearly every light mission and few of the hardest. Its wars on the harder setting run from about 20 to 40 weeks and usually end in defeat. That measures the bot as much as the game: nobody has playtested it yet.

## Next

1. Play it, and tune threat, income and the Lattice clock.
2. Ship combat, about five minutes a fight, when a patrol finds you.
3. The hulk, Prize crew, Walk them out and Cut the Quiet, and second maps for heist, convoy and sabotage.
4. The Quiet, the last supper, governors in the finale, and the better ending, which has to be earned.
5. Crew stories for the five starters.
