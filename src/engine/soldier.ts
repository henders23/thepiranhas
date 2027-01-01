import { people, type Trade } from '../rules/people.ts'
import * as T from 'three'
import { gunId } from '../rules/units.ts'
import type { pose } from './playback.ts'
import { bone, collapse, legPose, reloadCycle, smooth, weapons } from './soldierMotion.ts'
import type { Unit } from '../rules/tactics.ts'
import { beam } from './outfits.ts'
import { robot, robotFor } from './robots.ts'
import { bodyOf, loadBody, skin, type Body, type Grip, type Rig } from './sculpt.ts'

// Everybody who isn't a machine. A person's a body, a head and whatever they're carrying, all out of Blender
// (scripts/robots: crew.py, heads.py and guns.py). One set of bones moves the lot, fingers and all.
type Pose = ReturnType<typeof pose>
type Kit = { body: string; head?: string; gun: string; shield?: boolean; height: number }
const tradeGun: Record<Trade, string> = { saboteur: 'rifle', ghost: 'sniper', gunner: 'cannon', slicer: 'pulse', medic: 'pulse' }
const theirKit: Record<string, [body: string, gun: string]> = {
  Operator: ['operator', 'rifle'], Marauder: ['marauder', 'rifle'], Captain: ['captain', 'pulse'], Gunner: ['heavy', 'cannon'], Warden: ['warden', 'sniper'], Bulwark: ['bulwark', 'sidearm'],
}
const known = new Set(people.map((p) => p.name))
// How tall each sort of people are. Krell and Synths are a bit more than us.
const tallness = { Human: 1, Krell: 1.05, Synth: 1.03 }
function kitOf(u: Unit): Kit {
  // No two people are the same height.
  const tall = 1 + 0.045 * (([...u.name].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 5 - 2) / 2, theirs = theirKit[u.role]
  if (theirs) return { body: theirs[0], gun: theirs[1], shield: u.role === 'Bulwark', height: (u.leader ? 1.04 : 1) * tall }
  // Anybody we've no picture of has the face of somebody who's been locked up a while.
  return { body: u.trade, head: known.has(u.name) ? u.name.toLowerCase() : 'prisoner', gun: tradeGun[u.trade], height: tallness[u.from] * tall }
}

const waiting = new Map<string, Promise<void>>()
const listeners = new Set<() => void>()
// Extra fill light for small figures on a dark deck.
export const fill = { value: 0 }
// And a coloured edge on the planning board, so nobody sinks into the floor. Yours are cold, theirs are hot.
export const outline = { value: 0 }
const ours = new T.Color(0x7fd6ff), theirs = new T.Color(0xff4326)
export const onModels = (fn: () => void) => listeners.add(fn)

const mechanical = (u: Unit) => (u.body === 'drone' || u.body === 'walker' ? robotFor[u.role] : undefined)
function files(u: Unit) {
  const machine = mechanical(u)
  if (machine) return ['robots/' + machine]
  const kit = kitOf(u)
  return [kit.body, kit.head, kit.gun, kit.shield ? 'shield' : ''].filter(Boolean).map((f) => 'people/' + f)
}
function load(path: string) {
  if (!waiting.has(path)) waiting.set(path, loadBody(path).catch(() => void waiting.delete(path)))
  return waiting.get(path)!
}
// Ask for every model a scene needs. Returns true once they are all here.
export function muster(units: Unit[]) {
  if (typeof document === 'undefined') return false
  const missing = [...new Set(units.flatMap(files))].filter((f) => !bodyOf(f))
  if (!missing.length) return true
  Promise.all(missing.map(load)).then(() => {
    if (missing.every(bodyOf)) for (const fn of listeners) fn()
  })
  return false
}

// Each model carries three triangle lists: all of it, one for the board and one for its shadow (scripts/robots/thin.mjs).
// A close-up gets everything. On the board a soldier's about a hundred pixels tall, and a third will do.
export const closeUp = 330
export function listFor(lists: number[], tall: number, shadow = false): [number, number] {
  const n = shadow ? 2 : tall < closeUp ? 1 : 0
  return [lists.slice(0, n).reduce((a, b) => a + b, 0), lists[n]]
}
const here = new T.Vector3()
function thin(o: T.Mesh) {
  const lists = o.userData.lists as number[] | undefined
  if (lists?.length !== 3) return
  // How many pixels a metre takes up where this one's standing.
  let tall = 0
  o.onBeforeRender = (renderer, _, camera) => {
    const p = camera.projectionMatrix.elements, away = -here.setFromMatrixPosition(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z
    tall = (renderer.domElement.height / 2) * p[5] / (p[15] ? 1 : Math.max(0.1, away))
    o.geometry.setDrawRange(...listFor(lists, tall))
  }
  // In a close-up the shadow falls across the face, so it needs the better list.
  o.onBeforeShadow = () => o.geometry.setDrawRange(...listFor(lists, 0, tall < closeUp))
}

const v = () => new T.Vector3()
const basis = new T.Matrix4()
// The rotation that carries one direction and pole onto another pair.
function frame(dir: T.Vector3, pole: T.Vector3, out: T.Quaternion) {
  const y = v().copy(dir).normalize()
  const x = v().crossVectors(y, pole).normalize()
  const z = v().crossVectors(x, y)
  return out.setFromRotationMatrix(basis.makeBasis(x, y, z))
}
const qa = new T.Quaternion(), qb = new T.Quaternion()
const carry = (fromDir: T.Vector3, fromPole: T.Vector3, dir: T.Vector3, pole: T.Vector3) =>
  frame(dir, pole, new T.Quaternion()).multiply(frame(fromDir, fromPole, qa).invert())

// Place the middle joint of a two-bone limb. The target is pulled in if the
// limb cannot reach it, and the reached end point is returned.
function bend(from: T.Vector3, to: T.Vector3, a: number, b: number, pole: T.Vector3, joint: T.Vector3) {
  const line = v().subVectors(to, from)
  const reach = Math.min(line.length(), (a + b) * 0.995)
  line.normalize()
  const side = v().copy(pole).addScaledVector(line, -pole.dot(line)).normalize()
  const along = (a * a - b * b + reach * reach) / (2 * reach)
  joint.copy(from).addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along)))
  return v().copy(from).addScaledVector(line, reach)
}

