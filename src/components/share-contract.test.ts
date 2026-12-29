import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Guards the "share the exact thing I made" path.
 *
 * This is the mechanism the growth plan depends on, and every part of it is
 * easy to break without noticing: a world can publish state it never reads
 * back, the router can start dropping the parameter, or the button can drift
 * back into the info drawer where nobody finds it. None of those show up as a
 * failing render — the link just quietly stops carrying anything.
 */
const experienceDir = resolve(import.meta.dirname, 'experiences')
const read = (path: string) => readFileSync(resolve(import.meta.dirname, path), 'utf8')

const shellSource = read('ExperienceShell.tsx')
const routeSource = readFileSync(resolve(import.meta.dirname, '../routes/$worldId.tsx'), 'utf8')
const cardSource = read('MomentCard.tsx')

function collectModules(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) return collectModules(path)
    return /\.tsx?$/.test(entry.name) && !/\.(?:test|d)\.tsx?$/.test(entry.name) ? [path] : []
  })
}

const experienceFiles = collectModules(experienceDir)
const modules = new Map(experienceFiles.map(path => [path, readFileSync(path, 'utf8')]))
const publishing = experienceFiles.filter(path => /^\s*useShareableState\(\{/m.test(modules.get(path)!))

// The entry may restore a scene that publishes inside a lazy child, or that
// scene may import a hook to do the reading. Only follow real local imports.
function imports(path: string) {
  const files: string[] = []
  for (const match of modules.get(path)!.matchAll(/(?:from\s+|import\(\s*)['"](\.[^'"]+)['"]/g)) {
    const base = resolve(dirname(path), match[1])
    for (const name of [base + '.ts', base + '.tsx', resolve(base, 'index.tsx')]) {
      if (modules.has(name)) files.push(name)
    }
  }
  return files
}

const reads = (path: string) => /\bincoming\s*=\s*useIncomingShareState\(\)/.test(modules.get(path)!)
const readers = experienceFiles.filter(reads)
function readerFor(path: string) {
  if (reads(path)) return path
  return imports(path).find(reads) ?? readers.find(parent => imports(parent).includes(path))
}

function guarded(source: string, param: string) {
  // Comparing a raw value with a known word is safe: `source.at === 'wind'` cannot let anything else through.
  const loose = source.replace(new RegExp('\\b' + param + '\\.\\w+\\s*===\\s*\'[^\']*\'', 'g'), '')
  const bare = new RegExp('\\b' + param + '\\s*(?:\\?\\.|\\[|\\.\\w)')
  const validated = new RegExp('\\bread(?:Number|Option|Boolean|Pattern)(?:<[^>]+>)?\\(\\s*' + param + '\\b')
  return !bare.test(loose) && validated.test(source)
}

function validates(path: string) {
  const source = modules.get(path)!
  if (/\bincoming\s*(?:\?\.|\[|\.\w)/.test(source)) return false
  if (guarded(source, 'incoming')) return true
  // Check the imported parser used on the incoming value itself, including
  // any helpers in that module which work with the same parameter.
  for (const match of source.matchAll(/\b(\w+)\(\s*incoming\s*[,)]/g)) {
    const signature = new RegExp('export function ' + match[1] + '\\(\\s*(\\w+)\\s*:')
    for (const file of imports(path)) {
      const parser = modules.get(file)!
      const arg = parser.match(signature)?.[1]
      if (arg && guarded(parser, arg)) return true
    }
  }
  return false
}

describe('share contract', () => {
  it('restores state at each publishing scene or its connected entry point', () => {
    expect(publishing.length).toBeGreaterThan(0)
    for (const path of publishing) {
      expect(readerFor(path), path + ': publishes state but never restores it').toBeDefined()
    }
  })

  it('checks incoming values in the component or its imported parser', () => {
    const unchecked = readers.filter(path => !validates(path)).map(path => path.slice(experienceDir.length + 1))
    expect(unchecked, 'read incoming state through a validating reader').toEqual([])
  })

  it('opens a shared link straight into free explore', () => {
    // Replaying the opening story over somebody's conclusion wastes the click.
    for (const path of publishing) {
      const source = readFileSync(path, 'utf8')
      if (!source.includes('useStoryFreeMode')) continue
      expect(source, `${path}: should skip the story when arriving from a share`).toMatch(/firstVisit:.*'free'/)
    }
  })

  it('keeps the share parameter through the router', () => {
    expect(routeSource).toContain('search.s')
    expect(routeSource).toMatch(/s\?: string/)
  })

  it('keeps the share button reachable in the top bar', () => {
    // It lived inside the info drawer once, two taps from anywhere.
    expect(shellSource).toContain('experience-share-button')
    expect(shellSource).toContain('experience-header-actions')
    const header = shellSource.slice(
      shellSource.indexOf('experience-header-actions'),
      shellSource.indexOf('</header>'),
    )
    expect(header, 'share button should sit in the header').toContain('renderShareButton(')
  })

  it('builds the link from whatever the mounted world last published', () => {
    expect(shellSource).toContain('withShareState')
    expect(shellSource).toContain('shareStore.current.packed')
    expect(shellSource).toContain('ShareStateContext.Provider')
    expect(shellSource).toContain('attributedShareUrl')
  })

  it('does not auto-open the share card when a story ends', () => {
    expect(shellSource).not.toContain('GUIDE_COMPLETE_EVENT')
    expect(shellSource).not.toContain('story_complete')
    expect(shellSource).not.toContain('share-afterglow')
  })

  it('points link unfurls at the JPEG social card, not the experience poster', () => {
    // WeChat and Weibo often drop WebP OG images; 16:10 posters also get cropped.
    expect(routeSource).toContain('worldSocialCard(loaderData.world)')
    expect(routeSource).toContain('SOCIAL_CARD_WIDTH')
    expect(routeSource).toContain('SOCIAL_CARD_HEIGHT')
    expect(routeSource).not.toMatch(/image:\s*loaderData\.world\.poster/)
  })

  it('prefers a world-supplied frame over reading the canvas', () => {
    // WebGL canvases read blank between frames; without this the card silently
    // shows the catalogue poster instead of what the user made.
    expect(shellSource).toContain('capture={shareStore.capture}')
    const buildStart = cardSource.indexOf('const build =')
    // Search from `build` onward: captureStage is *defined* earlier in the file.
    const build = cardSource.slice(buildStart, cardSource.indexOf('captureStage()', buildStart))
    expect(build, 'the supplied capture should be tried first').toContain('capture?.()')
    expect(cardSource).not.toContain('FollowStayPrompt')
  })
})
