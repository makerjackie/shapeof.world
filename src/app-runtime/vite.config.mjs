/**
 * Builds the worlds chosen for the phone and tablet app from this website's own source, as one folder of files that
 * runs without a network. Started by apps/mobile/scripts/export-runtime.mjs, which also adds the pictures and models
 * the worlds fetch by address.
 */
import { readFileSync } from 'node:fs'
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
  worker: { format: 'es' },
  plugins: [appWorlds(), viteReact()],
})