const free = new T.Euler(0, 0, 0, 'YXZ')
const turnOf = (x: number, y: number, z: number, out = new T.Quaternion()) => out.setFromEuler(free.set(x, y, z, 'YXZ'))

// The points of a model that could ever be its lowest: the furthest each bone's share of it reaches, in every direction.
const tips = new WeakMap<T.BufferGeometry, number[]>()
const ways = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z]))).filter((d) => d.some(Boolean))
function tipsOf(mesh: T.Mesh) {
  const known = tips.get(mesh.geometry)
  if (known) return known
  const at = mesh.geometry.attributes.position, skin = mesh.geometry.attributes.skinIndex
  const best = new Map<number, { far: number; i: number }[]>()
  for (let i = 0; i < at.count; i++) {
    const bone = skin ? skin.getX(i) : 0, x = at.getX(i), y = at.getY(i), z = at.getZ(i)
    let most = best.get(bone)
    if (!most) best.set(bone, most = ways.map(() => ({ far: -Infinity, i })))
    ways.forEach(([a, b, c], n) => {
      const far = a * x + b * y + c * z
      if (far > most[n].far) most[n].far = far, most[n].i = i
    })
  }
  const found = [...new Set([...best.values()].flatMap((most) => most.map((m) => m.i)))]
  tips.set(mesh.geometry, found)
  return found
}
const tip = new T.Vector3()
function lowest(meshes: T.Mesh[]) {
  let low = Infinity
  for (const mesh of meshes) for (const i of tipsOf(mesh)) low = Math.min(low, mesh.getVertexPosition(i, tip).applyMatrix4(mesh.matrixWorld).y)
  return low
}

