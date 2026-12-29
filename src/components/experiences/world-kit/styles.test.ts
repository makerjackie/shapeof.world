import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

/** Commas inside :is(), :has() or :not(), however deep, do not start another selector. */
function topLevel(selectors: string) {
  const parts = ['']
  let depth = 0
  for (const letter of selectors) {
    if (letter === '(') depth += 1
    if (letter === ')') depth -= 1
    if (letter === ',' && depth === 0) parts.push('')
    else parts[parts.length - 1] += letter
  }
  return parts
}

/**
 * Preloading another world also loads its CSS. A rule that only mentions
 * shared control classes would silently resize every other world's controls.
 * Keep world-specific selectors local or put the rule in world-kit instead.
 */
it('does not style the current World Kit from a neighbouring world bundle', () => {
  const root = resolve(import.meta.dirname, '../worlds')
  const unscoped: string[] = []
  for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!path.endsWith('.css')) continue
    const css = readFileSync(resolve(root, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const [, selectors] of css.matchAll(/(?:^|[{}])\s*([^{}]*\.wk\b[^{}]*)\s*\{/gm)) {
      for (const selector of topLevel(selectors)) {
        if (!selector.includes('.wk') || selector.includes('data-world-id')) continue
        const names = Array.from(selector.matchAll(/\.([a-zA-Z][\w-]*)/g), m => m[1])
        if (names.length && names.every(name => /^(wk\b|is-|has-|experience-)/.test(name))) {
          unscoped.push(path + ' → ' + selector.trim())
        }
      }
    }
  }
  expect(unscoped).toEqual([])
})
