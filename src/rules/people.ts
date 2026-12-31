// Everybody who might join. The names and faces come from Rangers; who they are down here is new.
export type Trade = 'saboteur' | 'ghost' | 'gunner' | 'slicer' | 'medic'
export type Origin = 'Human' | 'Krell' | 'Synth'
export type Ability = 'blast' | 'slip' | 'suppress' | 'hack' | 'patch'

export const trades: Record<Trade, { name: string; does: string; gun: 'rifle' | 'sniper' | 'pulse' | 'cannon'; coat: number; hp: number; aim: number; power: number; speed: number; range: number; knife: number; ability: Ability; uses: number; cost: number }> = {
  saboteur: { name: 'Saboteur', does: 'Carries satchel charges and plants the big ones faster', gun: 'rifle', coat: 0x2f8f7c, hp: 8, aim: 68, power: 3, speed: 5, range: 12, knife: 5, ability: 'blast', uses: 2, cost: 45 },
  ghost: { name: 'Ghost', does: 'Hard to notice, deadly with a knife, and can vanish', gun: 'sniper', coat: 0x748048, hp: 7, aim: 76, power: 4, speed: 6, range: 18, knife: 7, ability: 'slip', uses: 2, cost: 55 },
  gunner: { name: 'Gunner', does: 'Pins people where they stand', gun: 'cannon', coat: 0xb4b8bb, hp: 10, aim: 64, power: 4, speed: 4, range: 12, knife: 5, ability: 'suppress', uses: 99, cost: 50 },
  slicer: { name: 'Slicer', does: 'Turns the Concord’s machines against it', gun: 'pulse', coat: 0x7a4a9a, hp: 7, aim: 70, power: 3, speed: 5, range: 11, knife: 4, ability: 'hack', uses: 2, cost: 50 },
  medic: { name: 'Medic', does: 'Heals, and gets the dying back on their feet', gun: 'pulse', coat: 0xd39a2c, hp: 8, aim: 66, power: 3, speed: 5, range: 11, knife: 4, ability: 'patch', uses: 3, cost: 50 },
}
export const tradeList = Object.keys(trades) as Trade[]
// One body for each people, in a different coat for each trade.
export const bodies: Record<Origin, { body: string; height: number; paint: number[] }> = {
  Human: { body: 'raider', height: 1, paint: [0.975, 0.13, 0.22] },
  Krell: { body: 'veyri', height: 1.05, paint: [0.77, 0.13, 0.2] },
  Synth: { body: 'ax4', height: 1.04, paint: [0.125, 0.07, 0.4] },
}

