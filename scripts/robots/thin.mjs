// The last step: from what build.py and crewbuild.py wrote to what the game loads. Everything gets three triangle lists:
// all of it for a close-up, a lighter one for the board, and a lighter one still for its shadow. Then it's all packed.
//   node scripts/robots/thin.mjs <work folder> [robots|people] [names…]
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const [work, which, ...only] = process.argv.slice(2)
for (const sort of ['robots', 'people']) {
  if (which && which !== sort) continue
  const people = sort === 'people', from = work + (people ? '/rawcrew/' : '/raw/'), to = new URL(`../../public/${sort}/`, import.meta.url).pathname
  mkdirSync(to, { recursive: true })
  for (const name of readdirSync(from)) {
    if (only.length && !only.some((o) => name.startsWith(o + '.') || name.startsWith(o + '-'))) continue
    if (name.endsWith('.webp')) copyFileSync(from + name, to + name)
    if (name.endsWith('.bin')) pack(name, from, to, people)
  }
}
function pack(name, from, to, people) {
  const raw = readFileSync(from + name), long = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + long)), n = head.corners
  let at = 4 + long
  const take = (Type, count) => { const a = new Type(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + count * Type.BYTES_PER_ELEMENT)); at += Math.ceil((count * Type.BYTES_PER_ELEMENT) / 4) * 4; return a }
  const all = take(Uint32Array, head.indices), place = take(Int16Array, n * 3), sheet = take(Uint16Array, n * 2), way = take(Int8Array, n * 4), each = people ? 3 : 1, held = new Uint8Array(raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + n * each))
  // A robot's parts are pulled well clear of each other, so nothing's joined up that has to bend. People are all one piece.
  const spots = new Float32Array(n * 3), lie = new Float32Array(n * 5)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) spots[i * 3 + k] = (place[i * 3 + k] / 32767) * head.reach + (k || people ? 0 : held[i] * head.reach * 2.5), lie[i * 5 + k] = way[i * 4 + k] / 127
    for (let k = 0; k < 2; k++) lie[i * 5 + 3 + k] = sheet[i * 2 + k] / 65535
  }
  const count = (share) => Math.floor((all.length * share) / 3) * 3
  const thin = (tris, slip, near = 0.25, sheets = 0.6) => MeshoptSimplifier.simplifyWithAttributes(all, spots, 3, lie, 5, [near, near, near, sheets, sheets], null, Math.min(all.length, tris), slip, ['ErrorAbsolute'])[0]
  let lists
  if (!people) lists = [all, thin(count(0.38), 0.007), MeshoptSimplifier.simplifySloppy(all, spots, 3, null, count(0.12), 0.2)[0]]
  else {
    // [close up, on the board, its shadow], in triangles.
    const [close, board, shade] = (!head.bones.includes('Head') ? [4200, 2400, 500] : Math.min(...Array.from({ length: n }, (_, i) => spots[i * 3 + 1])) > 1 ? [6500, 2000, 600] : [20000, 10000, 2000]).map((t) => t * 3)
    lists = [thin(close, 0.004, 0.05, 2.5), thin(board, 0.007, 0.1, 2.5), MeshoptSimplifier.simplify(all, spots, 3, shade, 0.04, head.bones.includes('Head') ? ['ErrorAbsolute', 'Permissive'] : ['ErrorAbsolute'])[0]]
  }
  const joined = new Uint32Array(lists.reduce((a, l) => a + l.length, 0)); let o = 0
  for (const l of lists) joined.set(l, o), (o += l.length)
  // Corners are numbered in the order they're first needed. The lists have to stay one after another, so nothing else moves.
  const remap = new Uint32Array(n).fill(0xffffffff)
  let unique = 0
  for (let i = 0; i < joined.length; i++) joined[i] = remap[joined[i]] === 0xffffffff ? (remap[joined[i]] = unique++) : remap[joined[i]]
  const rows = new Uint8Array(unique * 16), view = new DataView(rows.buffer)
  for (let i = 0; i < n; i++) {
    const j = remap[i]
    if (j === 0xffffffff) continue
    for (let k = 0; k < 3; k++) view.setInt16(j * 16 + k * 2, place[i * 3 + k], true), view.setInt8(j * 16 + 8 + k, way[i * 4 + k])
    // Two joints at most, and how much of it's the first one's.
    for (let k = 0; k < 3; k++) view.setUint8(j * 16 + [6, 7, 11][k], each > 1 ? held[i * 3 + k] : k < 2 ? held[i] : 255)
    for (let k = 0; k < 2; k++) view.setUint16(j * 16 + 12 + k * 2, sheet[i * 2 + k], true)
  }
  const corners = MeshoptEncoder.encodeVertexBuffer(rows, unique, 16), order = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(joined.buffer), joined.length, 4)
  let top = Buffer.from(JSON.stringify({ bones: head.bones, reach: head.reach, corners: unique, lists: lists.map((l) => l.length), packed: [corners.length, order.length], ...(head.rig ? { rig: head.rig } : {}) }))
  top = Buffer.concat([top, Buffer.alloc((4 - (top.length % 4)) % 4, ' ')])
  const size = Buffer.alloc(4)
  size.writeUInt32LE(top.length)
  writeFileSync(to + name, Buffer.concat([size, top, corners, order]))
  console.log(name, lists.map((l) => l.length / 3).join(' / '), 'triangles', Math.round((corners.length + order.length) / 1024) + 'K')
}
