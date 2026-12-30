import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { builtUrl, chinaAssets } from './scripts/lib/china-assets-plugin.mjs'
import { worldLoadManifest } from './scripts/lib/world-load-manifest.mjs'
import release from './src/data/web-release.json'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { defineConfig, type Plugin } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Cloudflare can evaluate this config more than once in the same build.
// Keep the client define and the emitting plugin on one build identifier.
const worldLoadBuildId = process.env.SHAPE_WORLD_LOAD_BUILD_ID ??= randomUUID()
const worldLoadDirectory = `generated/world-loads/${worldLoadBuildId}`

const ownClaudeDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '.claude')
function isOwnClaudeDir(file: string) {
  const resolved = path.resolve(file)
  return resolved === ownClaudeDir || resolved.startsWith(ownClaudeDir + path.sep)
}

/**
 * Large world files live in R2, not in Git. A checkout that does not have them in
 * public/assets/<world>/v<n>/ downloads the published ones once into .local/, so
 * every world runs locally.
 */
const publishedWorldFiles: Plugin = {
  name: 'published-world-files',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use(async (request, response, next) => {
      const file = request.url?.match(/^\/assets\/([a-z0-9-]+\/v\d+\/[A-Za-z0-9/_-][A-Za-z0-9/._-]*)(?:\?|$)/)?.[1]
      if (!file || file.includes('..') || existsSync(path.join(server.config.publicDir, 'assets', file))) return next()
      const saved = path.join(server.config.root, '.local/world-files', file)
      try {
        if (!existsSync(saved)) {
          const published = await fetch(`https://shapeof.world/assets/${file}`)
          if (!published.ok) return next()
          await mkdir(path.dirname(saved), { recursive: true })
          await writeFile(saved, Buffer.from(await published.arrayBuffer()))
        }
        const type = { glb: 'model/gltf-binary', json: 'application/json', mp3: 'audio/mpeg', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp', wasm: 'application/wasm' }[path.extname(file).slice(1)]
        response.setHeader('content-type', type ?? 'application/octet-stream')
        response.end(await readFile(saved))
      } catch { next() }
    })
  },
}

export default defineConfig(({ command }) => ({
  define: {
    __WORLD_LOAD_BASE__: JSON.stringify(command === 'build' ? `/${worldLoadDirectory}/` : ''),
    __WEB_BUILD__: JSON.stringify({
      version: release.version,
      commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      channel: command === 'build' ? 'production' : 'local',
    }),
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: ['terminal.local'],
    // Local release copies contain their own tsconfig and HTML. Watching them
    // restarts the live site while unrelated packaging jobs are running.
    // Agent worktrees under .claude/ are whole copies of the repo; watching them
    // restarts this server every time another session edits a file. Only this
    // checkout's own .claude/ is ignored: a server started inside a worktree
    // (whose path itself contains .claude/) must still watch its own files.
    watch: { ignored: ['**/.local/**', '**/.scratch/**', '**/private/**', '**/films/**', '**/apps/mobile/**', isOwnClaudeDir] },
  },
  experimental: { renderBuiltUrl: builtUrl },
  resolve: {
    tsconfigPaths: true,
  },
  optimizeDeps: {
    // @mujoco/mujoco (humanoid-robot) is an Emscripten ES module that fetches its separate
    // mujoco.wasm from next to itself. Pre-bundling would move the JS into .vite/deps without
    // the wasm and re-optimise mid-session, so the dev server serves it unbundled.
    exclude: ['@mujoco/mujoco'],
  },
  build: {
    // A world's data has to stay a file of its own. Vite writes small ones into the script as a
    // data: address, and the site's security rules refuse to fetch those once it is live.
    assetsInlineLimit: (file) => (/\.(?:json|bin|wasm|glb|gltf|csv|txt)$/u.test(file) ? false : undefined),
  },
  environments: {
    client: { build: { manifest: true } },
    ssr: {
      build: {
        // Vite leaves SSR unminified by default. The Worker ships these chunks,
        // so minify them too while retaining private maps for error diagnosis.
        minify: 'oxc',
        sourcemap: true,
      },
    },
  },
  plugins: [
    publishedWorldFiles,
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      outputStructure: 'message-modules',
      // The address is the language. Who gets which address: src/worker/language.ts.
      strategy: ['url', 'baseLocale'],
      urlPatterns: [
        {
          pattern: '/',
          localized: [
            ['zh', '/zh'],
            ['en', '/'],
          ],
        },
        {
          pattern: '/:path(.*)?',
          localized: [
            ['zh', '/zh/:path(.*)?'],
            ['en', '/:path(.*)?'],
          ],
        },
      ],
      routeStrategies: [
        { match: '/api/:path(.*)?', exclude: true },
      ],
    }),
    tailwindcss(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    viteReact(),
    chinaAssets(),
    worldLoadManifest(worldLoadDirectory),
  ],
}))
