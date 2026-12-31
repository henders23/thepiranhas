import { fieldCells, fieldHeight, fieldWidth, heightAt } from '../rules/battlefield.ts'
import { spotted, type Tactical } from '../rules/tactics.ts'
import { tileX, tileZ } from '../engine/playback.ts'
import { noise } from '../engine/particles.ts'
import { bakeGlow, setSight, siteUniforms, type Lamp } from '../engine/deckLight.ts'
import { lampColor, type Dressing } from '../engine/kit.ts'

// Which pieces of the kit go where. This follows deckSet.ts in Rangers, cut down to the nine places here.
type Style = { floor: number; wall: number; trim: number; lamp: number; tiles: string[]; odd: string[]; walls: string[]; caps: string[]; props: string[]; wild?: boolean }
const styles: Record<string, Style> = {
  foundry: { floor: 0x8d8a82, wall: 0xa0705a, trim: 0x9c4224, lamp: 0xff8a3c, tiles: ['floor.tread', 'floor.grate', 'floor.long'], odd: ['floor.cable', 'floor.vent', 'floor.plate'], walls: ['wall.pipes', 'wall.vent', 'wall.panel', 'wall.lamp'], caps: ['cap.grate', 'cap.pipes'], props: ['prop.engine', 'prop.crate', 'prop.valve', 'prop.drums'] },
  counting: { floor: 0x8b9a86, wall: 0x93a48c, trim: 0x6f7a4c, lamp: 0x9be08a, tiles: ['floor.tile', 'floor.tile', 'floor.quad'], odd: ['floor.vent', 'floor.hatch'], walls: ['wall.panel', 'wall.screen', 'wall.lamp', 'wall.locker'], caps: ['cap.tray', 'cap.plain'], props: ['prop.drawers', 'prop.drawers', 'prop.bench', 'prop.server'] },
  brig: { floor: 0x808a86, wall: 0x8b9a94, trim: 0xb8652c, lamp: 0xe8f0d8, tiles: ['floor.quad', 'floor.plate', 'floor.tile'], odd: ['floor.vent', 'floor.grate', 'floor.hatch'], walls: ['wall.panel', 'wall.locker', 'wall.vent', 'wall.lamp'], caps: ['cap.band', 'cap.plain'], props: ['prop.barrier', 'prop.crate', 'prop.console', 'prop.bench'] },
  dock: { floor: 0x6f7478, wall: 0x8a5a48, trim: 0xb8652c, lamp: 0xffb060, tiles: ['floor.long', 'floor.plate', 'floor.quad'], odd: ['floor.grate', 'floor.cable'], walls: ['wall.sheet', 'wall.panel', 'wall.lamp'], caps: ['cap.plain', 'cap.boards'], props: ['prop.crate', 'prop.crate', 'prop.drums', 'prop.sacks', 'prop.barrier'] },
  liner: { floor: 0x7a5644, wall: 0xd6c6a6, trim: 0x8a6a34, lamp: 0xffd9a0, tiles: ['floor.plank', 'floor.plank', 'floor.tile'], odd: ['floor.plank'], walls: ['wall.panel', 'wall.lamp', 'wall.panel', 'wall.screen'], caps: ['cap.boards'], props: ['prop.sofa', 'prop.sofa', 'prop.plinth'] },
  land: { floor: 0x7d745e, wall: 0x8c8268, trim: 0x54706a, lamp: 0xffd9a0, tiles: ['floor.earth'], odd: ['floor.earth'], walls: ['wall.sheet'], caps: ['cap.plain'], props: ['prop.crate', 'prop.barrier'], wild: true },
  marigold: { floor: 0xa88460, wall: 0xb58a5c, trim: 0x8c4630, lamp: 0xffa648, tiles: ['floor.plank', 'floor.plank', 'floor.quad'], odd: ['floor.grate', 'floor.hatch', 'floor.cable'], walls: ['wall.sheet', 'wall.lamp', 'wall.pipes', 'wall.locker'], caps: ['cap.boards'], props: ['prop.bedding', 'prop.stack', 'prop.sacks', 'prop.bedding', 'prop.drums'] },
  post: { floor: 0x808a86, wall: 0x7f96a8, trim: 0x54706a, lamp: 0x9fd0e8, tiles: ['floor.quad', 'floor.plate', 'floor.tile'], odd: ['floor.vent', 'floor.cable', 'floor.hatch'], walls: ['wall.screen', 'wall.panel', 'wall.locker', 'wall.lamp'], caps: ['cap.plain', 'cap.duct'], props: ['prop.server', 'prop.console', 'prop.crate', 'prop.drawers'] },
  wreck: { floor: 0x8a7a70, wall: 0x97705a, trim: 0x8a3e22, lamp: 0xff6a38, tiles: ['floor.plate', 'floor.quad', 'floor.tread'], odd: ['floor.grate', 'floor.cable', 'floor.hatch'], walls: ['wall.sheet', 'wall.pipes', 'wall.panel', 'wall.lamp'], caps: ['cap.pipes', 'cap.plain', 'cap.tray'], props: ['prop.scrap', 'prop.stack', 'prop.drums', 'prop.sacks', 'prop.crate', 'prop.cart'] },
  machine: { floor: 0x5f646c, wall: 0x6a717c, trim: 0x4c4670, lamp: 0xb08cff, tiles: ['floor.long', 'floor.grate', 'floor.plate'], odd: ['floor.cable', 'floor.vent'], walls: ['wall.pipes', 'wall.vent', 'wall.lamp', 'wall.screen'], caps: ['cap.tray', 'cap.duct'], props: ['prop.server', 'prop.engine', 'prop.valve', 'prop.server'] },
}
const sides = [[0, 1], [1, 0], [0, -1], [-1, 0]]
const pick = <V>(list: V[], n: number) => list[Math.min(list.length - 1, Math.floor(n * list.length))]
const scaled = (color: number, by: number) => [16, 8, 0].reduce((all, s) => all | (Math.min(255, Math.round(((color >> s) & 255) * by)) << s), 0)
export const wallHigh = 0.86
export const spotProp: Record<string, string> = { sabotage: 'prop.engine', heist: 'prop.case', convoy: 'prop.wagon', hijack: 'prop.terminal', core: 'prop.server', strike: 'prop.valve' }
const findProp: Record<string, string> = { minds: 'prop.server', orderbook: 'prop.drawers', ledger: 'prop.drawers', records: 'prop.drawers' }

