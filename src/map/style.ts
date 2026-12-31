import type { StyleSpecification } from 'maplibre-gl'

// The relief is The War Atlas's (Yanqing Cheng, MIT licence), re-inked colder and darker.
const tiles = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
export const water = '#0a1a24'
export function baseStyle(): StyleSpecification {
  return {
    version: 8,
    projection: { type: 'globe' },
    sky: { 'sky-color': '#05070a', 'horizon-color': '#1a3440', 'fog-color': '#081014', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.9, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 0.8, 8, 0] },
    sources: { dem: { type: 'raster-dem', tiles: [tiles], encoding: 'terrarium', tileSize: 256, maxzoom: 7, attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a> (Mapzen, SRTM, ETOPO1, GMTED)' } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#07141b' } },
      { id: 'relief', type: 'color-relief', source: 'dem', paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], -9000, '#03080c', -5000, '#06111a', -2500, '#081823', -600, '#0b202c', -60, '#0f2b38', -1, '#143644', 0, '#22261f', 150, '#282b24', 500, '#33332a', 1000, '#403d31', 1600, '#4e483b', 2400, '#5f574a', 3400, '#787067', 4600, '#a09b93', 6000, '#d5d1ca'] } },
      { id: 'hillshade', type: 'hillshade', source: 'dem', paint: { 'hillshade-shadow-color': 'rgba(3,3,3,0.85)', 'hillshade-highlight-color': 'rgba(255,240,215,0.2)', 'hillshade-accent-color': 'rgba(0,0,0,0.3)', 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 1, 0.55, 6, 0.35], 'hillshade-illumination-direction': 315 } },
    ],
  }
}
// Hatching for contested ground, drawn once. Also from The War Atlas.
export function hatch(color: string, size: number, width: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size * 2
  const g = c.getContext('2d')!
  g.strokeStyle = color
  g.lineWidth = width
  for (let i = -1; i < 3; i++) {
    g.beginPath()
    g.moveTo(i * size, size * 2)
    g.lineTo(i * size + size * 2, 0)
    g.stroke()
  }
  return g.getImageData(0, 0, size * 2, size * 2)
}
