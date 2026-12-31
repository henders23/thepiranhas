// The Concord's map: which regions touch, what's in them, and who runs them.
export type Facility = 'factory' | 'prison' | 'tower' | 'barracks'
export const facilities: Record<Facility, [string, string]> = {
  factory: ['Lattice works', 'Builds the network that finds you'],
  prison: ['Black site', 'Where they put people who talk'],
  tower: ['Propaganda tower', 'Keeps unrest down here and next door'],
  barracks: ['Barracks', 'Tightens the Concord’s grip every week'],
}
export type Governor = { id: string; name: string; face: string; way: string; does: string }
export const governors: Governor[] = [
  { id: 'harrow', name: 'Ines Harrow', face: 'crane', way: 'Reads everybody’s letters', does: 'Cells in their region are found faster' },
  { id: 'thorne', name: 'Lucan Thorne', face: 'pell', way: 'Never raises their voice', does: 'Garrisons near them grow' },
  { id: 'stroud', name: 'Garrick Stroud', face: 'rusk', way: 'Commands the hunter fleet', does: 'Your signature fades more slowly' },
  { id: 'vane', name: 'Osric Vane', face: 'vance', way: 'Built the Lattice', does: 'The Lattice grows faster' },
]
type Place = { name: string; near: string[]; grip: number; unrest: number; garrison: number; has: Facility[]; governor?: string; at: [number, number] }
// Every name on the planet is here and nowhere else. The ids are only ids.
export const planet = 'Ostra'
export const places: Record<string, Place> = {
  pacifica: { name: 'The Long Shelf', near: ['atlantica', 'gulf', 'siberia'], grip: 70, unrest: 30, garrison: 3, has: ['factory', 'tower'], at: [-118, 45] },
  atlantica: { name: 'Sovereign Coast', near: ['pacifica', 'gulf', 'west'], grip: 85, unrest: 18, garrison: 4, has: ['barracks', 'factory', 'prison'], governor: 'thorne', at: [-84, 40] },
  gulf: { name: 'The Shallows', near: ['pacifica', 'atlantica', 'andes'], grip: 50, unrest: 45, garrison: 1, has: ['factory'], at: [-99, 21] },
  andes: { name: 'The High Cairns', near: ['gulf', 'amazon'], grip: 45, unrest: 50, garrison: 1, has: ['prison'], at: [-70, -14] },
  amazon: { name: 'Greenwater', near: ['andes', 'guinea'], grip: 55, unrest: 40, garrison: 2, has: ['tower', 'factory'], at: [-54, -14] },
  west: { name: 'Assembly', near: ['atlantica', 'north', 'marches', 'sahara'], grip: 90, unrest: 15, garrison: 4, has: ['tower', 'barracks', 'prison'], governor: 'harrow', at: [-1, 51] },
  north: { name: 'The Rime', near: ['west', 'marches', 'volga'], grip: 60, unrest: 32, garrison: 2, has: ['tower'], at: [17, 63] },
  marches: { name: 'Tollmarch', near: ['west', 'north', 'volga', 'levant'], grip: 62, unrest: 40, garrison: 2, has: ['prison', 'factory'], at: [26, 41] },
  volga: { name: 'Ironreach', near: ['north', 'marches', 'siberia', 'steppe', 'levant'], grip: 75, unrest: 24, garrison: 3, has: ['factory', 'barracks'], at: [50, 57] },
  siberia: { name: 'The White Quarter', near: ['volga', 'steppe', 'yellow', 'pacifica'], grip: 55, unrest: 35, garrison: 2, has: ['prison'], at: [105, 62] },
  steppe: { name: 'The Windlands', near: ['volga', 'siberia', 'yellow', 'deccan', 'levant'], grip: 50, unrest: 42, garrison: 1, has: ['factory'], at: [70, 46] },
  levant: { name: 'Saltgate', near: ['marches', 'volga', 'steppe', 'sahara', 'cape', 'deccan'], grip: 65, unrest: 42, garrison: 3, has: ['barracks', 'tower'], at: [46, 29] },
  sahara: { name: 'The Glass Desert', near: ['west', 'levant', 'guinea', 'cape'], grip: 48, unrest: 46, garrison: 1, has: ['prison'], at: [8, 25] },
  guinea: { name: 'Amber Coast', near: ['sahara', 'cape', 'amazon'], grip: 52, unrest: 44, garrison: 2, has: ['factory', 'tower'], at: [5, 8] },
  cape: { name: 'Southhollow', near: ['guinea', 'sahara', 'levant'], grip: 55, unrest: 40, garrison: 2, has: ['factory'], at: [26, -8] },
  deccan: { name: 'The Terraces', near: ['levant', 'steppe', 'yellow', 'austral'], grip: 68, unrest: 38, garrison: 3, has: ['tower', 'prison'], governor: 'stroud', at: [78, 22] },
  yellow: { name: 'Meridian', near: ['siberia', 'steppe', 'deccan', 'austral'], grip: 85, unrest: 20, garrison: 4, has: ['factory', 'barracks', 'tower'], governor: 'vane', at: [110, 34] },
  austral: { name: 'The Scatter', near: ['deccan', 'yellow'], grip: 45, unrest: 40, garrison: 1, has: ['prison', 'tower'], at: [125, -10] },
}
