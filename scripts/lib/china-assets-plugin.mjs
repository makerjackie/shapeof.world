import { parseAst } from 'vite'

/**
 * Lets the browser build load /assets/ from another host chosen by the page
 * (src/lib/asset-host.ts). Worlds keep writing '/assets/…' and need no helper.
 */
const HOST = '(globalThis.__assets||"")'
const COMPARES = new Set(['startsWith', 'endsWith', 'includes', 'indexOf', 'replace', 'split', 'match'])

/** Files the build itself names: chunks, styles and imported pictures. */
export function builtUrl(filename, { hostType, ssr }) {
  if (ssr || hostType !== 'js') return undefined
  // A browser only starts workers that come from the page's own address.
  if (/\bworker-[^/]*\.js$/u.test(filename)) return { runtime: `(location.origin+${JSON.stringify(`/${filename}`)})` }
  return { runtime: `(${HOST}+${JSON.stringify(`/${filename}`)})` }
}

/** '/assets/…' written in the code. */
export function pointAssets(code) {
  if (!code.includes('/assets/')) return null
  const edits = []
  const visit = (node, parent, key) => {
    if (!node || typeof node.type !== 'string') return
    if (node.type === 'Literal' && typeof node.value === 'string' && node.value.startsWith('/assets/') && isValue(parent, key)) {
      edits.push([node.start, `(${HOST}+`], [node.end, ')'])
    }
    if (node.type === 'TemplateLiteral' && node.quasis[0].value.raw.startsWith('/assets/') && isValue(parent, key)) {
      edits.push([node.quasis[0].start, `\${${HOST}}`])
    }
    for (const [name, value] of Object.entries(node)) {
      if (Array.isArray(value)) for (const child of value) visit(child, node, name)
      else if (value && typeof value === 'object') visit(value, node, name)
    }
  }
  visit(parseAst(code), null, null)
  if (!edits.length) return null
  let result = code
  for (const [at, text] of edits.sort((a, b) => b[0] - a[0])) result = result.slice(0, at) + text + result.slice(at)
  return result
}

function isValue(parent, key) {
  if (key === 'source' || key === 'quasi' || (key === 'key' && !parent.computed)) return false
  if (parent.type === 'BinaryExpression') return parent.operator === '+'
  return !(key === 'arguments' && COMPARES.has(parent.callee?.property?.name))
}

/** @returns {import('vite').Plugin} */
export function chinaAssets() {
  return {
    name: 'china-assets',
    apply: 'build',
    enforce: 'post',
    applyToEnvironment: (environment) => environment.name === 'client',
    transform(code, id) {
      if (id.includes('/node_modules/')) return null
      const pointed = pointAssets(code)
      return pointed === null ? null : { code: pointed, map: null }
    },
  }
}
