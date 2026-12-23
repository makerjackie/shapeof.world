/**
 * Makes pictures as small as they can be without a visible difference.
 *
 *   pnpm assets:shrink                 every picture in public/assets and src
 *   pnpm assets:shrink <file|folder>…  only these; works on folders outside Git too
 *   pnpm assets:shrink --check         names large pictures that were never shrunk (part of pnpm check)
 *
 * Each picture is saved again at the lowest quality that still scores 80 or more
 * against the original with SSIMULACRA2, where people comparing side by side do
 * not see a difference. JPEG and PNG become WebP and the code that names them is
 * updated. Files that carry numbers, such as normal and height maps, only get
 * lossless packing. Needs: brew install webp jpeg-xl imagemagick oxipng
 */
import { createHash } from 'node:crypto'
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { basename, extname, join, relative, resolve } from 'node:path'
import { promisify, parseArgs } from 'node:util'

const run = promisify(execFile)
const root = resolve(import.meta.dirname, '..')
const ledgerFile = join(root, 'scripts/shrunk-assets.json')
const SCORE = 80
const LARGE = 60 * 1024
const PICTURE = /\.(?:webp|jpe?g|png)$/iu
/** Numbers stored as pixels: a small error changes the shape, not just the look. */
const NUMBERS = /(?:^|[-_./])(?:nor|nrm|normal|rough|metal|orm|arm|ao|height|bump|ldem|disp|mask|lut|noise|uv|data|dem|depth|grid|field|mra|flow|canary|sdf|msdf)(?:[-_./]|\d|$)/iu
/** Names, formats or bytes fixed from outside: hashes in names, share cards, icons, brand downloads, and the
 * element photos, whose manifests tie every size to its source. */
const FIXED = /-[0-9a-f]{12}\.|\/periodic-table\/|\/posters\/social\/|\/brand\/|\/community\/|\/sponsors\/|\/vendor\/|oneworld-og|apple-touch|favicon|android-chrome/u