// Blender's sizes are kept as fractions of the longest one, and in metres. These put them back, hung from their joints.
const sized = (body: Body) => body.reach * body.rig.scale
function wear(body: Body, bones: T.Bone[], at: Record<string, T.Vector3>, mat: T.Material) {
  const mesh = new T.SkinnedMesh(body.geometry, mat), size = sized(body)
  mesh.bind(new T.Skeleton(bones, body.bones.map((n) => new T.Matrix4().makeTranslation(v().copy(at[n]).negate()).scale(new T.Vector3(size, size, size)))), new T.Matrix4())
  return mesh
}
function dressed(mesh: T.Mesh, body: Body) {
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.userData.lists = body.lists
  thin(mesh)
  return mesh
}
// Joints for a whole game, worked out once: where they are, and what hangs off what.
const rigs = new WeakMap<Rig, { at: Record<string, T.Vector3>; order: string[] }>()
function jointsOf(rig: Rig) {
  let found = rigs.get(rig)
  if (!found) {
    const at = Object.fromEntries(Object.entries(rig.at).map(([n, p]) => [n, v().fromArray(p).multiplyScalar(rig.scale)])), order: string[] = []
    const add = (n: string) => { if (!order.includes(n)) { if (rig.up[n]) add(rig.up[n]); order.push(n) } }
    Object.keys(at).forEach(add)
    rigs.set(rig, (found = { at, order }))
  }
  return found
}
// A hand with nothing to do, and one that's been told to stay where everybody can see it.
const slack: Pick<Grip, 'index' | 'grip' | 'thumb'> = { index: [0.25, 0.35, 0.2], grip: [0.35, 0.5, 0.3], thumb: [0.15, 0.2] }
const flat: typeof slack = { index: [0.08, 0.12, 0.08], grip: [0.1, 0.14, 0.08], thumb: [0.05, 0.1] }
const around: typeof slack = { index: [1.1, 1.3, 0.8], grip: [1.15, 1.35, 0.8], thumb: [0.6, 0.45] }
// Where a gun goes when nobody's looking down it. `low` is standing about with it, and `go` is running. Both are where
// the grip is from the middle of the chest, in metres, then how far it's tipped down, turned across and rolled.
type Carry = { low: number[]; go: number[] }
const carries: Record<string, Carry> = {
  // Muzzle down and across, ready to come up.
  rifle: { low: [-0.13, -0.13, 0.24, 0.5, 0.55, -0.2], go: [-0.12, -0.13, 0.25, -0.35, 0.85, -0.35] },
  // Held close and a bit higher. It's short enough to.
  pulse: { low: [-0.12, -0.09, 0.25, 0.3, 0.45, -0.15], go: [-0.1, -0.12, 0.25, -0.15, 0.8, -0.3] },
  // Long and heavy, so it lies across them with the muzzle up.
  sniper: { low: [-0.17, -0.3, 0.17, -0.5, 0.62, -0.25], go: [-0.15, -0.24, 0.2, -0.45, 0.8, -0.35] },
  // By its two handles, at the hip.
  cannon: { low: [-0.2, -0.4, 0.14, 0.2, 0.22, 0], go: [-0.18, -0.38, 0.16, 0.05, 0.4, 0] },
  // In one hand, by the thigh, with the muzzle at the floor.
  sidearm: { low: [-0.27, -0.33, 0.2, 0.65, 0.05, 0], go: [-0.26, -0.24, 0.2, 0.3, 0.12, 0] },
}

