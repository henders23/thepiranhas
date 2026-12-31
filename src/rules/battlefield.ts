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
} satisfies Record<string, { name: string; look: string; rows: string[] }>
export type Site = keyof typeof plans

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
  for (const k of 'ERghLTOV') marks[k] = at(k)
  return {
    field: { site, look: plans[site].look, doors: at('D'), raised: at('+'), broken: [], tanks: at('X'), sight: new Set(), loft: new Set(), steps: [], gone: [], generator: -1 },
    walls: at('#'), low: at('CX'), marks,
  }
}
export const heightAt = (field: Battlefield | undefined, p: number) => (field?.raised.includes(p) ? 0.32 : 0)
