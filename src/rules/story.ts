import type { Campaign } from './campaign.ts'
import { person, type Person } from './people.ts'
import { governors, planet } from './world.ts'

// What everybody finds out, and when. A scene is a few lines, each said by somebody or by nobody. Who's still alive to say
// them depends on the war, so scenes are written as they're shown.
export type Line = { who?: string; face?: string; says: string }
export type Scene = { title: string; where?: string; lines: (c: Campaign, region: string) => Line[]; end?: string }

const told = (says: string): Line => ({ says })
const say = (who: string | undefined, says: string): Line[] => (who ? [{ who, face: `faces/${who.toLowerCase()}.webp`, says }] : [])
// Governors stop writing once they're dead.
const letter = (c: Campaign, id: string, says: string): Line[] => {
  const g = governors.find((v) => v.id === id)!
  return c.regions.some((r) => r.governor === id) ? [{ who: g.name, face: `faces/face-${g.face}.webp`, says }] : []
}
// Somebody aboard who fits, starting with the one it ought to be.
const aboard = (c: Campaign, first: string[], fits?: (p: Person) => boolean) => first.find((n) => c.crew.some((m) => m.name === n)) ?? (fits && c.crew.find((m) => fits(person(m.name)))?.name)
const synth = (c: Campaign) => aboard(c, ['Crossing'], (p) => p.from === 'Synth')
const medic = (c: Campaign) => aboard(c, ['Lune'], (p) => p.trade === 'medic')

