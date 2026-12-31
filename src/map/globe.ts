import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { free, type Campaign, type Op, type Region } from '../rules/campaign.ts'
import { places } from '../rules/world.ts'
import { baseStyle, hatch, water } from './style.ts'

maplibregl.setWorkerUrl(new URL('maplibre/maplibre-gl-worker.mjs', document.baseURI).href)

// The planet. How the regions, frontiers and hover work follows AtlasMap in The War Atlas (Yanqing Cheng, MIT licence).
const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`
const theirs = [178, 40, 26], mine = [62, 190, 170], between = [176, 128, 70]
export const colorOf = (r: Region) => (r.grip > 50 ? mix(between, theirs, (r.grip - 50) / 50) : mix(mine, between, r.grip / 50))
const glyphs: Record<string, string> = {
  sabotage: '<path d="M12 3v4M12 7a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 4l3-2"/>', heist: '<path d="M4 8h16v11H4zM8 8V5h8v3M12 12v3"/>', prison: '<path d="M4 4h16v16H4zM9 4v16M15 4v16"/>',
  assassination: '<circle cx="12" cy="12" r="6"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>', convoy: '<path d="M2 7h12v9H2zM14 10h5l3 3v3h-8zM6 18.500h.01M18 18.500h.01"/>', defence: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', hijack: '<path d="M12 9v12M8 21h8M7 12a6 6 0 0 1 0-8M17 4a6 6 0 0 1 0 8M12 7h.01"/>', core: '<path d="M12 2l9 5v10l-9 5-9-5V7zM12 8v8M8 12h8"/>', boarding: '<path d="M4 20L20 4M14 4h6v6"/>',
}
export const glyph = (kind: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${glyphs[kind] ?? ''}</svg>`

export class Globe {
  readonly map: maplibregl.Map
  private ids = new Map<string, number>()
  private edges: { id: number; a: string; b: string }[] = []
  private marks: maplibregl.Marker[] = []
  private hover?: number
  private ready = false
  private war?: Campaign
  private chosen = ''
  private moved = 0
  onPick?: (region: string) => void
  onJob?: (op: Op) => void
  constructor(box: HTMLElement) {
    this.map = new maplibregl.Map({ container: box, style: baseStyle(), center: [-30, 12], zoom: this.home(), minZoom: 0.6, maxZoom: 5.5, attributionControl: { compact: true }, renderWorldCopies: false, fadeDuration: 0 })
    this.map.dragRotate.disable()
    this.map.keyboard.disable()
    this.map.on('load', () => {
      box.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show')
      void this.fill()
    })
    this.map.on('error', () => {})
  }
  private home = () => Math.log2(Math.min(innerWidth * 0.47, innerHeight * 0.78) / 163)
  private async fill() {
    const [regions, borders, rivers, lakes] = await Promise.all(['regions', 'borders', 'rivers', 'lakes'].map((f) => fetch(`geo/${f}.json`).then((r) => r.json())))
    const m = this.map
    regions.features.forEach((f: { id: number; properties: { region: string } }) => this.ids.set(f.properties.region, f.id))
    this.edges = borders.features.map((f: { id: number; properties: { a: string; b: string } }) => ({ id: f.id, ...f.properties }))
    for (const [id, data] of Object.entries({ lakes, rivers, regions, borders })) m.addSource(id, { type: 'geojson', data })
    m.addLayer({ id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': water } })
    m.addLayer({ id: 'rivers', type: 'line', source: 'rivers', paint: { 'line-color': '#2c5464', 'line-opacity': 0.6, 'line-width': 0.6 } })
    m.addImage('hatch', hatch('rgba(120,240,215,0.85)', 8, 2), { pixelRatio: 2 })
    const state = (k: string, or: unknown) => ['coalesce', ['feature-state', k], or] as never
    m.addLayer({ id: 'hold', type: 'fill', source: 'regions', paint: { 'fill-color': state('color', '#333'), 'fill-opacity': state('opacity', 0.45), 'fill-antialias': false } })
    m.addLayer({ id: 'cells', type: 'fill', source: 'regions', paint: { 'fill-pattern': 'hatch', 'fill-opacity': state('cell', 0) } })
    m.addLayer({ id: 'frontier', type: 'line', source: 'borders', layout: { 'line-join': 'round' }, paint: { 'line-color': '#0a0c0e', 'line-width': 1.6, 'line-opacity': 0.9 } })
    m.addLayer({ id: 'hot', type: 'line', source: 'regions', paint: { 'line-color': '#f4ead8', 'line-width': state('width', 0) } })
    m.on('mousemove', 'hold', (e) => this.over(e.features?.[0]?.id as number))
    m.on('mouseleave', 'hold', () => this.over(undefined))
    m.on('click', 'hold', (e) => this.onPick?.(e.features![0].properties.region))
    this.ready = true
    if (this.war) this.show(this.war)
  }
  private over(id?: number) {
    if (id === this.hover) return
    const was = this.hover
    this.hover = id
    this.map.getCanvas().style.cursor = id === undefined ? '' : 'pointer'
    for (const v of [was, id]) if (v !== undefined) this.ring(v)
  }
  private ring(id: number) {
    this.map.setFeatureState({ source: 'regions', id }, { width: id === this.ids.get(this.chosen) ? 2.6 : id === this.hover ? 1.3 : 0 })
  }
  show(c: Campaign) {
    this.war = c
    if (!this.ready) return
    for (const r of c.regions) {
      const id = this.ids.get(r.id)
      if (id !== undefined) this.map.setFeatureState({ source: 'regions', id }, { color: colorOf(r), opacity: free(r) ? 0.62 : 0.34 + r.grip * 0.002, cell: r.cell ? 0.12 + r.cell.strength * 0.05 : 0 })
    }
    for (const m of this.marks) m.remove()
    this.marks = []
    for (const r of c.regions) {
      const el = document.createElement('button'), op = c.ops.find((o) => o.region === r.id)
      el.className = 'pin' + (op ? ' job' + (op.kind === 'defence' || op.kind === 'core' ? ' hot' : '') : '')
      el.setAttribute('aria-label', places[r.id].name)
      el.innerHTML = `${op ? `<i>${glyph(op.kind)}</i>` : ''}<b>${places[r.id].name}</b>${r.cell ? `<u style="--n:${Math.round(r.cell.strength) * 10}%"></u>` : ''}`
      el.onclick = (e) => {
        e.stopPropagation()
        op ? this.onJob?.(op) : this.onPick?.(r.id)
      }
      this.marks.push(new maplibregl.Marker({ element: el, opacityWhenCovered: '0' }).setLngLat(places[r.id].at).addTo(this.map))
    }
  }
  choose(id: string, go = true) {
    const was = this.chosen
    this.chosen = id
    if (this.ready) for (const v of [was, id]) if (this.ids.has(v)) this.ring(this.ids.get(v)!)
    if (go && id) this.map.flyTo({ center: places[id].at, zoom: Math.max(this.map.getZoom(), this.home()), duration: 900 })
  }
  resize() {
    this.map.resize()
    if (!this.moved++) this.map.jumpTo({ zoom: this.home() })
  }
}
