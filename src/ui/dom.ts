export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html) e.innerHTML = html
  return e
}
// One listener for everything of a kind, however often it's redrawn.
export const on = (root: HTMLElement, what: string, fn: (b: HTMLElement, e: MouseEvent) => void) =>
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest(what) as HTMLElement | null
    if (b && root.contains(b)) fn(b, e)
  })
const paths: Record<string, string> = {
  left: 'M9 5L4 10l5 5M4 10h10a6 6 0 0 1 6 6v3', right: 'M15 5l5 5-5 5M20 10H10a6 6 0 0 0-6 6v3',
  shoot: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 2v6M12 16v6M2 12h6M16 12h6', knife: 'M5 19l4-4M8 12l4 4L21 5l-2-1z', blast: 'M12 8a6 6 0 1 0 0 12 6 6 0 0 0 0-12M15 9l2-3 3 1M20 2v2', slip: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6M4 20L20 4',
  suppress: 'M4 7h9M4 12h13M4 17h9M17 4l4 3-4 3M17 14l4 3-4 3', hack: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', patch: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z', watch: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
  take: 'M4 9h16v11H4zM12 2v10M8 8l4 4 4-4', seize: 'M7 12a4 4 0 1 1 0 .1M17 12a4 4 0 1 1 0 .1M11 12h2', talk: 'M4 5h16v11h-9l-5 4v-4H4z',
  hunker: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', carry: 'M12 3v10M8 7l4-4 4 4M5 13v7h14v-7', drop: 'M12 3v10M8 9l4 4 4-4M5 15v5h14v-5', use: 'M5 13l4 4L19 6', free: 'M7 11V8a5 5 0 0 1 9.500-2M5 11h14v9H5z', leave: 'M13 4h7v16h-7M4 12h11M11 8l4 4-4 4',
}
export const icon = (id: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[id] ?? ''}"/></svg>`