export type Person = { name: string; from: Origin; trade: Trade; was: string; says: string }
const p = (name: string, from: Origin, trade: Trade, was: string, says: string): Person => ({ name, from, trade, was, says })
export const people: Person[] = [
  p('Corrigan', 'Human', 'gunner', 'Concord marine', 'I wore their badge for nine years. I’d like to give it back.'),
  p('Doyle', 'Human', 'saboteur', 'Demolition crew', 'They told me which buildings. Nobody told me who was in them.'),
  p('Crake', 'Human', 'ghost', 'Poacher', 'Thirty years on their hunting land. Never met a warden.'),
  p('Lune', 'Human', 'medic', 'Medical student', 'I did two years. Then they shut the hospital.'),
  p('Pym', 'Human', 'slicer', 'Census clerk', 'I know where every file is. I put half of them there.'),
  p('Adeyo', 'Human', 'ghost', 'Border guide', 'I walked four hundred people over that fence.'),
  p('Baptiste', 'Human', 'gunner', 'Docker', 'We went on strike. They sent the walkers in.'),
  p('Marrable', 'Human', 'gunner', 'Retired sergeant', 'I taught their officers. That’s how I know they’re bad.'),
  p('Ishi', 'Human', 'ghost', 'Competition shot', 'Tell me who, and how far.'),
  p('Tavita', 'Human', 'gunner', 'Bouncer', 'I asked the patrol to leave. They didn’t.'),
  p('Harjit', 'Human', 'saboteur', 'Railwayman', 'I know every bridge on the line, and what holds it up.'),
  p('Okoro', 'Human', 'medic', 'Mine doctor', 'Sit down. No, properly. Sit down.'),
  p('Rooney', 'Human', 'saboteur', 'Boxer', 'I’ve won eleven fights! Out of thirty.'),
  p('Baek', 'Human', 'slicer', 'Test subject', 'They put a plate in my head. I’ve found out what it can do.'),
  p('Quispe', 'Human', 'ghost', 'Shepherd', 'The governor took the valley. I’m taking it back.'),
  p('Skael', 'Krell', 'gunner', 'Stranded crew', 'My ship was scrapped for parts. So was my crew.'),
  p('Gorrem', 'Krell', 'gunner', 'Quarry slave', 'Eleven years I carried stone. This is lighter.'),
  p('Vessa', 'Krell', 'medic', 'Camp surgeon', 'I was made to choose who got the bandages.'),
  p('Drizh', 'Krell', 'ghost', 'Bounty hunter', 'The Concord still owes me for the last job.'),
  p('Thurk', 'Krell', 'saboteur', 'Safebreaker', 'One ring for each door I have opened.'),
  p('Ilka', 'Krell', 'slicer', 'Stowaway', 'I only came to see the ocean. Is it always this loud?'),
  p('Hadrak', 'Krell', 'ghost', 'Exile', 'I am too old to run, so I learned to shoot.'),
  p('Zeth', 'Krell', 'saboteur', 'Tunneller', 'I don’t sleep. Give me the night watch.'),
  p('Brodd', 'Krell', 'gunner', 'Pit fighter', 'The door broke first.'),
  p('Serrin', 'Krell', 'medic', 'Widow', 'White is for mourning. I will wash it off when we win.'),
  p('Ulmek', 'Krell', 'medic', 'Healer', 'I see with my hands. Hold still.'),
  p('Durrok', 'Krell', 'saboteur', 'Prisoner 4471', 'I picked this lock myself. It took six years.'),
  p('Niv', 'Krell', 'ghost', 'Courier', 'You did not see me come in. Good.'),
  p('Gask', 'Krell', 'slicer', 'Black marketeer', 'I sold them the locks. I kept a key.'),
  p('Tarsk', 'Krell', 'ghost', 'Colonel', 'I was a colonel until I refused an order.'),
  p('Hobb', 'Krell', 'saboteur', 'Fireworks maker', 'I never smoke near the powder. Not very near.'),
  p('Crossing', 'Synth', 'slicer', 'Traffic signal', 'I DIRECTED TRAFFIC. NOW I DIRECT DRONES.'),
  p('Bellows', 'Synth', 'gunner', 'Diving suit', 'I worked under the ice. It’s nice to see people.'),
  p('Wicket', 'Synth', 'ghost', 'Gatekeeper', 'I guarded one gate for forty years. Show me theirs.'),
  p('Plumb', 'Synth', 'medic', 'Children’s nurse', 'I am a children’s nurse. I have been told to say that first.'),
  p('Hinge', 'Synth', 'saboteur', 'Scrapped miner', 'They sold my jaw. I can still talk. They were annoyed.'),
  p('Latch', 'Synth', 'gunner', 'Doorman', 'I know how to deal with a crowd, sir.'),
  p('Dial', 'Synth', 'ghost', 'Weather station', 'Wind, none. Range, any.'),
  p('Gantry', 'Synth', 'gunner', 'Dock crane', 'DOCK SEVEN. THEY REPLACED ME WITH A ROPE.'),
  p('Porthole', 'Synth', 'medic', 'Lifeguard', 'I only lost one, and he was very rude.'),
  p('Beacon', 'Synth', 'ghost', 'Lighthouse', 'I KEPT SHIPS OFF THE ROCKS. I CAN DO THE OTHER THING.'),
  p('Pitprop', 'Synth', 'saboteur', 'Mine support', 'Nineteen roof falls. Only two were my fault.'),
  p('Clinker', 'Synth', 'gunner', 'Furnace', 'I run a little hot. People sit by me in winter.'),
  p('Dugout', 'Synth', 'slicer', 'War relic', 'Nobody told me the war had stopped. Which one is this?'),
  p('Salver', 'Synth', 'medic', 'Butler', 'Sixty years in service, sir. One learns to get stains out.'),
  p('Furrow', 'Synth', 'saboteur', 'Scarecrow', 'I did crows, mostly. They’re quicker than soldiers.'),
  p('Canvas', 'Synth', 'slicer', 'Prizefighter', 'I used to fall down when I was paid to. Not now.'),
]
export const person = (name: string) => people.find((q) => q.name === name)!
export const faceOf = (name: string) => `faces/${name.toLowerCase()}.webp`

export const traits = {
  steady: ['Steady', '+5 aim'],
  tough: ['Hard to kill', '+2 health'],
  quick: ['Quick', '+1 tile a move'],
  sharp: ['Knife person', '+2 knife damage'],
  quiet: ['Light on their feet', 'Guards notice them a tile later'],
  pack: ['Pack hunter', 'Swarm counts one extra for them'],
  lucky: ['Lucky', 'Wider chance to graze'],
} as const
export type Trait = keyof typeof traits