function biped(u: Unit, kit: Kit) {
  const body = bodyOf('people/' + kit.body)!, head = kit.head ? bodyOf('people/' + kit.head)! : undefined, gun = bodyOf('people/' + kit.gun)!, door = kit.shield ? bodyOf('people/shield')! : undefined
  const { rig } = body, { at, order } = jointsOf(rig), M = rig.scale, hold = gun.rig, ways = carries[kit.gun]
  const spec = weapons[gunId(u)] ?? weapons[3]
  const holder = new T.Group(), root = new T.Group()
  root.scale.setScalar(kit.height)
  holder.add(root)
  const side$ = { value: theirs.clone() }, share = { fill, outline, side: side$ }, coat = new T.Color(u.coat || 0x6b7280)
  const layers = [body, head, gun, door].map((b) => b && skin(b, share, coat))
  const joints = body.bones.map((n) => Object.assign(new T.Bone(), { name: n })), bones = Object.fromEntries(joints.map((b) => [b.name, b]))
  root.add(...joints)
  const flesh = [body, head].flatMap((b, i) => (b ? [dressed(wear(b, joints, at, layers[i]!.mat), b)] : []))
  root.add(...flesh)
  // Found now, so nobody waits for it the first time somebody falls.
  flesh.forEach(tipsOf)
  const carried = (b: Body, i: number) => {
    const group = new T.Group(), mesh = dressed(new T.Mesh(b.geometry, layers[i]!.mat), b)
    mesh.scale.setScalar(sized(b))
    group.add(mesh)
    root.add(group)
    return { group, mesh }
  }
  const { group: weapon, mesh: gunMesh } = carried(gun, 2), plate = door && carried(door, 3)
  const muzzle = new T.Object3D()
  muzzle.position.fromArray(hold.muzzle).multiplyScalar(M)
  weapon.add(muzzle)
  const ray = u.role === 'Warden' && u.hostile ? beam() : undefined
  if (ray) muzzle.add(ray)

  // The rig only says how a left hand lies. The right's the same in a mirror.
  const way = (name: keyof Rig['hand'], s: number) => v().fromArray(rig.hand[name]).multiply(tip.set(s, 1, 1))
  const hands = ([['Left', 1], ['Right', -1]] as const).map(([side, s]) => ({ side, s, palm: way('palm', s).multiplyScalar(M), f: way('fingers', s), n: way('normal', s), curl: way('curl', s).multiplyScalar(-1), thumb: way('thumb', s).multiplyScalar(-1) }))

  const spin: Record<string, T.Quaternion> = {}, spot: Record<string, T.Vector3> = {}, parent = rig.up
  for (const name of order) {
    spin[name] = new T.Quaternion()
    spot[name] = v().copy(at[name])
  }
  const rest = (a: string, b: string) => v().subVectors(at[b], at[a])
  const follow = (name: string) =>
    spot[name].copy(at[name]).sub(at[parent[name]]).applyQuaternion(spin[parent[name]]).add(spot[parent[name]])
  const torso = new T.Quaternion(), gaze = new T.Quaternion(), barrel = new T.Quaternion()
  const grip = v(), pole = v(), joint = v(), target = v(), butt = v()
  const shoulderY = at.RightArm.y, shoulderX = -at.RightArm.x
  const front = v().set(0, 0, 1), back = v().set(0, 0, -1)
  const planted = v()
  const pivot = v(), undo = new T.Quaternion(), rest3 = v()
  const legLength = at.LeftUpLeg.y - at.LeftFoot.y
  // Standing side on gets both hands to the gun, and the longer the gun the further round they have to be.
  const turned = { shoulder: kit.gun === 'sniper' ? 0.62 : 0.46, hip: 0.3, one: 0.14 }[hold.stance]
  const arms = [gunMesh]
  arms.forEach(tipsOf)
  // Closes a hand. Each joint turns from the one before it.
  const close = ({ side, s, curl, thumb }: (typeof hands)[number], how: typeof slack) => {
    for (const [n, axis, bends] of [['Index', curl, how.index], ['Grip', curl, how.grip], ['Thumb', thumb, how.thumb]] as const) bends.forEach((a, i) => {
      const name = side + n + (i + 1)
      follow(name)
      spin[name].copy(spin[parent[name]]).multiply(qb.setFromAxisAngle(axis, a * s))
    })
  }
  const between = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i] - x) * k)
  const mixed = (a: typeof slack, b: typeof slack, k: number) => ({ index: between(a.index, b.index, k), grip: between(a.grip, b.grip, k), thumb: between(a.thumb, b.thumb, k) })

  let bounce = 0, loose = 0
  const animate = (p: Pose, phase: number) => {
    const { run, stride, crouch, shot } = p
    side$.value.copy(u.hostile ? theirs : ours)
    // Lamps and lenses go out with them.
    for (const l of layers) if (l) l.look.power.value = p.fall > 0 ? Math.max(0, 1 - 1.5 * p.fall) : 1
    const reload = reloadCycle(p.reloadTime)
    const { buckle, roll } = collapse(p.fall)
    // Go limp: the rifle leaves the hands and the head follows late.
    const limp = smooth((p.fall - 0.22) / 0.4)
    const late = smooth((p.fall - 0.4) / 0.5)
    const settled = smooth((p.fall - 0.62) / 0.38)
    const thud = p.fall > 0.74 && p.fall < 1 ? Math.abs(Math.sin((p.fall - 0.74) * 24)) * (1 - p.fall) * 0.09 : 0
    const forward = p.style === 1 ? 1 : -1
    const side = p.recoilSide || 1
    const strike = p.wind + p.lunge
    const sway = run * Math.sin(2 * Math.PI * stride)
    const bob = run * Math.cos(4 * Math.PI * (stride - 0.16))
    const breath = (1 - run) * (1 - shot.aim) * Math.sin(phase)
    const aim = Math.max(shot.aim, u.watch ? 0.85 : 0)
    const kneel = u.yielded && !u.freed ? 1 - roll : 0
    weapon.visible = !u.yielded && !u.freed && !p.stowed
    const empty = !weapon.visible
    if (plate) plate.group.visible = !empty
    const low = kneel ? 0.2 : Math.max(crouch * (1 - roll), 0.6 * buckle * (1 - 0.85 * roll))

    // The body topples from the ankles once the knees have given way.
    root.rotation.set(forward * 1.52 * roll + (forward > 0 ? 0.03 : 0), 0, side * (p.style === 2 ? 0.5 * roll * (1 - 0.4 * settled) : 0.12 * roll))
    root.rotation.order = 'YXZ'
    root.rotation.y = p.style === 2 ? side * 1.1 * smooth((p.fall - 0.05) / 0.7) : side * 0.18 * roll
    // The hips drop almost straight down and everything else hangs off them.
    pivot.set(0, at.Hips.y * kit.height, 0)
    const drop = Math.max(roll, 0.55 * buckle)
    root.position.copy(pivot).applyEuler(root.rotation).negate()
    root.position.y += T.MathUtils.lerp(at.Hips.y, forward > 0 ? 0.1 : 0.085, roll) * kit.height
    bounce = thud
    loose = limp
    root.position.z += -forward * -0.2 * drop
    undo.copy(root.quaternion).invert()

    const settle = legLength * (0.03 + 0.4 * low) + 0.035 * run + 0.014 * bob - 0.0035 * breath + 0.1 * buckle * (1 - roll)
    spin.Hips.copy(turnOf(0.1 * run + 0.12 * low, (empty ? 0 : -0.24) * (1 - run) + 0.16 * sway, 0.03 * sway))
    spot.Hips.copy(at.Hips)
    spot.Hips.y -= settle
    if (kneel) spot.Hips.y = T.MathUtils.lerp(spot.Hips.y, rest('LeftUpLeg', 'LeftLeg').length() + at.Hips.y - at.LeftUpLeg.y + 0.03, kneel)
    spot.Hips.x += 0.018 * sway
    spot.Hips.z -= 0.15 * p.hit + 0.03 * low

    // Standing soldiers blade the torso so both hands can reach the weapon.
    const lean = p.lean * 0.4
    const blade = empty ? 0 : -turned * (1 - 0.3 * run - (hold.stance === 'hip' ? 0 : 0.25 * (1 - aim))) * (1 - limp)
    turnOf(0.06 + 0.4 * p.lunge + 0.24 * run + 0.2 * low + 0.05 * aim - 0.62 * p.hit - shot.kick * spec.climb * 0.5 +
      0.3 * buckle * (1 - 1.3 * roll) + 0.1 * reload.lift, blade - 0.13 * sway + 0.5 * p.swing + side * 0.7 * p.hit + 0.1 * reload.lift,
      0.04 * sway - lean - side * 0.3 * p.hit, torso)
    for (const [name, k] of [['Spine', 0.34], ['Spine1', 0.7], ['Spine2', 1]] as const) {
      follow(name)
      spin[name].copy(spin.Hips).slerp(torso, k)
    }
    turnOf((forward > 0 ? -0.35 * roll + 0.5 * late : 0.55 * roll - 0.6 * late) + 0.1 * low - p.pitch * 0.7 + 0.1 * aim + 0.36 * reload.lift + 0.4 * p.flinch - 0.45 * p.hit + 0.3 * buckle * (1 - 1.8 * roll),
      0.1 * Math.sin(phase * 0.37) * (1 - aim) * (1 - run) - 0.09 * aim + side * 0.3 * p.hit - 0.3 * p.swing,
      (hold.stance === 'shoulder' ? -0.2 : 0) * aim - lean * 0.5, gaze)
    follow('Neck')
    spin.Neck.copy(torso).slerp(gaze, 0.55)
    follow('Head')
    // Cheek down to the stock.
    if (hold.stance === 'shoulder') spot.Head.add(joint.set(-0.024, -0.03, 0.035).multiplyScalar(M * aim).applyQuaternion(torso))
    spin.Head.copy(gaze)

    for (const s of [1, -1]) {
      const name = s > 0 ? 'Left' : 'Right'
      const hipName = name + 'UpLeg', kneeName = name + 'Leg', footName = name + 'Foot'
      follow(hipName)
      const hip = 0.451 - 0.15 * crouch - 0.036 * run - 0.014 * bob
      const leg = legPose(s, stride, run, crouch, hip)
      const bent = leg.thigh + leg.knee
      const lift = hip - bone * (Math.cos(leg.thigh) + Math.cos(bent)) - 0.061
      const reach = -bone * (Math.sin(leg.thigh) + Math.sin(bent))
      // Left foot leads while standing. The stance widens as it lowers.
      const stance = s * (0.055 + 0.05 * low) * (1 - run) * (1 - 0.8 * roll) + 0.02 * s * strike
      target.copy(at[footName])
      target.x += s * (0.012 + 0.03 * low) * (1 - run)
      target.y += Math.max(0, lift) / kit.height
      target.z += (run * reach) / kit.height + stance 
      const pitch = leg.thigh + leg.knee + leg.ankle
      target.y += Math.max(0, Math.sin(pitch)) * 0.05
      const upper = rest(hipName, kneeName), lower = rest(kneeName, footName)
      if (roll > 0 && !kneel) {
        // Boots stay on the deck while the body goes over, then slide out.
        planted.set(s * 0.1, at[footName].y * kit.height, s * 0.09 - forward * 0.12 * settled)
        planted.sub(root.position).applyQuaternion(undo).divideScalar(kit.height)
        rest3.set(target.x + s * (0.04 + 0.05 * p.style), at.Hips.y - legLength * (s > 0 ? 0.97 : 0.8), forward > 0 ? -0.02 : 0.02)
        target.lerp(planted.lerp(rest3, settled), Math.min(1, roll * 4))
      }
      if (kneel) target.set(spot[hipName].x + s * 0.02, T.MathUtils.lerp(target.y, 0.07, kneel), spot[hipName].z - lower.length() * 0.94 * kneel)
      pole.set(s * (0.14 + 0.2 * low), 0, 1)
      if (kneel) pole.set(s * 0.1, -0.4, 1)
      const end = bend(spot[hipName], target, upper.length(), lower.length(), pole, joint)
      spot[kneeName].copy(joint)
      spin[hipName].copy(carry(upper, front, v().subVectors(joint, spot[hipName]), pole))
      spin[kneeName].copy(carry(lower, front, v().subVectors(end, joint), pole))
      spot[footName].copy(end)
      turnOf(kneel ? 1.25 * kneel : pitch - 0.5 * roll, s * 0.14 * (1 - run) - 0.08 * (1 - run), 0, spin[footName])
    }

    // The gun. Aimed, the stock's in the shoulder (or it's at the hip, or at the end of an arm). Otherwise it's carried.
    const lift = reload.lift, hold$ = 1 - aim
    const at$ = between(ways.low, ways.go, run), chest = qa.copy(torso).multiply(turnOf(0, blade, 0, qb).invert()).clone()
    if (hold.stance === 'shoulder') {
      // Into the pocket of the shoulder first, and the grip's wherever that leaves it.
      turnOf(-p.pitch - shot.kick * spec.climb * 0.8, 0.02 * sway, -0.1 * lean, barrel)
      butt.set(-0.105, 0.222 + 0.01 * low, 0.075).multiplyScalar(M).applyQuaternion(torso).add(spot.Spine2)
      grip.set(0, 0, hold.stock * M - shot.kick * spec.recoil * 0.4).applyQuaternion(barrel).add(butt)
    } else if (hold.stance === 'hip') {
      turnOf(-p.pitch - shot.kick * spec.climb * 0.5 + 0.015 * breath, 0.02 * sway, 0, barrel)
      grip.set(-0.19, -0.33, 0.17).multiplyScalar(M).applyQuaternion(chest).add(spot.Spine2)
      grip.z -= shot.kick * spec.recoil * 0.4
    } else {
      // Out past the edge of the shield.
      turnOf(-p.pitch - shot.kick * spec.climb, 0, 0, barrel)
      grip.set(-0.17, 0.17, 0.46).multiplyScalar(M).applyQuaternion(chest).add(spot.Spine2)
      grip.z -= shot.kick * spec.recoil * 0.5
    }
    if (hold$ > 0) {
      rest3.fromArray(at$).multiplyScalar(M).applyQuaternion(chest).add(spot.Spine2)
      rest3.y += 0.004 * breath
      grip.lerp(rest3, hold$)
      barrel.slerp(turnOf(at$[3] - p.pitch * 0.5 + 0.02 * breath, at$[4] + 0.06 * sway, at$[5], qb), hold$)
    }
    // Knocked about, swung, or tipped up to be reloaded.
    turnOf(-0.5 * lift * (hold.stance === 'hip' ? 0.3 : 1) - 0.35 * p.wind - 0.5 * p.lunge + 0.3 * p.hit + 0.5 * buckle + 0.75 * roll, 1.15 * strike * (hold.stance === 'one' ? 0 : 1) + 0.25 * lift, -0.5 * lift * (hold.stance === 'hip' ? 0.2 : 1), qb)
    barrel.premultiply(qb)
    grip.add(joint.set(0, 0.05 * strike - 0.03 * lift, 0.24 * p.lunge - 0.07 * p.wind - 0.05 * lift * +(hold.stance === 'shoulder')))
    weapon.position.copy(grip)
    weapon.quaternion.copy(barrel)
    if (plate) {
      // Square to whatever's out there, and low enough to see over. It only swings aside to shoot.
      plate.group.quaternion.copy(turnOf(0.05 * run - 0.25 * p.hit + 0.06 * low, 0.1 + 0.3 * aim, 0, qb))
      plate.group.position.set(0.1 + 0.07 * aim, -0.15 - 0.08 * low, 0.4 + 0.1 * p.lunge / M).multiplyScalar(M).applyQuaternion(turnOf(0, 0.5 * p.swing, 0, qa)).add(spot.Spine2)
    }
    if (limp > 0) {
      // It clatters down beside them and stays where it stops.
      planted.set(-0.34 * side - 0.05, 0.035, 0.22 * -forward + 0.1)
      planted.sub(root.position).applyQuaternion(undo).divideScalar(kit.height)
      weapon.position.lerp(planted, limp)
      weapon.quaternion.slerp(turnOf(0, 0.9 * side, Math.PI / 2 * side, qb).premultiply(undo), limp)
      if (plate) {
        planted.set(0.3, 0.04, -forward * 0.25 + 0.15).sub(root.position).applyQuaternion(undo).divideScalar(kit.height)
        plate.group.position.lerp(planted, limp)
        plate.group.quaternion.slerp(turnOf(-Math.PI / 2 + 0.05, 0.5 * side, 0, qb).premultiply(undo), limp)
      }
    }

    for (const one of hands) {
      const { side: name, s, palm, f, n } = one
      const shoulder = name + 'Shoulder', armName = name + 'Arm', elbow = name + 'ForeArm', hand = name + 'Hand'
      follow(shoulder)
      spin[shoulder].copy(torso)
      follow(armName)
      const fingers = v(), normal = v(), held = s < 0 ? hold.right : hold.left
      let how: typeof slack = slack
      let wrist: T.Vector3
      const place = () => {
        fingers.normalize()
        normal.addScaledVector(fingers, -normal.dot(fingers)).normalize()
        spin[hand].copy(carry(f, n, fingers, normal))
        return target.clone().sub(v().subVectors(palm, at[hand]).applyQuaternion(spin[hand]))
      }
      if (kneel) {
        // Fingers laced behind the head.
        fingers.set(-s * 0.85, 0.35, -0.3)
        normal.set(-s * 0.1, 0.1, 1)
        target.set(s * 0.045, 0.115, -0.15).multiplyScalar(M).applyQuaternion(gaze).add(spot.Head)
        wrist = place()
        how = flat
      } else if (empty) {
        // Nothing in them, and swinging a bit so you can see that.
        fingers.set(-s * 0.08, -1, 0.2 - s * 0.35 * sway).applyQuaternion(torso)
        normal.set(-s, 0, -0.25).applyQuaternion(torso)
        target.set(s * (shoulderX + 0.05), shoulderY - 0.325, 0.03 - s * 0.13 * sway).sub(at.Spine2).applyQuaternion(torso).add(spot.Spine2)
        wrist = place()
      } else if (!held) {
        // The bar on the back of the shield.
        fingers.set(-0.25, -0.1, 1).applyQuaternion(plate!.group.quaternion)
        normal.set(-1, 0, -0.25).applyQuaternion(plate!.group.quaternion)
        target.set(0.012, 0, -0.06).multiplyScalar(M).applyQuaternion(plate!.group.quaternion).add(plate!.group.position)
        wrist = place()
        how = around
      } else {
        fingers.fromArray(held.fingers).applyQuaternion(weapon.quaternion)
        normal.fromArray(held.normal).applyQuaternion(weapon.quaternion)
        const spot$ = v().fromArray(held.at).multiplyScalar(M), put = (back: number) => target.set(spot$.x, spot$.y, spot$.z - back).applyQuaternion(barrel).add(grip)
        put(0)
        how = held
        if (s < 0) {
          // Nobody keeps a finger on the trigger until there's something to shoot.
          how = { ...held, index: between([0.12, 0.2, 0.15], held.index, Math.max(aim, shot.kick)) }
        } else if (reload.hold) {
          // Change magazines: receiver, belt, receiver.
          const cell = v().set(0.012, -0.03, 0.07).applyQuaternion(barrel).add(grip)
          const belt = v().set(0.1, at.Hips.y + 0.02, 0.085).sub(at.Hips).applyQuaternion(spin.Hips).add(spot.Hips)
          target.lerp(cell.lerp(belt, Math.max(reload.reach, reload.withdraw)), reload.hold)
          fingers.lerp(v().set(-0.25, -0.55, 0.8).applyQuaternion(torso), reload.hold)
          normal.lerp(v().set(-0.9, 0.3, 0).applyQuaternion(torso), reload.hold)
          how = mixed(held, { index: [0.7, 0.8, 0.4], grip: [0.8, 0.9, 0.5], thumb: [0.4, 0.3] }, reload.hold)
        }
        wrist = place()
        // Shorter arms take the handguard further back.
        if (s > 0 && !reload.hold && hold.stance === 'shoulder') {
          const span = (rest(armName, elbow).length() + rest(elbow, hand).length()) * 0.985, all = spot$.z * 0.84
          const far = (back: number) => {
            put(back)
            wrist = place()
            return wrist.distanceTo(spot[armName]) > span
          }
          if (far(0)) {
            let near = 0.01
            while (near < all && far(near)) near += 0.01
            // Exactly as far as it has to go, or the hand ticks along the gun as they move.
            for (let i = 0, step = 0.005; i < 6; i++, step /= 2) near += far(near - step) ? 0 : -step
            far(near)
          }
        }
      }
      const upper = rest(armName, elbow), lower = rest(elbow, hand)
      if (limp > 0 && !kneel) {
        // Arms trail behind the fall and land wherever they land.
        const up = p.style === 2 ? (s === side ? 0.9 : 0.1) : s > 0 ? 0.55 : 0.05
        rest3.set(s * (0.3 - 0.1 * up), -0.34 + 0.55 * up + 0.3 * Math.sin(Math.PI * roll), forward * (0.02 - 0.24 * Math.sin(Math.PI * roll)))
        rest3.applyQuaternion(torso).add(spot[armName])
        wrist.lerp(rest3, limp)
        // An arm lands on the floor with the rest of them, not through it.
        const height = (at: T.Vector3) => joint.copy(at).multiplyScalar(kit.height).applyQuaternion(root.quaternion).y + root.position.y
        const under = Math.min(0.04, height(spot.Spine2) - 0.08) - height(wrist)
        if (under > 0) wrist.add(joint.set(0, under / kit.height, 0).applyQuaternion(undo))
      }
      pole.set(s * (hold.stance === 'hip' && !empty ? 0.8 : 0.5), -1, -0.35 + 0.2 * run)
      if (kneel) pole.set(s, 0.1, 0.15)
      const end = bend(spot[armName], wrist, upper.length(), lower.length(), pole, joint)
      spot[elbow].copy(joint)
      const line = v().subVectors(end, joint)
      spin[armName].copy(carry(upper, back, v().subVectors(joint, spot[armName]), pole))
      spin[elbow].copy(carry(lower, back, line, pole)).slerp(carry(lower, n, line, normal), 0.45)
      follow(hand)
      close(one, limp > 0 ? mixed(how, slack, limp) : how)
    }

    for (const name of order) {
      bones[name].position.copy(spot[name])
      bones[name].quaternion.copy(spin[name])
    }
    if (ray) ray.visible = !!u.watch && !u.suppressed && !u.yielded && p.fall <= 0 && run < 0.1
    return muzzle
  }
  // However they go down, they come to rest on whatever part of them is lowest, and so does what they dropped.
  let rested: [number, number] | undefined
  const land = (floor: number, fall: number) => {
    const scale = holder.scale.y
    if (fall < 1) rested = undefined
    const [up, gun] = rested ?? (() => {
      const lift = Math.max(0, floor - lowest(flesh)) * smooth(fall / 0.1), drop = -lift * loose
      return [lift / scale + bounce, (drop + (weapon.visible ? Math.max(0, floor - lowest(arms) - lift - drop) * smooth(fall / 0.1) : 0)) / scale]
    })()
    if (fall >= 1) rested ??= [up, gun]
    holder.position.y += up * scale
    weapon.position.add(joint.set(0, gun / kit.height, 0).applyQuaternion(undo))
    holder.updateMatrixWorld(true)
  }
  return { holder, animate, land }
}

export function soldier(u: Unit) {
  const kind = mechanical(u)
  if (kind) return robot(kind, () => !u.hostile, { fill, outline }, thin)
  return files(u).every(bodyOf) ? biped(u, kitOf(u)) : undefined
}
