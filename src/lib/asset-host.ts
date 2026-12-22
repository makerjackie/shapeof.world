/**
 * A copy of everything under /assets/ on servers inside mainland China, where
 * the main site is slow to reach. The page itself always comes from shapeof.world.
 * Overview: WORLDS.md. Server side: src/worker/china-assets.ts.
 */
export const CHINA_ASSET_HOST = 'https://sow-assets.01mvp.cn'

declare global {
  /** Set by the page for visitors who load from the copy; absent for everyone else. */
  var __assets: string | undefined
}

/**
 * Only for paths that arrive as data, such as `world.poster`. A path written in
 * the code as '/assets/…' is handled by the build (scripts/lib/china-assets-plugin.mjs).
 */
export function assetUrl<Path extends string | null | undefined>(path: Path): Path {
  return (globalThis.__assets && path?.startsWith('/assets/') ? globalThis.__assets + path : path) as Path
}
