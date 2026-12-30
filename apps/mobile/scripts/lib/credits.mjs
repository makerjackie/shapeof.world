/**
 * Who made what a world is built from, gathered from the notes the website already keeps next to its worlds and
 * files: SOURCE.md, SOURCES.md, NOTICE.md, ATTRIBUTION.md, sources.json. Every line that names a licence is taken, so a
 * credit cannot be forgotten; credits.json then says which of them only speak of our own work, and shortens the rest.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { readJson, site } from './pack.mjs'

const LICENCE = /CC[ -]?BY(?:-SA)?(?:[ -]\d\.\d)?|CC0(?: 1\.0)?|ODbL(?:[ -]1\.0)?|SIL OFL(?: 1\.1)?|SIL Open Font License(?: 1\.1)?|OFL(?:-1\.1)?|Apache-2\.0|BSD-[23]-Clause|\bMIT\b(?! 2\.|\/JAXA| Technology)|公有领域|[Pp]ublic domain|版权限制|可自由使用|Apache License 2\.0|NASA (?:公开录音|影片)|Seed Audio|OpenAI (?:Sound|image generation)/u
const NOTE = /^(?:SOURCES?|NOTICE|ATTRIBUTION)\.md$/u

const plain = (text) => text
  .replace(/!?\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/gu, '$1').replace(/<(https?:[^>]+)>/gu, '').replace(/\*\*|`/gu, '')
  .replace(/(?:（|\()?https?:\/\/\S+(?:）|\))?/gu, '').replace(/\s+/gu, ' ').replace(/\s+([，。；、：）,.;])/gu, '$1').trim()

/** The parts of a note that say one thing each: a table's row, a point of a list, a paragraph. */
function parts(markdown) {
  const found = []
  let open = null
  for (const line of markdown.split('\n')) {
    if (/^\s*\|/u.test(line)) {
      open = null
      if (!/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/u.test(line)) found.push(line)
    } else if (!line.trim() || /^#|^```/u.test(line)) open = null
    else if (/^\s*(?:[-*]|\d+\.)\s/u.test(line)) { open = found.length; found.push(line) }
    else if (open === null) { open = found.length; found.push(line) }
    else found[open] += ` ${line.trim()}`
  }
  return found
}

function say(part) {
  if (!/^\s*\|/u.test(part)) return plain(part.replace(/^\s*(?:[-*]|\d+\.)\s+/u, ''))
  return part.trim().replace(/^\||\|$/gu, '').split('|').map(plain).filter(Boolean).join(' · ')
}

const notesIn = (folder) => (existsSync(folder) ? readdirSync(folder, { recursive: true }).filter((name) => NOTE.test(path.basename(name)) && !/(?:^|\/)tools\//u.test(name)).map((name) => path.join(folder, name)) : [])

/** File names in a note, `mars-*` and `v2/` included, against the files a world really uses. */
function concerns(part, files) {
  const named = [...part.matchAll(/`([^`]+)`/gu)].map(([, name]) => name.replace(/^.*\//u, '').replace(/\.\w+$/u, '')).filter((name) => /^[\w*.-]+$/u.test(name) && name)
  if (!named.length) return true
  const own = files.map((file) => path.posix.basename(file).replace(/\.\w+$/u, ''))
  return named.some((name) => { const pattern = new RegExp(`^${name.replace(/[.]/gu, '\\.').replace(/\*/gu, '.*')}`, 'u'); return own.some((one) => pattern.test(one)) })
}

/** `files` are the addresses a world asks for; the notes next to shared ones count too, as far as they are about them. */
export function creditsOf(id, files, worldIds) {
  const own = path.join(site, 'src/components/experiences/worlds', id), notes = notesIn(own).map((note) => [note, null])
  for (const file of files) {
    const folder = path.posix.dirname(file), owner = file.split('/')[2]
    for (let at = folder; at.split('/').length > 2; at = path.posix.dirname(at)) {
      const names = existsSync(path.join(site, 'public', at)) ? readdirSync(path.join(site, 'public', at)).filter((name) => NOTE.test(name)) : []
      for (const name of names) notes.push([path.join(site, 'public', at, name), files.filter((other) => other.startsWith(at))])
      if (names.length) break
    }
    if (owner !== id && worldIds.has(owner)) for (const note of notesIn(path.join(site, 'src/components/experiences/worlds', owner))) notes.push([note, files.filter((other) => other.startsWith(`/assets/${owner}/`))])
  }
  const credits = new Map()
  for (const [note, only] of new Map(notes)) {
    for (const part of parts(readFileSync(note, 'utf8'))) {
      const license = part.match(LICENCE)?.[0]
      if (!license || (only && !concerns(part, only))) continue
      const text = say(part), url = part.match(/https?:\/\/[^\s)>）]+/u)?.[0]?.replace(/[.,，。；]+$/u, '')
      if (text.length > 8) credits.set(text, { text, license, ...(url && { url }) })
    }
  }
  for (const folder of new Set(files.map((file) => path.posix.dirname(file)))) {
    const list = path.join(site, 'public', folder, 'sources.json')
    if (!existsSync(list)) continue
    const records = readJson(list)
    // Lists of what a tool made from other files say `records`; the files they start from have a list of their own.
    for (const one of Array.isArray(records) ? records : []) if (one.credit && files.includes(`${folder}/${one.file}`)) {
      const text = `${one.symbol ? `${one.symbol} · ` : ''}${one.credit}`
      credits.set(text, { text, license: one.license, url: one.sourceUrl })
    }
  }
  return [...credits.values()]
}
