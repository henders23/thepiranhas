import * as T from 'three'

// Where a marksman's looking. It's there for as long as they've a shot in hand.
export function beam() {
  const length = 3.2, geo = new T.BoxGeometry(0.006, 0.006, length, 1, 1, 6).translate(0, 0, length / 2), at = geo.attributes.position
  geo.setAttribute('color', new T.BufferAttribute(new Float32Array(Array.from({ length: at.count * 3 }, (_, i) => (i % 3 ? 0.08 : 1) * Math.max(0, 1 - at.getZ(Math.floor(i / 3)) / length))), 3))
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false }))
  m.frustumCulled = false
  return m
}