export function dress(set: Dressing, t: Tactical, atOnce: boolean) {
  const { field } = t, style = styles[field.look] ?? styles.foundry, wild = !!style.wild
  const wall = new Set(t.walls), cover = new Set(t.cover), shut = new Set(t.shut), aims = new Map(t.spots.filter((s) => !s.gone).map((s) => [s.pos, s.done])), finds = new Map(t.finds.map((f) => [f.pos, f.by >= 0]))
  siteUniforms.siteOn.value = siteUniforms.siteFog.value = 1
  siteUniforms.siteWild.value = wild ? 1 : 0
  lampColor.value.setHex(style.lamp)
  setSight((p) => (spotted(t, p) ? 1 : wild ? 0.55 : 0.36), (p) => heightAt(field, p), atOnce)
  if (!set.begin([t.site, t.walls.length, t.cover.join('.'), t.shut.join('.'), field.broken, field.tanks, t.spots.map((s) => +s.done), t.finds.map((f) => f.by)].join('|'), false)) return
  const lamps: Lamp[] = []
  const shine = (p: number, color: number, power: number, reach?: number, dx = 0, dz = 0) => void lamps.push({ x: tileX(p, field) + dx, z: tileZ(p, field) + dz, color, power, reach })
  const solid = (x: number, z: number) => x < 0 || z < 0 || x >= fieldWidth || z >= fieldHeight || wall.has(z * fieldWidth + x)
  const wrecked = new Set(field.broken.flatMap((b) => [-1, 0, 1].flatMap((dz) => [-1, 0, 1].map((dx) => b + dz * fieldWidth + dx))))
  for (const p of fieldCells) {
    const col = p % fieldWidth, row = Math.floor(p / fieldWidth), x = tileX(p, field), z = tileZ(p, field), y = heightAt(field, p)
    const n = noise(p * 7 + 3), quarter = (Math.floor(n * 4) * Math.PI) / 2, door = field.doors.includes(p)
    if (wall.has(p)) {
      if (wild) {
        const s = 1.04 + 0.16 * n
        set.put('prop.boulder', x, 0, z, n * 6.28, 0x8a8068, 0x8a8068, { w: s, h: 0.94 * (0.9 + 0.2 * noise(p + 40)), d: s })
        continue
      }
      set.put(pick(style.caps, noise(Math.floor(p / 2) * 5 + 1)), x, y + wallHigh - 1, z, solid(col - 1, row) || solid(col + 1, row) ? 0 : Math.PI / 2, style.wall, style.trim)
      for (const [dx, dz] of sides) {
        const nx = col + dx, nz = row + dz
        if (solid(nx, nz)) continue
        // Bays run in pairs, so a wall reads as a wall and not a row of samples.
        const name = pick(style.walls, noise(Math.floor((dx ? row : col) / 2) * 7 + (dx ? col : row) * 31 + dx + 2 * dz)), out = wrecked.has(p)
        set.put(name, x + dx * 0.45, y, z + dz * 0.45, Math.atan2(dx, dz), style.wall, style.trim, { h: wallHigh, ...(out && { glow: 0.03 }) })
        if (name === 'wall.lamp' && !out) shine(p, style.lamp, 2.6, 4.4, dx * 0.62, dz * 0.62)
        if (name === 'wall.screen' && !out) shine(p, 0x7fe6ff, 1.1, 2.8, dx * 0.62, dz * 0.62)
      }
      for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!solid(col + dx, row) && !solid(col, row + dz)) set.put('wall.post', x + dx * 0.44, y, z + dz * 0.44, 0, style.wall, style.trim, { h: wallHigh + 0.02 })
      continue
    }
    if (wild) set.put('floor.earth', x, y, z, quarter, scaled(style.floor, 0.97 + 0.06 * n), 0x8a8068)
    else {
      const odd = noise(p * 11 + 5) > 0.9 && !door, name = door ? 'floor.tread' : odd ? pick(style.odd, noise(p * 5 + 9)) : pick(style.tiles, noise(Math.floor(col / 7) * 13 + Math.floor(row / 5) * 29 + 2))
      set.put(name, x, y, z, /long|plank|cable/.test(name) ? 0 : quarter, scaled(style.floor, 0.9 + 0.16 * noise(p * 17 + 4)), style.trim)
    }
    if (y > 0) for (const [dx, dz] of sides) {
      const nx = col + dx, nz = row + dz
      if (nx < 0 || nz < 0 || nx >= fieldWidth || nz >= fieldHeight || heightAt(field, nz * fieldWidth + nx) >= y) continue
      set.put('loft.edge', x, y, z, Math.atan2(dx, dz), style.wall, style.trim, { h: y / 0.96 })
    }
    if (door) {
      const closed = shut.has(p), turn = wall.has(p + fieldWidth) || wall.has(p - fieldWidth) ? Math.PI / 2 : 0
      set.put(closed ? 'door.shut' : 'door.open', x, y, z, turn, style.wall, style.trim, { h: wallHigh + 0.05 })
      shine(p, closed ? 0xffa837 : 0x54e4be, 0.7, 2.2)
      continue
    }
    if (aims.has(p) || (t.kind === 'convoy' && t.site === 'road' && cover.has(p) && aims.has(p - 1))) {
      const done = aims.get(p)
      if (aims.has(p)) {
        const name = spotProp[t.kind] ?? 'prop.terminal'
        if (t.kind === 'convoy') set.put(name, x + 0.5, y, z, Math.PI / 2, 0x34506e, style.trim, done ? { glow: 0, h: 0.8, lean: 0.12 } : {})
        else set.put(name, x, y, z, 0, style.wall, done ? 0x3a3a3a : 0xff4b2e, { glow: done ? 0.1 : 1 })
        shine(p, done ? 0xff6a1a : 0xffb63a, done ? 0.9 : 1.8, 3.2)
      }
      continue
    }
    if (finds.has(p)) {
      const taken = finds.get(p), minds = t.extra === 'minds'
      set.put(findProp[t.extra ?? ''] ?? 'prop.case', x, y, z, 0, style.wall, taken ? 0x3a3a3a : minds ? 0xb08cff : 0x4fd6c2, { glow: taken ? 0.05 : 1 })
      if (!taken) shine(p, minds ? 0xb08cff : 0x4fd6c2, 1.9, 3)
      continue
    }
    if (cover.has(p)) {
      if (field.tanks.includes(p)) {
        set.put('prop.tank', x, y, z, quarter)
        shine(p, 0xff6a24, 1.3, 2.6)
      } else if (wild && n > 0.35) set.put('prop.rock', x, y, z, n * 6.28, 0x8a8068, 0x8a8068, { w: 1.02, h: 1.05, d: 1.02 })
      else {
        // The same sort of thing stands together.
        const name = pick(style.props, noise(Math.floor(col / 3) * 5 + Math.floor(row / 3) * 41 + (n > 0.7 ? 7 : 0)))
        set.put(name, x, y, z, name === 'prop.scrap' ? n * 6.28 : (Math.floor(noise(p * 3 + 1) * 4) * Math.PI) / 2 + (noise(p + 60) - 0.5) * 0.14, style.wall, style.trim)
        if (name === 'prop.console') shine(p, 0x9fdcf0, 0.8, 2.2)
        if (name === 'prop.bedding') shine(p, 0xffb35c, 0.7, 2)
      }
    } else if (field.broken.includes(p)) set.put('prop.debris', x, y, z, n * 6.28)
    else if (wild && noise(p * 13 + 1) > 0.72) set.put('prop.fern', x + 0.3 * (noise(p) - 0.5), y, z + 0.34, n * 6, 0xffffff, 0xffffff, { w: 0.6, h: 0.55, d: 0.6 })
  }
  // The lip all the way round.
  if (!wild) for (const [dx, dz] of sides) for (let i = 0; i < (dx ? fieldHeight : fieldWidth); i++)
    set.put('rim', dx ? (dx * fieldWidth) / 2 : i + 0.5 - fieldWidth / 2, 0, dz ? (dz * fieldHeight) / 2 : i + 0.5 - fieldHeight / 2, Math.atan2(dx, dz), style.wall, style.trim)
  if (wild) for (let i = 0; i < 90; i++) {
    const a = noise(i * 3) * 6.28, far = 1.02 + noise(i * 5 + 1) * 0.5, x = Math.cos(a) * fieldWidth * 0.62 * far, z = Math.sin(a) * fieldHeight * 0.64 * far
    if (Math.abs(x) < fieldWidth / 2 + 0.7 && Math.abs(z) < fieldHeight / 2 + 0.7) continue
    const s = 0.6 + noise(i * 9) * 1.5
    set.put(i % 3 ? 'prop.boulder' : 'prop.fern', x, -0.1, z, a, 0x8a8068, 0x8a8068, { w: s, h: s * 0.8, d: s })
  }
  bakeGlow((p) => (wall.has(p) ? 1 : cover.has(p) ? 0.62 : 0), lamps)
  set.end()
}