const { values, positionals } = parseArgs({ allowPositionals: true, options: { check: { type: 'boolean' } } })
const done = new Set(existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile, 'utf8')) : [])
const mark = file => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10)
const size = file => statSync(file).size
const git = (...args) => {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean) } catch (error) {
    if (args[0] === 'grep' && error.status === 1) return [] // nothing found
    throw error
  }
}
/** Everything Git has or would take, so pictures that were just converted count too. */
const tracked = () => git('ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'public/assets', 'src').map(file => join(root, file)).filter(file => existsSync(file))
const wanted = file => PICTURE.test(file) && !FIXED.test(file)

if (values.check) {
  const large = tracked().filter(file => wanted(file) && size(file) > LARGE && !done.has(mark(file)))
  if (large.length) {
    console.error(`Run "pnpm assets:shrink" for these pictures:\n${large.map(file => `  ${Math.round(size(file) / 1024)} KB  ${relative(root, file)}`).join('\n')}`)
    process.exit(1)
  }
  console.log('Large pictures are all shrunk.')
  process.exit(0)
}

const list = path => statSync(path).isDirectory() ? readdirSync(path, { recursive: true }).map(name => join(path, name)).filter(file => statSync(file).isFile()) : [path]
const files = (positionals.length ? positionals.flatMap(path => list(resolve(path))) : tracked())
  .filter(file => wanted(file) && size(file) > 4096 && !done.has(mark(file)))
const temporary = mkdtempSync(join(tmpdir(), 'shrink-'))
let before = 0, after = 0, count = 0

async function smallest(file, key) {
  const reference = join(temporary, `${key}.png`), saved = join(temporary, `${key}.webp`), decoded = join(temporary, `${key}-d.png`)
  await run('magick', [file, '-auto-orient', '-strip', '-depth', '8', reference])
  let low = 40, high = 92, best = null
  while (low <= high) {
    const quality = (low + high) >> 1
    await run('cwebp', ['-quiet', '-m', '6', '-sharp_yuv', '-alpha_q', '95', '-metadata', 'none', '-q', String(quality), reference, '-o', saved])
    await run('dwebp', ['-quiet', saved, '-o', decoded])
    const score = Number((await run('ssimulacra2', [reference, decoded])).stdout)
    if (score >= SCORE) { best = { quality, score }; copyFileSync(saved, `${saved}.best`); high = quality - 1 } else low = quality + 1
  }
  return best && { ...best, file: `${saved}.best` }
}

/** Changes a file name in a note. Addresses on other sites stay as they are: they name the original, not our copy. */
const renamed = (text, from, to) => text.split(/(https?:\/\/(?!shapeof\.world)[^\s)）」<>"']+)/u).map((part, index) => index % 2 ? part : part.replaceAll(from, to)).join('')

function rename(file, next) {
  const inside = relative(root, file)
  if (inside.startsWith('..')) return false
  const url = inside.startsWith('public/') ? `/${inside.slice(7)}` : null
  const needle = url ?? `/${basename(file)}`
  const users = git('grep', '-lzF', needle, '--', 'src', 'scripts', 'infra', 'public/vendor')
  const name = basename(file)
  const mentions = git('grep', '-lzF', name, '--', 'src', 'scripts', 'infra', 'public').filter(user => !users.includes(user))
  // Code that builds the name from parts needs a person; notes about sources just follow.
  if (!users.length || mentions.some(user => !/\.(?:md|txt)$/u.test(user))) return false
  for (const note of mentions) {
    const path = join(root, note)
    writeFileSync(path, renamed(readFileSync(path, 'utf8'), name, basename(next)))
  }
  for (const user of users) {
    const path = join(root, user), text = readFileSync(path, 'utf8')
    writeFileSync(path, text.replaceAll(needle, needle.replace(name, basename(next))))
  }
  return true
}

async function shrink(file, key) {
  const old = size(file), kind = extname(file).toLowerCase()
  let note = 'kept'
  if (NUMBERS.test(relative(root, file).replace(/^.*?assets\//u, ''))) {
    if (kind === '.png') { await run('oxipng', ['-q', '-o', '4', '--strip', 'safe', file]); note = 'packed' }
  } else {
    const best = await smallest(file, key).catch(error => { note = `skipped (${String(error.message).split('\n')[0]})`; return null })
    if (best && size(best.file) < old * 0.92) {
      const next = file.slice(0, -kind.length) + '.webp'
      if (kind === '.webp') { copyFileSync(best.file, file); note = `q${best.quality} score ${best.score.toFixed(0)}` }
      else if (old - size(best.file) > 8192 && !existsSync(next) && rename(file, next)) {
        copyFileSync(best.file, file); renameSync(file, next); file = next; note = `webp q${best.quality} score ${best.score.toFixed(0)}`
      } else if (kind === '.png') { await run('oxipng', ['-q', '-o', '4', '--strip', 'safe', file]); note = 'packed' }
    } else if (kind === '.png' && !note.startsWith('skipped')) { await run('oxipng', ['-q', '-o', '4', '--strip', 'safe', file]); note = 'packed' }
  }
  before += old; after += size(file); count += 1
  if (!note.startsWith('skipped')) done.add(mark(file))
  if (size(file) < old * 0.98 || note.startsWith('skipped')) console.log(`${String(Math.round(old / 1024)).padStart(5)} → ${String(Math.round(size(file) / 1024)).padStart(5)} KB  ${note.padEnd(20)} ${relative(root, file)}`)
}

try {
  let index = 0
  await Promise.all(Array.from({ length: Math.max(2, availableParallelism() - 3) }, async () => {
    while (index < files.length) { const key = index++; await shrink(files[key], key) }
  }))
} finally {
  rmSync(temporary, { recursive: true, force: true })
  const present = new Set(tracked().filter(file => wanted(file)).map(mark))
  if (!positionals.length || files.some(file => file.startsWith(root))) writeFileSync(ledgerFile, `${JSON.stringify([...done].filter(entry => present.has(entry)).sort())}\n`)
}
console.log(`${count} pictures: ${(before / 1048576).toFixed(1)} → ${(after / 1048576).toFixed(1)} MB`)
