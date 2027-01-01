import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { siteFinish, siteFragment, siteLight, siteUniforms, siteVertex } from './deckLight.ts'

// The robots' bodies. They're shaped and painted in Blender (scripts/robots), and this takes what comes out of there:
// one mesh with every corner held by one bone, and three pictures. Everything about how they move is in robots.ts.
export type Body = { geometry: T.BufferGeometry; bones: string[]; reach: number; lists: number[]; sheets: Record<Sheet, T.Texture> }
const sheetNames = ['colour', 'relief', 'mix'] as const
type Sheet = (typeof sheetNames)[number]
const bodies = new Map<string, Body>()
// A slow machine gets its pictures at half the size, which is a quarter of the memory.
let small = true
const picture = async (kind: string, sheet: Sheet, half: boolean) => {
  const answer = await fetch(`robots/${kind}-${sheet}.webp`)
  if (!answer.ok) throw new Error(`No ${sheet} for the ${kind}`)
  const how: ImageBitmapOptions = { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, full = await createImageBitmap(await answer.blob(), how)
  if (!half || full.width <= 512) return full
  const less = await createImageBitmap(full, { ...how, imageOrientation: 'none', resizeWidth: full.width / 2, resizeHeight: full.height / 2, resizeQuality: 'high' })
  full.close()
  return less
}
export const bodyOf = (kind: string) => bodies.get(kind)
export async function loadBody(kind: string) {
  const half = small, [bytes, ...pictures] = await Promise.all([fetch(`robots/${kind}.bin`).then((r) => { if (!r.ok) throw new Error(`No ${kind}`); return r.arrayBuffer() }), ...sheetNames.map((s) => picture(kind, s, half)), MeshoptDecoder.ready])
  const long = new DataView(bytes).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, long))) as { bones: string[]; reach: number; corners: number; lists: number[]; packed: [number, number] }
  const n = head.corners, count = head.lists.reduce((a, b) => a + b, 0), rows = new Uint8Array(n * 16), order = new Uint8Array(count * 4), start = 4 + long
  MeshoptDecoder.decodeVertexBuffer(rows, n, 16, new Uint8Array(bytes, start, head.packed[0]))
  MeshoptDecoder.decodeIndexBuffer(order, count, 4, new Uint8Array(bytes, start + head.packed[0], head.packed[1]))
  const read = new DataView(rows.buffer), place = new Int16Array(n * 4), way = new Int8Array(n * 4), lie = new Uint16Array(n * 2), bone = new Uint8Array(n * 4), hold = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) (place[i * 4 + k] = read.getInt16(i * 16 + k * 2, true)), (way[i * 4 + k] = read.getInt8(i * 16 + 8 + k))
    for (let k = 0; k < 2; k++) lie[i * 2 + k] = read.getUint16(i * 16 + 12 + k * 2, true)
    bone[i * 4] = rows[i * 16 + 6]
    hold[i * 4] = 255
  }
  const geometry = new T.BufferGeometry(), put = (name: string, list: T.TypedArray, size: number, unit = true) => geometry.setAttribute(name, new T.BufferAttribute(list, size, unit))
  put('position', place, 4), put('normal', way, 4), put('uv', lie, 2), put('skinIndex', bone, 4, false), put('skinWeight', hold, 4)
  const all = new Uint32Array(order.buffer)
  geometry.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(all) : all, 1))
  const sheets = Object.fromEntries(sheetNames.map((s, i) => {
    const t = new T.Texture(pictures[i] as ImageBitmap)
    t.flipY = false
    t.colorSpace = s === 'colour' ? T.SRGBColorSpace : T.NoColorSpace
    t.anisotropy = 2
    t.needsUpdate = true
    return [s, t]
  })) as Record<Sheet, T.Texture>
  bodies.set(kind, { geometry, bones: head.bones, reach: head.reach, lists: head.lists, sheets })
  // The setting went up while this was on its way.
  if (half && !small) void sharpen(kind)
}
async function sharpen(kind: string) {
  const { sheets } = bodies.get(kind)!
  await Promise.all(sheetNames.map(async (s) => {
    const image = await picture(kind, s, false).catch(() => undefined)
    if (!image) return
    sheets[s].dispose()
    sheets[s].image = image
    sheets[s].needsUpdate = true
  }))
}
// Pictures only ever get better. Going back down would cost more than it saves.
export function fullSize(yes: boolean) {
  if (!yes || !small) return
  small = false
  for (const kind of bodies.keys()) void sharpen(kind)
}

// What it looks like. `power` is how lit its lights are, and `heatOf` how hot it's glowing in the gaps.
export type Look = { power: { value: number }; heatOf: { value: number } }
export function skin({ sheets }: Body, share: { fill: { value: number }; outline: { value: number }; side: { value: T.Color } }) {
  const look: Look = { power: { value: 1 }, heatOf: { value: 0 } }
  const mat = new T.MeshStandardMaterial({ map: sheets.colour, normalMap: sheets.relief, metalnessMap: sheets.mix, roughness: 1, metalness: 1, envMapIntensity: 1.25 })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, siteUniforms, share, look)
    shader.vertexShader = siteVertex(shader.vertexShader)
    shader.fragmentShader = siteFinish(siteLight(siteFragment(shader.fragmentShader)))
      .replace('#include <common>', '#include <common>\nuniform float power, heatOf, fill, outline;\nuniform vec3 side;')
      .replace('#include <map_fragment>', `#include <map_fragment>
// In one picture: how open it is to the sky, how much it's metal, and how much it's a lamp.
vec3 kept=texture2D(metalnessMap,vMetalnessMapUv).rgb;
vec4 relief=texture2D(normalMap,vNormalMapUv);
// Pale paint's toned down for the lights out here.
diffuseColor.rgb*=mix(mix(.95,.46,smoothstep(.05,.5,dot(diffuseColor.rgb,vec3(.3,.59,.11)))),1.,kept.b);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(relief.b,.08,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=kept.g;')
      .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]*;/g, 'vec3 mapN=vec3(relief.xy*2.-1.,0.); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy)));'))
      .replace('#include <emissivemap_fragment>', `float look=clamp(dot(normalize(vViewPosition),normal),0.,1.);
totalEmissiveRadiance+=diffuseColor.rgb*kept.b*power*(2.8+4.*look*look);
// A little help to stand out from the floor, and a thin edge in their colour.
totalEmissiveRadiance+=diffuseColor.rgb*(1.-kept.b)*fill*.5*(.5+.5*kept.r);
totalEmissiveRadiance+=side*outline*.4*kept.r*(1.-kept.g)*pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),4.);
totalEmissiveRadiance+=vec3(1.,.22,.04)*heatOf*smoothstep(.6,.15,kept.r)*1.2;`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=kept.r;
reflectedLight.indirectSpecular*=kept.r*kept.r;
reflectedLight.directDiffuse*=mix(.6,1.,kept.r);
#include <aomap_fragment>`)
  }
  mat.customProgramCacheKey = () => 'sculpt'
  return { mat, look }
}