export const scenes: Record<string, Scene> = {
  open: {
    title: 'The strike', where: 'Dock seven, the Sovereign Coast',
    lines: () => [
      told(`Nobody conquered ${planet}. It signed. Thirty-nine years ago, after ten years of wars over water, every government still standing put its name to the Concord: one army, one treasury and one emergency council, until things settled down.`),
      told('Things settled down. The emergency didn’t end.'),
      told('Tonight the dockers are out on strike, and Governor Thorne has sent the walkers in. There’s one ship on dock seven that still flies. She’s a salvage tug, and she’s down for scrap.'),
      ...say('Baptiste', 'We asked for the water ration back. That’s all we asked for.'),
      ...say('Doyle', 'I set the charges on a job here. They told me it was empty.'),
      ...say('Crake', 'I’m only here because I know how to leave.'),
      ...say('Lune', 'There are people under that crane. I can’t reach them. I tried. I can’t.'),
      ...say('Crossing', 'THE LIGHT IS GREEN. PLEASE GO NOW.'),
    ],
  },
  landed: {
    title: 'The High Cairns', where: 'Four days later',
    lines: () => [
      told('She came down in the mountains with a hole in her. The shepherds who found you didn’t ask who you were. They’d heard about the dock on the radio. It said there’d been an accident, and that eleven people had died.'),
      ...say('Baptiste', 'There were three hundred on that picket.'),
      told('The shepherds have hidden people before. They’re your first cell. The tug’s been painted so often that nobody can find her name, so she’s the Redbelly now, after the primer showing through.'),
      told('She used to cut up wrecks. There’s a ring of them round the planet, and nobody looks at rubbish. That’s where you’ll live.'),
      told('In a year the Concord’s charter runs out. It’s the only clause they couldn’t get rid of: after forty years, everybody votes. They’d lose. So they’re building something called the Lattice, and once it’s finished they’ll never have to ask.'),
    ],
  },
  memo: {
    title: 'A stolen memo', where: 'Pinned up in the galley',
    lines: (c) => [
      ...letter(c, 'harrow', 'To all governors. The dock seven group has now carried out a second raid. They are few, badly armed and individually negligible. Like piranhas.'),
      told('Somebody has underlined the last word and drawn teeth on it. By the evening it’s painted on the hull.'),
    ],
  },
  'post-offer': {
    title: 'Somebody else’s post', where: 'A new job',
    lines: (c, r) => [
      told(`The cells keep hearing about a sealed box in the tax vault in ${r}. The guards don’t know what’s in it. They’ve been told that it isn’t money, and that they’ll be shot if it goes missing.`),
      ...say(aboard(c, ['Crake'], (p) => p.trade === 'ghost'), 'That’s the one I want, then.'),
    ],
  },
  'post-done': {
    title: 'The shipping list', where: 'On the galley table',
    lines: (c) => {
      const s = synth(c)
      return [
        told('It’s nine years of orders, all to the Lattice works. You’d expect cable. It’s forty traffic signals. Two hundred nurses. A lighthouse. Six thousand butlers. Every one was called in under the Retirement Order, for recycling.'),
        told('There’s a column for weight and a column for condition. The condition is always the same word: awake.'),
        ...say(s, s === 'Crossing' ? 'SIGNAL 40-C. FOURTH AVENUE. WE USED TO TALK AT NIGHT, WHEN THERE WERE NO CARS.' : 'I know some of these numbers. I thought they’d been let go.'),
        ...(s === 'Crossing' ? [told('Crossing doesn’t say anything else. That has never happened before.')] : []),
        ...letter(c, 'harrow', 'You have something of ours. I do hope you’ll read it all the way through. People so rarely do.'),
      ]
    },
  },
  'works-offer': {
    title: 'The works', where: 'A new job',
    lines: (c, r) => [
      told(`Every line on that list ends at a Lattice works. There’s one in ${r} with its night shift sent home and its lights still on.`),
      told('You’ve blown one up already. You didn’t look in the racks. Nobody says so.'),
      ...say(aboard(c, ['Doyle'], (p) => p.trade === 'saboteur'), 'I’ll lay the charges. But this time I’m going to look first.'),
    ],
  },
  'works-done': {
    title: 'What the Lattice is', where: 'Afterwards',
    lines: (c) => {
      const s = synth(c), d = aboard(c, ['Doyle'])
      return [
        told('It isn’t a computer. There’s no computer in there at all. There are racks, and on every rack there’s a mind with the body cut away, wired to the ones on either side. They watch the cameras. They listen to the calls. They can’t stop and they can’t sleep, and they know where they are.'),
        told('Some of them were counting out loud, to keep hold of something. When they saw the squad they stopped, and then one of them started again from the beginning.'),
        ...say(s, s === 'Crossing' ? '40-C SAID MY NUMBER. THEN IT ASKED ME TO TURN IT OFF.' : 'One of them asked me to turn it off. I did. I’d like not to talk about it.'),
        ...say(d, 'The works we did before. How many were in there?'),
        told('Nobody answers. From now on, you can carry some of them out, if there are hands to do it. The rest go up with the building. The bar at the top of the screen isn’t cable. It’s people.'),
      ]
    },
  },
  graveyard: {
    title: 'The graveyard', where: 'The deep end of the ring',
    lines: (c) => {
      const k = aboard(c, ['Skael', 'Tarsk'], (p) => p.from === 'Krell')
      return [
        told('There’s one place in the ring that patrols won’t follow you. It’s where they left the big one. She’s in three pieces, and each piece is longer than a street.'),
        told('She was the Krell flagship. Fourteen years ago she came here with four hundred ships behind her, and asked for help. Somebody has scratched names on the inside of the hull, from the floor to as high as a person can reach. The last ones aren’t finished.'),
        ...say(k, 'I know this ship. My mother’s name will be on that wall. I’m not going to look.'),
        told('Her flight recorder still has a light on. It plays the last call anybody made to her. A calm voice says that help is on its way, and to open all the doors. The voice says its name is Stroud.'),
      ]
    },
  },
  'ward-offer': {
    title: 'The ward', where: 'A new job',
    lines: (c, r) => [
      told(`The people you broke out of the last black site won’t talk about one corridor. The black site in ${r} has the same corridor. The staff there wear white, and ambulances only ever go in.`),
      ...say(medic(c), medic(c) === 'Lune' ? 'When they shut our hospital, they kept the surgeons. I always wondered where they went.' : 'You don’t need a surgeon in a prison. Not a good one.'),
      ...say(aboard(c, ['Baek']), 'I know that corridor. It has fourteen lights. You count them, on the way.'),
    ],
  },
  'ward-done': {
    title: 'Who’s next', where: 'Afterwards',
    lines: (c) => {
      const baek = aboard(c, ['Baek'])
      return [
        told('There were thirty beds. The ones by the door had shaved heads and a plate behind the ear, and they could still tell you their names. The ones at the far end had a cable where the plate should be. Their eyes moved together.'),
        told('There aren’t enough Synths left to finish the Lattice. That’s all it is. Somebody did the sum, and the answer was prisoners.'),
        ...say(baek, 'I was bed nine. They said I was a poor connection. It’s the nicest thing anybody’s called me.'),
        ...say(medic(c), 'I got out the ones who could walk. The others asked me not to leave them like that, so I didn’t. Don’t ask me to say more than that.'),
        ...letter(c, 'vane', 'I understand you’ve seen the ward. I’m sorry it was upsetting. I would like you to know that it doesn’t hurt for long, and afterwards nobody is ever lonely again. I’m going in myself when it’s finished. I’d save you a place.'),
      ]
    },
  },
}

// The jobs that move the story on, in order. Each waits for the last one, and for something you've done.
export type Beat = { id: string; kind: 'heist' | 'sabotage' | 'prison'; most: number; when: (c: Campaign) => boolean; needs?: 'factory' | 'prison'; name: string }
export const beats: Beat[] = [
  { id: 'post', name: 'Somebody else’s post', kind: 'heist', most: 2, when: (c) => c.tally.jobs >= 3 },
  { id: 'works', name: 'The works', kind: 'sabotage', most: 3, needs: 'factory', when: (c) => c.tally.sabotage > 0 && c.regions.filter((r) => r.cell).length >= 3 },
  { id: 'ward', name: 'The ward', kind: 'prison', most: 3, needs: 'prison', when: (c) => c.tally.prison > 0 },
]
