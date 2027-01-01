// The ground a squad fights over. Each plan is drawn in letters:
//   # wall  D door  C something to hide behind  X fuel tank  + raised floor
//   E where the squad lands and leaves  R where the Concord's reserves come in
//   g patrol  h guard indoors  L officer  T something heavy  O objective  V the person it's all about
export let fieldWidth = 20
export let fieldHeight = 14
export let fieldCells = Array.from({ length: fieldWidth * fieldHeight }, (_, i) => i)
export function sizeField(across = 20, deep = 14) {
  if (across === fieldWidth && deep === fieldHeight) return
  fieldWidth = across
  fieldHeight = deep
  fieldCells = Array.from({ length: across * deep }, (_, i) => i)
}

export const plans = {
  works: {
    name: 'Munitions works', look: 'foundry', rows: [
      'EE..C......#....X..R',
      'EE.........D..C....R',
      'EE..C..g...#..O..C..',
      '......C....#...h....',
      '..C........####D####',
      '.....g..X..#.......#',
      '..C........D..C.O..#',
      '......C..+.#....h..#',
      '.....X...+.#..C.T..#',
      '.........+.####D####',
      '..C...g.C..#....C..R',
      '...........D..L....R',
      '...C....C..#.CO.X...',
      '...........#........',
    ],
  },
  vault: {
    name: 'Tax vault', look: 'counting', rows: [
      '....C......C.......R',
      '..C....g......C....R',
      '.....#######D####...',
      'EE...#..O..#....#.C.',
      'EE.C.D.....#.h..#...',
      'EE...#..C..D....D.g.',
      '.....###D###..C.#...',
      '..C..#.....#....#.C.',
      '.....#..C..D.L..#...',
      '...C.#.h...#..O.#...',
      '.....D.....####D#...',
      '..g..#..CO.#.C.T#.C.',
      '.....###D###.O..D..R',
      '..C.........C...#..R',
    ],
  },
  prison: {
    name: 'Black site', look: 'brig', rows: [
      'EE...C....##########',
      'EE......g.#V.D..C..#',
      'EE.C......####...h.#',
      '.....C....#V.D.C...#',
      '..........####.....D',
      '..C...X...#....C...#',
      '......C...D..h.....#',
      '..g.......#....C.L.#',
      '.....C....####.....D',
      '..C.......#V.D.C...#',
      '........C.####...T.#',
      '...C..g...#V.D..C..#',
      '......C...######D###',
      '..C...............RR',
    ],
  },
  residence: {
    name: 'Governor’s residence', look: 'liner', rows: [
      '..C......C.....C...R',
      '....g.........g....R',
      '...####D######D###..',
      'E..#.....#.......#..',
      'E..D..C..D..C....#.C',
      'E..#.h...#......V#..',
      'E..####D##..C..L.D..',
      'E..#.....#.......#..',
      'E..D..C..D..h.C..#.C',
      'E..#.....#.......#..',
      '...#######D#######..',
      '.C...........C......',
      '....C..g..C....T...R',
      '..C..........C.....R',
    ],
  },
  road: {
    name: 'The coast road', look: 'land', rows: [
      '..C....C......C....C',
      'E....+......C.......',
      'E..C.+.C.........C..',
      'E....+....C...C.....',
      '......C.............',
      'R....g.......L......',
      'R..OO...OO...OO.g...',
      'R...................',
      '..C..g....h..T..C...',
      '......C..........C..',
      'E..C.....C..C.......',
      'E......C......+++...',
      'E.C.......C...+++.C.',
      '....C.............C.',
    ],
  },
  hideout: {
    name: 'The safe house', look: 'marigold', rows: [
      'R...C.....C.....C..R',
      'R..................R',
      '...C..C....C...C....',
      '....####D####.......',
      '.C..#..C....#...C...',
      '....#E......D.......',
      '..C.DEE.CV..#.C.....',
      '....#EE..V..#....C..',
      '.C..#E...V..D.......',
      '....#..C....#..C....',
      '....####D####.......',
      '...C.......C....C...',
      'R.....C...........CR',
      'R..C.....C...C.....R',
    ],
  },
  tower: {
    name: 'Propaganda tower', look: 'post', rows: [
      'EE.....C......C...RR',
      'EE..C......g........',
      'EE.........C....C...',
      '.....####D######....',
      '..C..#....#....#..C.',
      '.....#.C..D..h.#....',
      '...g.D....##D###..g.',
      '.C...#.h.......#....',
      '.....#..C.OC...D..C.',
      '...C.#.....L...#....',
      '.....###D#######....',
      '.......C......T...C.',
      '..C...g....C........',
      '....C..........C..RR',
    ],
  },
  ship: {
    name: 'Aboard the Redbelly', look: 'wreck', rows: [
      '####################',
      'R..C.#.....#..C....#',
      'R....D..C..D.......#',
      'R..C.#.....#...C...#',
      '######D#####D#######',
      'R....#......#...EE.#',
      'R.C..D..C.C.D.C.EE.#',
      'R....#......#...EE.#',
      '######D#####D#######',
      'R..C.#.....#...C...#',
      'R....D..C..D.......#',
      'R..C.#.....#..C....#',
      '####################',
      '####################',
    ],
  },
  core: {
    name: 'The Lattice core', look: 'machine', rows: [
      'EE.C....#...O...#.RR',
      'EE......D...C...D...',
      'EE..C...#.h...T.#.C.',
      '......C.####D####...',
      '..C..g..#.......#.g.',
      '........D..C.C..D...',
      '..+++...#...L...#.C.',
      '..+++.C.#.C.O.C.#...',
      '..+++...#...T...D...',
      '........D..C.C..#.C.',
      '..C..g..####D####...',
      '......C.#..h....#.g.',
      '....C...D...C...D...',
      '..C.....#...O...#.RR',
    ],
  },
  // A is the ramp of the ship they're about to steal.
  dock: {
    name: 'Dock seven', look: 'dock', rows: [
      'RR..C......C....####',
      'R.....##.....C..####',
      '...C..##..g.....O###',
      'EE.........C.....###',
      'EE.C......##..C...##',
      'EE....C...##......AA',
      'EE..........h..C..AA',
      'EE.C..##.......C..AA',
      'EE....##..C.......AA',
      'EE.C.........##...##',
      '......C..g...##..###',
      '....##.....C....O###',
      'R...##..C......C####',
      'RR......C...C...####',
    ],
  },
} satisfies Record<string, { name: string; look: string; rows: string[] }>
export type Site = keyof typeof plans

