// Job and facility symbols, drawn on a 24 by 24 grid.
const lines: Record<string, string> = {
  sabotage: 'M12 3l2.200 5.300L19.500 6l-2.200 5.300 4.200 3.700-5.600.300L15 21l-3-4.400L9 21l-.900-5.700L2.500 15l4.200-3.700L4.500 6l5.300 2.300z',
  heist: 'M4 9.500h16V20H4zM8 9.500V6a4 4 0 0 1 8 0v3.500M12 13v3.500',
  prison: 'M4 4h16v16H4zM9 4v16M15 4v16M4 12h16',
  assassination: 'M12 5.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M12 2v5M12 17v5M2 12h5M17 12h5',
  convoy: 'M2.500 7H14v9.500H2.500zM14 10.500h4l3.500 3.200v2.800H14M7 16.500a2 2 0 1 0 .010 0M17.500 16.500a2 2 0 1 0 .010 0',
  hijack: 'M12 12v9M8 21h8M12 9.500a2 2 0 1 0 .010 0M7.500 7a6.300 6.300 0 0 0 0 8.500M16.500 7a6.300 6.300 0 0 1 0 8.500M4.500 4.200a10.500 10.500 0 0 0 0 14M19.500 4.200a10.500 10.500 0 0 1 0 14',
  defence: 'M12 2.500l8 3v6c0 5-3.300 8.300-8 10-4.700-1.700-8-5-8-10v-6zM12 8v4.500M12 16v.200',
  boarding: 'M5 21V4h9v17M14 12H22M18.500 8.500L22 12l-3.500 3.500M10.500 12v1.500',
  core: 'M12 2.500l8.300 4.750v9.500L12 21.500l-8.300-4.750v-9.500zM12 8l3.500 2v4L12 16l-3.500-2v-4z',
  strike: 'M6 3v7a6 6 0 0 0 12 0V3M12 16v5M8 21h8M3 6h6M15 6h6',
  factory: 'M3 20V10l5.500 3.500V10l5.500 3.500V4h4.500l1.500 16zM7 17h1M12 17h1',
  tower: 'M12 9v12M8.500 21L12 9l3.500 12M12 7.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M7.500 10a5.500 5.500 0 0 1 0-8M16.500 10a5.500 5.500 0 0 0 0-8',
  barracks: 'M3 20V11l9-7 9 7v9zM9.500 20v-6h5v6',
}
export const glyph = (kind: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${lines[kind] ?? 'M12 4a8 8 0 1 0 .010 0'}"/></svg>`
