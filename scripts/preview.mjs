// Turns a build into a page that can be published as a Claude artifact, in `preview/`. Those pages can't serve .glb or .bin files,
// so each model is kept as text beside the page and turned back into a model as it's fetched.
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
rmSync('preview', { recursive: true, force: true })
cpSync('dist', 'preview', { recursive: true })
for (const name of readdirSync('preview', { recursive: true })) {
  if (!/\.(glb|bin)$/.test(name)) continue
  writeFileSync(`preview/${name}.json`, JSON.stringify({ model: readFileSync(`preview/${name}`).toString('base64') }))
  rmSync(`preview/${name}`)
}
const shim = `<script>
{
  const real = window.fetch.bind(window)
  window.fetch = async (what, how) => {
    const url = typeof what === 'string' ? what : what.url ?? String(what)
    if (!/\\.(glb|bin)$/.test(url)) return real(what, how)
    const answer = await real(url + '.json')
    if (!answer.ok) return answer
    const text = atob((await answer.json()).model), bytes = new Uint8Array(text.length)
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
    return new Response(bytes, { headers: { 'content-type': 'model/gltf-binary' } })
  }
}
</script>
`
writeFileSync('preview/index.html', readFileSync('preview/index.html', 'utf8').replace('<script type="module"', shim + '<script type="module"'))