// Other ways in, as [across, down], nearest the job first. `side` is one you find by looking, and `cell` is one somebody
// opens for you. The drop ship only ever lands in one place, so getting in closer means a longer walk home.
type Tile = readonly [number, number]
export type Way = 'front' | 'side' | 'cell'
export const ways: Partial<Record<Site, Partial<Record<Way, { name: string; does: string; at: Tile[] }>>>> = {
  works: {
    side: { name: 'The river bank', does: 'Comes up behind the yard', at: [[3, 13], [2, 13], [1, 12], [1, 13], [0, 12], [0, 13]] },
    cell: { name: 'The storm drain', does: 'Opens inside the works, by the loading bay', at: [[15, 13], [14, 13], [16, 13], [13, 13], [12, 13], [17, 13]] },
  },
  vault: {
    side: { name: 'The back lane', does: 'Along the south wall, where the bins are', at: [[8, 13], [9, 13], [7, 13], [6, 13], [5, 13], [4, 13]] },
    cell: { name: 'The laundry van', does: 'Parked against the east wall. Nobody checks it', at: [[17, 8], [17, 9], [17, 7], [18, 9], [18, 8], [17, 10]] },
  },
  prison: {
    side: { name: 'A hole in the wire', does: 'At the south end, past the floodlights', at: [[2, 12], [1, 12], [1, 11], [0, 12], [1, 13], [0, 13]] },
    cell: { name: 'A guard who’s been paid', does: 'Leaves a door open on the lower block', at: [[14, 11], [15, 11], [14, 10], [15, 10], [14, 9], [16, 9]] },
  },
  residence: {
    side: { name: 'The garden wall', does: 'Over the top, on the south side', at: [[11, 12], [10, 13], [11, 13], [12, 12], [12, 13], [9, 13]] },
    cell: { name: 'The kitchen', does: 'In with the vegetables', at: [[7, 9], [7, 7], [6, 9], [5, 7], [5, 9], [4, 9]] },
  },
  road: {
    side: { name: 'The bluff', does: 'High ground, looking down on the road', at: [[14, 11], [15, 11], [16, 11], [14, 12], [15, 12], [16, 12]] },
    cell: { name: 'The road gang', does: 'Six people in orange, leaning on shovels', at: [[8, 4], [9, 4], [8, 3], [9, 3], [11, 4], [11, 3]] },
  },
  tower: {
    side: { name: 'The service road', does: 'Up the east side, close to where their reserves land', at: [[17, 9], [18, 9], [17, 10], [18, 10], [19, 9], [19, 10]] },
    cell: { name: 'The cable shaft', does: 'Comes up inside, through the floor', at: [[8, 5], [8, 4], [7, 4], [9, 4], [6, 4], [6, 5]] },
  },
  core: { side: { name: 'The south gate', does: 'Fewer steps from two of the pillars', at: [[1, 13], [1, 12], [1, 11], [0, 13], [0, 12], [0, 11]] } },
}
// Things worth stopping for. Each one stands where there'd have been a crate.
export const finds: Partial<Record<Site, Tile[]>> = { works: [[14, 8], [14, 6], [16, 10]], vault: [[14, 6]], prison: [[15, 7]] }
// Aboard the Redbelly: where the helm, the guns, the stealth core and damage control are, and the three places a clamp
// can come through the hull.
export const posts: Tile[] = [[16, 2], [9, 2], [16, 10], [9, 10]]
export const breaches = [[1, 3], [5, 7], [9, 11]]
export const place = ([x, y]: Tile, turned = false) => y * fieldWidth + (turned ? fieldWidth - 1 - x : x)

export type Battlefield = {
  site: Site
  look: string
  doors: number[]
  raised: number[]
  broken: number[]
  tanks: number[]
  // Every tile the squad can see.
  sight: Set<number>
  // The drawing code can do stairs and holes. Nothing here has any yet.
  loft: Set<number>
  steps: number[]
  gone: number[]
  generator: number
}
export type Ground = { field: Battlefield; walls: number[]; low: number[]; marks: Record<string, number[]> }

// The same plan, turned round or not, so a second visit isn't the first one again.
export function readPlan(site: Site, turned = false): Ground {
  const rows: string[] = plans[site].rows.map((r) => (turned ? [...r].reverse().join('') : r))
  sizeField(rows[0].length, rows.length)
  const at = (letters: string) => fieldCells.filter((p) => letters.includes(rows[Math.floor(p / fieldWidth)][p % fieldWidth]))
  const marks: Record<string, number[]> = {}
  for (const k of 'ERghLTOVA') marks[k] = at(k)
  return {
    field: { site, look: plans[site].look, doors: at('D'), raised: at('+'), broken: [], tanks: at('X'), sight: new Set(), loft: new Set(), steps: [], gone: [], generator: -1 },
    walls: at('#'), low: at('CX'), marks,
  }
}
export const heightAt = (field: Battlefield | undefined, p: number) => (field?.raised.includes(p) ? 0.32 : 0)
