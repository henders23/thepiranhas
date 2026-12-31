import test from 'node:test'
import assert from 'node:assert/strict'
import { apart, Camera, degrees, flight, onBall, type Vec } from '../src/map/camera.ts'

const camera = (lon: number, lat: number, size = 300) => Object.assign(new Camera(), { width: 1440, height: 900, mid: [720, 440] as [number, number], view: { ...degrees([lon, lat]), size } })
const close = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} and ${b}`)

test('a pixel on the planet and the place under it agree', () => {
  for (const [lon, lat] of [[0, 0], [179, 40], [-120, -50]]) for (const [x, y] of [[720, 440], [600, 300], [850, 560]]) {
    const cam = camera(lon, lat), p = cam.project(onBall(cam.spot(x, y)!))
    close(p.x, x), close(p.y, y)
    assert.ok(p.front > 0)
  }
  assert.equal(camera(0, 0).spot(20, 20), undefined)
})
test('the disc is as big on screen as it says', () => {
  const cam = camera(0, 0, 300)
  assert.ok(cam.under(720 + 299, 440))
  assert.ok(!cam.under(720 + 301, 440))
})
test('ground you grab stays under the pointer, and so does the spot you zoom on', () => {
  const cam = camera(170, 20), at = cam.spot(700, 400)!
  assert.ok(cam.hold(at, 800, 470))
  let p = cam.project(onBall(at))
  close(p.x, 800), close(p.y, 470)
  for (const size of [340, 480, 700]) {
    cam.zoomTo(size)
    assert.ok(cam.hold(at, 800, 470))
    p = cam.project(onBall(at))
    close(p.x, 800), close(p.y, 470)
  }
})
test('dragging never tips you over the pole', () => {
  const cam = camera(0, 50)
  for (let i = 0; i < 200; i++) cam.slide(3, 40)
  assert.ok(cam.view.lat < 1.1 && Number.isFinite(cam.view.lon))
})
test('a flight starts and ends where it should, and goes the short way', () => {
  const from = { ...degrees([170, 10]), size: 300 }, to = { ...degrees([-160, 30]), size: 500 }, trip = flight(from, to)
  close(apart(trip.at(0), from), 0, 1e-4), close(apart(trip.at(1), to), 0, 1e-4), close(trip.at(1).size, 500, 1e-3)
  for (let t = 0; t <= 1; t += 0.1) assert.ok(apart(from, trip.at(t)) <= apart(from, to) + 1e-3)
  const still = flight(from, from).at(0.5)
  assert.ok([still.lon, still.lat, still.size].every(Number.isFinite))
  const there = onBall(trip.at(1)) as Vec
  close(Math.hypot(...there), 1)
})
