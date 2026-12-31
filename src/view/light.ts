import * as T from 'three'

// A dark workshop with a few strip lights, seen only in reflections. From Rangers.
export function workshop(renderer: T.WebGLRenderer) {
  const room = new T.Scene()
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, glow: number) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(glow), side: T.DoubleSide }))
    mesh.position.set(x, y, z)
    room.add(mesh)
  }
  box(20, 10, 20, 0, 3, 0, 0x2b3138, 1)
  box(20, 0.1, 20, 0, -1.9, 0, 0x191613, 1)
  for (const x of [-5, 0, 5]) box(0.8, 0.1, 9, x, 7.6, 0, 0xffe6c4, 9)
  box(0.1, 1.2, 8, -9.6, 3, 0, 0x7fb4e0, 4)
  box(8, 0.8, 0.1, 0, 2, 9.6, 0xff9a55, 3)
  const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, 0.03).texture
  maker.dispose()
  return map
}
