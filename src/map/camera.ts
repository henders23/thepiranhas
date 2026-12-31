// Where you're looking from. Longitude and latitude in radians, north always up, and `size` is how big the
// planet is on screen: the radius of its disc in pixels. Nothing here touches the page, so it can be tested.
export type Vec = [number, number, number]
export type Spot = { lon: number; lat: number }
export type View = Spot & { size: number }

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const turn = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
export const onBall = ({ lon, lat }: Spot): Vec => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)]
export const spotOf = ([x, y, z]: Vec): Spot => ({ lon: Math.atan2(x, z), lat: Math.asin(clamp(y, -1, 1)) })
export const degrees = ([lon, lat]: readonly number[]): Spot => ({ lon: (lon * Math.PI) / 180, lat: (lat * Math.PI) / 180 })
export const apart = (a: Spot, b: Spot) => { const p = onBall(a), q = onBall(b); return Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)) }
// The highest and lowest you can look, so the pole never spins under you.
const top = 1.05

export class Camera {
  view: View = { lon: 0, lat: 0, size: 300 }
  width = 1
  height = 1
  mid: [number, number] = [0, 0]
  least = 200
  most = 1200
  get lens() { return this.height * 1.9 }
  // How far away the eye is, in planet radii.
  get far() { return Math.hypot(1, this.lens / this.view.size) }
  // Pixels for each radian of ground in the middle of the view.
  get scale() { return this.lens / (this.far - 1) }
  // World to eye: x right, y up, z towards you.
  toEye([x, y, z]: Vec): Vec {
    const { lon, lat } = this.view, cl = Math.cos(lon), sl = Math.sin(lon), cp = Math.cos(lat), sp = Math.sin(lat)
    const across = x * cl - z * sl, deep = x * sl + z * cl
    return [across, y * cp - deep * sp, y * sp + deep * cp]
  }
  toWorld([x, y, z]: Vec): Vec {
    const { lon, lat } = this.view, cl = Math.cos(lon), sl = Math.sin(lon), cp = Math.cos(lat), sp = Math.sin(lat)
    const up = y * cp + z * sp, deep = z * cp - y * sp
    return [x * cl + deep * sl, up, deep * cl - x * sl]
  }
  // `front` is above zero on the side facing you, and falls to zero at the horizon.
  project(p: Vec) {
    const [x, y, z] = this.toEye(p), k = this.lens / (this.far - z)
    return { x: this.mid[0] + x * k, y: this.mid[1] - y * k, front: z - 1 / this.far }
  }
  // The point on the planet under a pixel, as the eye sees it.
  under(px: number, py: number): Vec | undefined {
    const x = (px - this.mid[0]) / this.lens, y = (this.mid[1] - py) / this.lens, far = this.far
    const a = x * x + y * y + 1, root = far * far - a * (far * far - 1)
    if (root < 0) return
    const t = (far - Math.sqrt(root)) / a
    return [x * t, y * t, far - t]
  }
  spot(px: number, py: number) { const v = this.under(px, py); return v && spotOf(this.toWorld(v)) }
  // Turn the planet until this spot is under this pixel. False if it's too close to the edge to do that well.
  hold(at: Spot, px: number, py: number) {
    const v = this.under(px, py)
    if (!v || v[2] < 0.35) return false
    const reach = Math.hypot(v[1], v[2]), s = Math.sin(at.lat) / reach
    if (Math.abs(s) > 1) return false
    const lat = clamp(Math.asin(s) - Math.atan2(v[1], v[2]), -top, top)
    const deep = v[2] * Math.cos(lat) - v[1] * Math.sin(lat)
    this.view.lon = turn(at.lon - Math.atan2(v[0], deep))
    this.view.lat = lat
    return true
  }
  // Move by a number of pixels.
  slide(dx: number, dy: number) {
    const { view } = this
    view.lat = clamp(view.lat + dy / this.scale, -top, top)
    view.lon = turn(view.lon - dx / this.scale / Math.max(0.4, Math.cos(view.lat)))
  }
  zoomTo(size: number) { this.view.size = clamp(size, this.least, this.most) }
}

// A flight between two views: straight across the ground, pulling back a little on the long ones.
export function flight(from: View, to: View) {
  const a = onBall(from), b = onBall(to), far = apart(from, to), dip = Math.min(0.45, Math.max(0, far - 0.5) * 0.3)
  const time = 420 + 620 * Math.sqrt(far)
  return {
    time,
    at(part: number): View {
      const t = clamp(part, 0, 1), e = t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2, s = Math.sin(far)
      const p = (s < 1e-4 ? b : [0, 1, 2].map((k) => (a[k] * Math.sin((1 - e) * far) + b[k] * Math.sin(e * far)) / s)) as Vec
      const { lon, lat } = spotOf(p)
      return { lon, lat: clamp(lat, -top, top), size: Math.exp(Math.log(from.size) * (1 - e) + Math.log(to.size) * e - dip * Math.sin(Math.PI * e)) }
    },
  }
}
