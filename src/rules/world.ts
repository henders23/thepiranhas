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
type Place = { name: string; near: string[]; grip: number; unrest: number; garrison: number; has: Facility[]; governor?: string }
// Every name on the planet is here and nowhere else. The ids are only ids.
export const planet = 'Ostra'
export const places: Record<string, Place> = {
  longshelf: { name: 'The Long Shelf', near: ['sovereign', 'shallows', 'whitequarter'], grip: 70, unrest: 30, garrison: 3, has: ['factory', 'tower'] },
  sovereign: { name: 'Sovereign Coast', near: ['longshelf', 'shallows', 'assembly'], grip: 85, unrest: 18, garrison: 4, has: ['barracks', 'factory', 'prison'], governor: 'thorne' },
  shallows: { name: 'The Shallows', near: ['longshelf', 'sovereign', 'cairns'], grip: 50, unrest: 45, garrison: 1, has: ['factory'] },
  cairns: { name: 'The High Cairns', near: ['shallows', 'greenwater'], grip: 45, unrest: 50, garrison: 1, has: ['prison'] },
  greenwater: { name: 'Greenwater', near: ['cairns', 'amber'], grip: 55, unrest: 40, garrison: 2, has: ['tower', 'factory'] },
  assembly: { name: 'Assembly', near: ['sovereign', 'rime', 'tollmarch', 'glassdesert'], grip: 90, unrest: 15, garrison: 4, has: ['tower', 'barracks', 'prison'], governor: 'harrow' },
  rime: { name: 'The Rime', near: ['assembly', 'tollmarch', 'ironreach'], grip: 60, unrest: 32, garrison: 2, has: ['tower'] },
  tollmarch: { name: 'Tollmarch', near: ['assembly', 'rime', 'ironreach', 'saltgate'], grip: 62, unrest: 40, garrison: 2, has: ['prison', 'factory'] },
  ironreach: { name: 'Ironreach', near: ['rime', 'tollmarch', 'whitequarter', 'windlands', 'saltgate'], grip: 75, unrest: 24, garrison: 3, has: ['factory', 'barracks'] },
  whitequarter: { name: 'The White Quarter', near: ['ironreach', 'windlands', 'meridian', 'longshelf'], grip: 55, unrest: 35, garrison: 2, has: ['prison'] },
  windlands: { name: 'The Windlands', near: ['ironreach', 'whitequarter', 'meridian', 'terraces', 'saltgate'], grip: 50, unrest: 42, garrison: 1, has: ['factory'] },
  saltgate: { name: 'Saltgate', near: ['tollmarch', 'ironreach', 'windlands', 'glassdesert', 'southhollow', 'terraces'], grip: 65, unrest: 42, garrison: 3, has: ['barracks', 'tower'] },
  glassdesert: { name: 'The Glass Desert', near: ['assembly', 'saltgate', 'amber', 'southhollow'], grip: 48, unrest: 46, garrison: 1, has: ['prison'] },
  amber: { name: 'Amber Coast', near: ['glassdesert', 'southhollow', 'greenwater'], grip: 52, unrest: 44, garrison: 2, has: ['factory', 'tower'] },
  southhollow: { name: 'Southhollow', near: ['amber', 'glassdesert', 'saltgate'], grip: 55, unrest: 40, garrison: 2, has: ['factory'] },
  terraces: { name: 'The Terraces', near: ['saltgate', 'windlands', 'meridian', 'scatter'], grip: 68, unrest: 38, garrison: 3, has: ['tower', 'prison'], governor: 'stroud' },
  meridian: { name: 'Meridian', near: ['whitequarter', 'windlands', 'terraces', 'scatter'], grip: 85, unrest: 20, garrison: 4, has: ['factory', 'barracks', 'tower'], governor: 'vane' },
  scatter: { name: 'The Scatter', near: ['terraces', 'meridian'], grip: 45, unrest: 40, garrison: 1, has: ['prison', 'tower'] },
}
