/** Which files a built page can ask for, read from its own code: nobody has to keep a list. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const written = /["'`(](\/(?:assets|vendor|draco|generated)\/[^"'`()\s\\$?#]*)(\$\{|["'`)?#])/gu

/** Addresses as written: whole files, and beginnings that the code completes on the spot (`/assets/x/v1/` + name). */
export function addressesIn(text) {
  const files = new Set(), beginnings = new Set()
  for (const [, address, end] of text.matchAll(written)) {
    if (end !== '${' && /\.\w{2,7}$/u.test(address)) files.add(address)
    // A bare folder of the whole site says nothing about this page, and posters are added world by world.
    else if (address.split('/').length > 3 && !address.startsWith('/assets/posters/')) beginnings.add(address)
  }
  return { files, beginnings }
}

/**
 * Who needs what. Every built file has a name of its own, so a file that names another one can load it.
 * Returns the files of each world, starting from its entry; the page's own entry is where all of them end.
 */
export function readBuild(folder, worlds, entries) {
  const names = readdirSync(folder, { recursive: true }).map((name) => name.split(path.sep).join('/')).filter((name) => statSync(path.join(folder, name)).isFile() && !name.startsWith('.vite/'))
  const code = new Map(names.filter((name) => /\.(?:js|css|html)$/u.test(name)).map((name) => [name, readFileSync(path.join(folder, name), 'utf8')]))
  const byBase = new Map(names.map((name) => [path.posix.basename(name), name]))
  const links = new Map([...code].map(([name, text]) => [name, [...new Set([...text.matchAll(/[\w.@~-]+\.\w{2,7}/gu)].flatMap(([base]) => byBase.get(base) ?? []))].filter((other) => other !== name)]))
  const reach = (starts, stop) => {
    const seen = new Set(), next = [...starts]
    for (let name; (name = next.pop());) if (!seen.has(name) && !stop.has(name)) { seen.add(name); next.push(...links.get(name) ?? []) }
    return seen
  }
  const main = new Set(['index.html', ...links.get('index.html')])
  // The main script lists every world; following it from a world would reach all the others.
  const needs = new Map(worlds.map((id) => [id, reach(entries.get(id), main)]))
  return { names, code, main, needs }
}
