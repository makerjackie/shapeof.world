/**
 * Builds the worlds chosen for the phone and tablet app from this website's own source, as one folder of files that
 * runs without a network. Started by apps/mobile/scripts/export-runtime.mjs, which also adds the pictures and models
 * the worlds fetch by address.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = import.meta.dirname
const src = path.resolve(here, '..')
const catalog = JSON.parse(readFileSync(process.env.APP_RUNTIME_CATALOG, 'utf8'))

function appWorlds() {
  const name = 'virtual:app-worlds', id = `\0${name}`
  return {
    name: 'app-worlds',
    resolveId: (source) => (source === name ? id : undefined),
    load(source) {
      if (source !== id) return
      const entries = catalog.worlds.map((world) => {
        const { id: worldId, accent, poster, posterMobile, title, posterTitle, titleEn } = world
        const component = JSON.stringify(path.join(src, 'components/experiences/worlds', worldId, 'index.tsx'))
        const words = JSON.stringify(path.join(src, 'i18n/experience-en', `${worldId}.json`))
        return `${JSON.stringify(worldId)}: { ...${JSON.stringify({ id: worldId, accent, poster, posterMobile, title, posterTitle, titleEn })},
          load: () => Promise.all([import(${component}), import(${words})]).then(([world, words]) => ({ Renderer: world.worldRenderer, dictionary: words.default })) }`
      })
      return `export const worlds = {\n${entries.join(',\n')}\n}`
    },
  }
}

/** Everybody whose package ends up in the page, for the app's list of licences: packages.json, taken out by the export script. */
const packages = new Map()
function remember(file) {
  const [at] = file.replace(/^\0/u, '').split('?')
  if (!at.includes('/node_modules/')) return
  for (let folder = path.dirname(at); !folder.endsWith('node_modules') && folder !== '/'; folder = path.dirname(folder)) {
    const about = path.join(folder, 'package.json')
    if (!existsSync(about)) continue
    const { name, version, license, author } = JSON.parse(readFileSync(about, 'utf8'))
    if (!name || !version) continue
    if (packages.has(name)) return
    const text = readdirSync(folder).find((one) => /^(?:licen[cs]e|copying)/iu.test(one)), lines = text ? readFileSync(path.join(folder, text), 'utf8').split('\n') : []
    const copyright = lines.map((line) => line.replace(/^[\s/*#]+/u, '').trim()).filter((line) => /^(?:copyright\s+(?!notice|holder|owner|license|\[)|©)/iu.test(line)).slice(0, 3)
    packages.set(name, { name, version, license: lines.some((line) => /^\s*CC0 1\.0 Universal/u.test(line)) ? 'CC0-1.0' : typeof license === 'object' ? license.type : license, copyright: copyright.join('; ') || (typeof author === 'object' ? author.name : author) || '' })
    return
  }
}
const listPackages = (last) => ({
  name: 'app-packages',
  transform(_, id) { if (/\.css(?:$|\?)/u.test(id)) remember(id) },
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle)) for (const [id, { renderedLength }] of Object.entries(file.modules ?? {})) if (renderedLength > 0) remember(id)
    if (last) this.emitFile({ type: 'asset', fileName: 'packages.json', source: JSON.stringify([...packages.values()].sort((a, b) => a.name.localeCompare(b.name)), null, 1) })
  },
})

export default defineConfig({
  root: here,
  base: '/',
  // The export script copies only the files these worlds need.
  publicDir: false,
  define: { __WORLD_LOAD_BASE__: '""', __WEB_BUILD__: JSON.stringify({ version: 'app', commit: catalog.commit, channel: 'local' }) },
  resolve: {
    alias: [
      // The app counts nothing and reports nothing.
      { find: /^~\/lib\/analytics$/, replacement: path.join(here, 'analytics.ts') },
      { find: /^~\//, replacement: `${src}/` },
    ],
  },
  build: {
    outDir: process.env.APP_RUNTIME_OUT,
    emptyOutDir: true,
    // Which built file belongs to which world: read and removed by the export script.
    manifest: true,
    target: ['chrome107', 'safari16.4'],
    reportCompressedSize: false,
    // As on the website: a world's data stays a file of its own.
    assetsInlineLimit: (file) => (/\.(?:json|bin|wasm|glb|gltf|csv|txt)$/u.test(file) ? false : undefined),
  },
  worker: { format: 'es', plugins: () => [listPackages(false)] },
  plugins: [appWorlds(), viteReact(), listPackages(true)],
})
