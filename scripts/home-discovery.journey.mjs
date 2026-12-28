/**
 * Run with the site's local dev or preview server, after generating world artifacts.
 * node scripts/home-discovery.journey.mjs --base http://127.0.0.1:47101 --out ./journey --mode full
 * Use baseline on the old checkout for paired screenshots, smoke for a quick check.
 * Add --video for silent WebM, or --mode full --only links-zh to exercise every release card.
 * On an Apple GPU set HOME_QA_GPU=metal to test the native WebGL renderer.
 * Each viewport is a separate, sequential Chromium context. No production requests.
 */
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { changelogReleases } from '../src/data/changelog.ts'
import { recommendedWorldIds } from '../src/data/home-recommended.ts'
import firstSeen from '../src/data/generated/world-first-seen.json' with { type: 'json' }
import release from '../src/data/web-release.json' with { type: 'json' }

const { values: { base, out, mode, only, video } } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:47101' },
  out: { type: 'string', default: 'journey' },
  mode: { type: 'string', default: 'smoke' },
  only: { type: 'string' },
  video: { type: 'boolean' },
} })
const origin = new URL(base)
assert.ok(['baseline', 'smoke', 'full'].includes(mode), 'Use baseline, smoke or full')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname) && origin.protocol === 'http:' &&
  origin.href === origin.origin + '/', 'Pass a local HTTP origin')

// Read the release independently of the generated homepage and directory.
const announced = release.changelogIds.map(id => changelogReleases.find(item => item.id === id && item.date === release.date))
const publicIds = new Set(JSON.parse(await readFile(new URL('../public/generated/world-artifacts/exploration.json', import.meta.url), 'utf8')))
const earlierToday = new Set(changelogReleases.flatMap(item => item.date === release.date && !release.changelogIds.includes(item.id)
  ? (item.worldIds ?? []).filter(id => !item.previewWorldIds?.includes(id)) : []))
const isLaunch = id => firstSeen[id] === release.date && !earlierToday.has(id)
const expected = [...new Set(announced.flatMap(item => item?.worldIds?.filter(id =>
  !item.previewWorldIds?.includes(id) && publicIds.has(id) &&
  (isLaunch(id) || item.majorUpdateWorldIds?.includes(id))) ?? []))]
const additions = expected.filter(isLaunch)
const currentEdition = release.version === '2026.12.27.1'
if (currentEdition) assert.deepEqual([additions.length, expected.length, publicIds.size], [9, 21, 78])

const sizes = { phone: [390, 844], narrow: [320, 568], landscape: [844, 390], desktop: [1440, 900] }
const matrix = Object.keys(sizes).flatMap(size => [size + '-zh', size + '-en'])
if (mode === 'full' && expected.length) matrix.push('links-zh')
if (mode === 'full' && currentEdition) matrix.push('filters-zh')
if (mode === 'full' && additions.length && expected.length > 2) matrix.push('returning-zh')
const cases = only?.split(',') ?? (mode === 'smoke' ? ['phone-zh', 'desktop-en'] : matrix)
assert.ok(cases.every(key => matrix.includes(key)), 'Unknown viewport or unsupported mode')
const grid = '.worlds-page .work-card-grid'
const cards = grid + ' a.work-card'
const primary = '.home-hero-primary'
const releaseLink = 'a.home-release'
const picked = 'a.home-pick'
const making = ['elevator-dispatch', 'beaker-lab', 'deepseek-v41-flash']
const sortKey = 'oneworld.home.sort.v1'
const shot = (page, key, phase) => page.screenshot({ path: join(out, key + '-' + phase + '.png'), animations: 'disabled' })

// A pending history animation can move a correctly placed heading on the next paint.
const paintedScrollY = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(() => resolve(scrollY)))))

async function open(page, path) {
  const url = new URL(path, origin)
  url.searchParams.set('qa', '1')
  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' })
  assert.ok(response?.ok(), `HTTP ${response?.status()} at ${url.pathname}`)
}

async function visibleImages(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    const images = [...document.images].filter(image => {
      const box = image.getBoundingClientRect()
      return box.width && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth
    })
    await Promise.race([Promise.allSettled(images.map(img => img.decode())), new Promise(done => setTimeout(done, 10_000))])
  })
}

// Record actual hit targets before any locator action can scroll the document.
async function readHome(page) {
  await page.locator(primary).waitFor()
  // The dev server alone sends every world's styles at once, even the ones meant for a shadow root, until the client attaches.
  await page.waitForFunction(() => !document.querySelector('[data-tanstack-router-dev-styles]'))
  await visibleImages(page)
  return page.evaluate(({ primary, releaseLink, making }) => {
    const target = link => {
      if (!link) return null
      const { top, right, bottom, left } = link.getBoundingClientRect()
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
      return {
        label: link.innerText, href: link.getAttribute('href'), top, bottom,
        usable: top >= -1 && bottom <= innerHeight + 1 && left >= -1 && right <= innerWidth + 1 && link.contains(hit),
      }
    }
    const cover = document.querySelector('.home-hero-picture img') ??
      document.querySelector('.home-hero-preview')
    const picks = [...document.querySelectorAll('.home-hero-picks button')].map(button => ({
      id: new URL(button.querySelector('img').src).pathname.split('/').at(-1).replace(/\.webp$/, ''),
      ...target(button),
    }))
    const works = [...document.querySelectorAll('a.home-pick')].map(link => ({
      id: link.pathname.split('/').at(-1), y: link.getBoundingClientRect().top,
      title: link.querySelector('strong').innerText, line: link.querySelector('strong + span').innerText,
    }))
    const subjects = [...document.querySelectorAll('.home-subjects li a')].map(link => ({
      id: new URL(link.href).searchParams.get('category'), count: Number(link.querySelector('small').innerText),
      height: link.getBoundingClientRect().height,
    }))
    return {
      lang: document.documentElement.lang, scrollY, width: document.documentElement.scrollWidth,
      primary: target(document.querySelector(primary)), release: target(document.querySelector(releaseLink)),
      picks: picks.map(pick => pick.id), visiblePicks: picks.filter(pick => pick.usable).map(pick => pick.id), works, subjects,
      making: [...document.links].map(link => link.pathname.split('/').at(-1)).filter(id => making.includes(id)),
      cover: cover?.naturalWidth ? new URL(cover.currentSrc).pathname : null,
      previewPriority: document.querySelector('.home-hero-preview')?.fetchPriority,
      fullPictures: document.querySelectorAll('.home-hero-picture img').length,
      canvasCount: document.querySelectorAll('.home-hero canvas').length,
    }
  }, { primary, releaseLink, making })
}

async function directoryCards(page) {
  return page.locator(cards).evaluateAll(links => links.map(link => ({
    id: link.pathname.split('/').at(-1), date: link.querySelector('time')?.dateTime,
    label: link.querySelector('.work-card-label')?.innerText,
  })))
}

async function showDirectory(page, row, phase) {
  const card = page.locator(cards).first()
  // A phone held sideways can fit just the filters. The grid reveals cards on intersection.
  if (await card.evaluate(node => node.getBoundingClientRect().top > innerHeight * 0.8)) {
    await shot(page, row.key, phase + '-header')
    await card.evaluate(node => node.scrollIntoView({ behavior: 'instant', block: 'center' }))
  }
  await card.and(page.locator('.is-in')).waitFor()
  await visibleImages(page)
  const first = card.locator('img')
  if (await first.count()) await first.evaluate(image => image.decode())
  await shot(page, row.key, phase)
}

async function newest(page, prefix, row) {
  await open(page, prefix + '/worlds')
  await page.locator(grid + '.reveal-ready').waitFor()
  const button = page.locator('.home-sort button').nth(1)
  await button.click()
  await page.waitForFunction(key => localStorage.getItem(key) === 'newest', sortKey)
  if (mode !== 'baseline') await page.waitForFunction(([selector, first]) =>
    !first || document.querySelector(selector)?.pathname.endsWith('/' + first), [cards, expected[0]])
  await showDirectory(page, row, 'newest')
  row.newest = (await directoryCards(page)).slice(0, expected.length)
  if (mode !== 'baseline' && currentEdition) {
    assert.deepEqual(row.newest.map(item => item.id), expected, 'Same-day order must match the release')
    assert.ok(row.newest.every(item => item.date === release.date), 'Every released card needs its date')
    if (mode === 'full' && ['phone-zh', 'desktop-en'].includes(row.key)) {
      await page.locator('.home-collection-progress').scrollIntoViewIfNeeded()
      await page.waitForFunction(([selector, count]) => document.querySelectorAll(selector).length === count,
        [cards, publicIds.size])
      const catalogue = await directoryCards(page)
      assert.deepEqual(new Set(catalogue.map(item => item.id)), publicIds)
      assert.ok(catalogue.every((item, index) => item.date && (!index || item.date <= catalogue[index - 1].date)),
        'A missing or misordered date on the second page')
      row.datedPublicCount = catalogue.length
      await page.locator(cards).last().scrollIntoViewIfNeeded()
      await visibleImages(page)
      await shot(page, row.key, 'newest-tail')
    }
  }
}

// Shared storm links predate the current cover and must keep opening at the same moment.
async function openStorm(page, prefix, row) {
  const start = Date.now()
  await open(page, prefix + '/city-cutaway?s=step:storm')
  const scene = page.locator('canvas[data-scene="storm"][data-ready="true"]')
  const title = page.locator('.wk-title')
  const clear = title.getByRole('button', { name: /^(清走落叶|Clear the leaves|重放并清障|Replay clear)$/ })
  const blocked = title.getByRole('button', { name: /^(看堵塞组|View blocked)$/ })
  const treated = title.getByRole('button', { name: /^(看清障组|View clear)$/ })
  const selected = group => page.locator('.city-comparison th.city-' + group + '[aria-current="true"]')
  await clear.waitFor()
  await selected('base').waitFor()
  const controlsMs = Date.now() - start
  await scene.waitFor({ timeout: 45_000 })
  const step = await page.locator('[data-step="storm"] .wk-step-status').textContent()
  assert.match(step, /^16\s*\//)
  row.storm = { step, controlsMs, readyMs: Date.now() - start }
  await shot(page, row.key, 'storm')
  await clear.click()
  await blocked.waitFor()
  await selected('test').waitFor()
  row.storm.after = await title.innerText()
  // A and B are now two traces of the same rain event, not a reset toggle.
  await blocked.click()
  await selected('base').waitFor()
  await treated.click()
  await selected('test').waitFor()
  await page.waitForFunction(() => {
    const state = new URL(location.href).searchParams.get('s')?.split(',') ?? []
    return state.includes('act:1') && state.some(part => part.startsWith('c:'))
  })
  const clearedAt = () => new URL(page.url()).searchParams.get('s')?.split(',').find(part => part.startsWith('c:'))
  row.storm.clear = clearedAt()
  if (mode === 'full' && row.key === 'phone-zh') {
    await shot(page, row.key, 'clear')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await scene.waitFor({ timeout: 45_000 })
    await selected('test').waitFor()
    await blocked.waitFor()
    assert.equal(clearedAt(), row.storm.clear, 'Reload lost the moment of clearing the drain')
    row.storm.restored = true
  }
  await page.goBack()
  await page.locator(primary).waitFor()
}

/** Every cover opens, by keyboard, by pointer and by swipe, and only one picture is left once it has faded in. */
async function changeCover(page, prefix, row) {
  const { picks } = row.home
  const buttons = page.locator('.home-hero-picks button')
  const settled = async id => {
    await page.waitForFunction(({ primary, href }) => document.querySelector(primary)?.pathname === href,
      { primary, href: prefix + '/' + id })
    await page.waitForFunction(() => document.querySelectorAll('.home-hero-art').length === 1 &&
      document.querySelector('.home-hero-picture img')?.naturalWidth > 0)
    assert.equal(await page.locator('.home-hero').getAttribute('data-world'), id)
  }
  // Going back from a shared link is a full page load.
  await attached(page)
  await buttons.first().press('ArrowRight')
  await settled(picks[1])
  await buttons.nth(1).press('End')
  await settled(picks.at(-1))
  assert.ok(await buttons.last().evaluate(el => el === document.activeElement))
  await buttons.last().press('Home')
  await settled(picks[0])
  if (row.key.startsWith('phone')) {
    const swipe = (from, to) => page.evaluate(([from, to]) => {
      const hero = document.querySelector('.home-hero')
      const at = x => new Touch({ identifier: 1, target: hero, clientX: x, clientY: 400 })
      hero.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [at(from)], changedTouches: [at(from)] }))
      hero.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [at(to)] }))
    }, [from, to])
    await swipe(300, 120)
    await settled(picks[1])
    await swipe(120, 300)
    await settled(picks[0])
    // The browser's own back gesture starts at the edge.
    await swipe(6, 200)
    await page.waitForTimeout(200)
    assert.equal(await page.locator('.home-hero').getAttribute('data-world'), picks[0])
  }
  for (const [index, id] of picks.entries()) {
    await buttons.nth(index).click()
    await settled(id)
    await shot(page, row.key, 'cover-' + id)
  }
  // Back keeps the chosen cover; a new visit starts with the first one.
  await page.locator(primary).click()
  await page.waitForURL(url => url.pathname === prefix + '/' + picks.at(-1))
  await page.goBack()
  await settled(picks.at(-1))
  await open(page, prefix || '/')
  await settled(picks[0])
}

/** Leave from a work, a subject and the release line, and come back to the same place each time. */
async function leaveAndReturn(page, prefix, row) {
  row.returns = []
  await attached(page)
  const doors = [
    [page.locator(picked).nth(6), url => url.pathname === prefix + '/' + row.home.works[6].id],
    [page.locator(picked).last(), url => url.pathname === prefix + '/' + row.home.works.at(-1).id],
    [page.locator('.home-subjects li a').first(), url => url.searchParams.get('category') === row.home.subjects[0].id],
  ]
  for (const [link, there] of doors) {
    await link.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }))
    const from = await paintedScrollY(page)
    await link.click()
    await page.waitForURL(there)
    await page.waitForTimeout(400)
    await page.goBack()
    await page.locator(primary).waitFor()
    await page.waitForFunction(() => !sessionStorage.getItem('oneworld.home.return.v1'))
    const back = await paintedScrollY(page)
    row.returns.push({ from, back })
    assert.ok(Math.abs(from - back) <= 2, `Back landed at ${back}, not ${from}`)
  }
}

async function releaseCards(page, prefix, category = 'release', ids = expected) {
  await page.waitForURL(url => url.pathname === prefix + '/worlds' && url.searchParams.get('category') === category)
  // SSR already includes the complete set. Wait for the client to attach before clicking or going back.
  await page.locator(grid + '.reveal-ready').waitFor()
  await page.waitForFunction(({ cards, count }) => document.querySelectorAll(cards).length === count,
    { cards, count: ids.length })
  const list = await directoryCards(page)
  assert.deepEqual(list.map(item => item.id), ids, 'Every release item once, in release order')
  assert.ok(list.every(item => item.date === release.date), 'Missing or stale release label')
  return list
}

async function discover(page, prefix, row) {
  const { home } = row
  if (!expected.length) return assert.equal(home.release, null)
  assert.ok(home.release.top >= sizes[row.key.split('-')[0]][1] - 1, 'The release belongs below the cover')
  assert.deepEqual(home.release.label.match(/\d+/g)?.map(Number),
    [additions.length, expected.length - additions.length].filter(Boolean), 'Incorrect release counts')
  assert.ok(home.canvasCount <= 1)
  if (currentEdition) {
    assert.equal(home.previewPriority, 'high', 'The small real cover must not wait behind scripts')
    assert.equal(home.fullPictures, 1, 'Only the current pick needs its large poster')
    const shown = [...home.picks, ...home.works.map(work => work.id)]
    assert.equal(shown.length, 17)
    assert.equal(new Set(shown).size, 17)
    assert.ok(shown.every(id => publicIds.has(id)))
    assert.equal(home.picks[0], 'moon-voyage')
    assert.equal(home.primary.href.split('?')[0], prefix + '/moon-voyage')
    assert.ok(home.works.every(work => work.title && work.line && work.y >= sizes[row.key.split('-')[0]][1] - 1))
    assert.equal(home.subjects.length, 10)
    assert.ok(home.subjects.every(subject => subject.count > 0 && subject.height >= 44), 'A subject is empty or too small to tap')
  }
  await page.waitForFunction(() => sessionStorage.getItem('oneworld.analytics.qa') === '1')
  await openStorm(page, prefix, row)
  if (home.picks.length > 1) await changeCover(page, prefix, row)
  await leaveAndReturn(page, prefix, row)
  await page.evaluate(key => localStorage.setItem(key, 'catalogue'), sortKey)
  await page.locator(releaseLink).click()
  row.release = await releaseCards(page, prefix)
  await showDirectory(page, row, 'release')
  if (mode === 'full' && ['phone-zh', 'desktop-en'].includes(row.key)) {
    const kinds = page.getByRole('group', { name: /^(更新类型|Release type)$/ })
    row.kinds = {}
    for (const [category, name, ids] of [
      ['release-new', /^(新作|New)\s/, additions],
      ['release-updated', /^(改版|Updated)\s/, expected.filter(id => !additions.includes(id))],
      ['release', /^(全部|All)\s/, expected],
    ]) {
      if (!ids.length) continue
      await kinds.getByRole('button', { name }).click()
      row.kinds[category] = (await releaseCards(page, prefix, category, ids)).map(item => item.id)
      if (category === 'release-new') await showDirectory(page, row, category)
    }
  }
  await page.reload({ waitUntil: 'domcontentloaded' })
  row.reloadedIds = (await releaseCards(page, prefix)).map(item => item.id)
  row.savedSort = await page.evaluate(key => localStorage.getItem(key), sortKey)
  assert.equal(row.savedSort, 'catalogue')
  await page.goBack()
  await page.locator(primary).waitFor()
}

async function checkLinks(page, prefix, row) {
  const path = prefix + '/worlds?category=release'
  await open(page, path)
  await releaseCards(page, prefix)
  row.links = []
  for (const [index, id] of expected.entries()) {
    const entry = { id }
    row.links.push(entry)
    try {
      const card = page.locator(cards).nth(index)
      await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      entry.fromY = await page.evaluate(() => scrollY)
      await card.click()
      await page.waitForURL(url => url.pathname === prefix + '/' + id)
      const world = page.locator(`.experience-page[data-world-id="${id}"]`)
      await world.waitFor()
      entry.href = new URL(page.url()).pathname
      // All worlds in the December edition have a step bar. A loading poster is not an entry.
      const ui = world.locator(currentEdition ? 'nav[data-step]' : 'nav[data-step], .experience-stage canvas').first()
      await ui.or(world.getByRole('alert')).first().waitFor()
      assert.ok(await ui.isVisible(), `Failed to open ${id}`)
      entry.step = await ui.getAttribute('data-step')
      if (video) {
        // Leave a viewable frame per experiment, not just the loading shell.
        await page.waitForTimeout(700)
        await page.waitForFunction(() => !document.querySelector('.experience-page [data-ready="false"]'), null, { timeout: 18_000 })
        assert.equal(await world.locator('.renderer-error').count(), 0)
        entry.frames = await world.locator('canvas:visible').evaluateAll(list => list.map(el => [el.width, el.height]))
        await shot(page, row.key, String(index + 1).padStart(2, '0') + '-' + id)
      }
      await page.goBack()
      await releaseCards(page, prefix)
      // Let the directory consume its saved position before inspecting the hit target.
      await page.waitForFunction(() => !sessionStorage.getItem('oneworld.worlds.return.v1'))
      // Check the actual return position before Playwright can scroll the next link into view.
      await page.waitForFunction(([selector, i]) => {
        const el = document.querySelectorAll(selector)[i]
        if (!el) return false
        const rect = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      }, [cards, index], { timeout: 4000 })
      entry.backY = await page.evaluate(() => scrollY)
      assert.ok(Math.abs(entry.fromY - entry.backY) <= 1, 'Browser back shifted the release list')
      entry.returned = true
    } catch (error) {
      entry.failure = error.message
      await shot(page, row.key, id).catch(() => {})
      await open(page, path)
      await releaseCards(page, prefix)
    }
    console.log(id, entry.returned ? 'opened and returned' : entry.failure)
  }
  assert.deepEqual(row.links.filter(item => !item.returned), [], 'Unreachable release cards')
}

// Regression for a debounced search leaking across scopes, and the sticky
// selector leaving a reader in the footer after 21 results shrink to nine.
async function checkFilters(page, prefix, row) {
  await open(page, prefix + '/worlds')
  await page.locator(grid + '.reveal-ready').waitFor()
  const input = page.locator('.home-search-field input')
  const jump = page.locator('.home-filter button').filter({ hasText: '本期' })
  await input.fill('机场')
  await jump.press('Enter')
  await releaseCards(page, prefix)
  const kinds = page.locator('.release-kinds button')
  await page.locator('.release-kinds button:focus').waitFor()
  await page.keyboard.press('Tab')
  assert.ok(await kinds.nth(1).evaluate(el => el === document.activeElement))
  await page.locator(cards).nth(-2).evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await kinds.nth(1).click()
  await releaseCards(page, prefix, 'release-new', additions)
  await page.waitForTimeout(250) // Longer than the search URL debounce.
  assert.equal(await input.inputValue(), '')
  assert.equal(new URL(page.url()).searchParams.get('q'), null)
  row.firstY = await page.locator(cards).first().evaluate(el => el.getBoundingClientRect().top)
  const barBottom = await page.locator('.home-filter-bar').evaluate(el => el.getBoundingClientRect().bottom)
  assert.ok(row.firstY >= barBottom - 1 && row.firstY < sizes.phone[1] * 0.8)
  await showDirectory(page, row, 'after-filter')
  await input.fill('城市')
  await page.locator('.release-all').click()
  await page.locator('.home-filter').waitFor()
  await page.locator(grid + '.reveal-ready').waitFor()
  await page.waitForTimeout(250)
  assert.equal(await input.inputValue(), '')
  assert.equal(new URL(page.url()).searchParams.get('q'), null)
  await page.goBack()
  await releaseCards(page, prefix, 'release-new', additions)
}

async function checkFallbacks(page, prefix, row) {
  // Reopening a bookmark on the same home document fires only hashchange.
  await page.evaluate(() => { location.hash = 'home-worlds' })
  await page.waitForURL(url => url.pathname === prefix + '/worlds')
  await page.locator(grid + '.reveal-ready').waitFor()
  row.hashChanged = new URL(page.url()).pathname
  await page.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, key, { get() { throw new DOMException('Blocked', 'SecurityError') } })
    }
  })
  await open(page, prefix + '/#home-worlds')
  await page.waitForURL(url => url.pathname === prefix + '/worlds')
  await page.locator(grid + '.reveal-ready').waitFor()
  row.legacy = new URL(page.url()).pathname
  if (expected.length) {
    await open(page, (prefix || '/en') + '/worlds?category=release')
    row.storageBlocked = (await releaseCards(page, prefix)).length
  }
}

// A new visit to the same URL must not consume the scroll position left for Back.
async function checkFreshVisits(page, prefix, row) {
  row.freshVisits = []
  for (const directory of [false, true]) {
    const path = directory ? prefix + '/worlds?category=release' : prefix || '/'
    const ready = async () => {
      if (directory) await releaseCards(page, prefix)
      else await page.locator('.home-random:enabled').waitFor()
    }
    await open(page, path)
    await ready()
    const link = page.locator(directory ? cards : picked).nth(-5)
    await link.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const from = await page.evaluate(() => scrollY)
    assert.ok(from > 0)
    await link.click()
    // Not every world has steps, but each one has a page of its own.
    await page.locator('.experience-page[data-world-id]').waitFor()
    await open(page, path)
    await ready()
    await visibleImages(page)
    const after = await paintedScrollY(page)
    row.freshVisits.push({ path, from, after })
    assert.equal(after, 0, 'Fresh visit incorrectly restored an earlier history entry')
  }
}

async function checkReturning(page, prefix, row) {
  // One unseen launch makes the random result deterministic without replacing Math.random.
  const target = additions.find(id => !row.home.picks.includes(id)) ?? additions[0]
  const last = expected.find(id => id !== target && id !== row.home.picks[0])
  await page.evaluate(atlas => localStorage.setItem('oneworld.atlas.v2', JSON.stringify(atlas)), {
    visited: [...publicIds].filter(id => id !== target), lastVisitedWorldId: last,
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  const resume = page.locator('.home-resume')
  row.resume = await resume.getAttribute('href')
  assert.equal(new URL(row.resume, origin).pathname, prefix + '/' + last)
  await shot(page, row.key, 'resume')
  await page.locator(releaseLink).click()
  await releaseCards(page, prefix)
  await page.locator('.home-view-filter button').first().click()
  await page.waitForFunction(cards => document.querySelectorAll(cards).length === 1, cards)
  assert.deepEqual((await directoryCards(page)).map(item => item.id), [target])
  await open(page, prefix || '/')
  await resume.waitFor()
  const random = async () => {
    await page.locator('.home-random').click()
    return page.locator('.experience-page').getAttribute('data-world-id')
  }
  row.unseenPick = await random()
  assert.equal(row.unseenPick, target)
  await page.waitForFunction(id => JSON.parse(localStorage.getItem('oneworld.atlas.v2')).lastVisitedWorldId === id, target)
  await page.goBack()
  await resume.waitFor()
  row.replay = await random()
  assert.notEqual(row.replay, target, 'Replayed the most recent world')
  assert.ok(publicIds.has(row.replay) && [...expected, ...recommendedWorldIds].includes(row.replay))
}

// The server's page answers links at once, but keys, swipes and the saved position need the client.
const attached = page => page.waitForFunction(() =>
  Object.keys(document.querySelector('.home-hero-picks button') ?? {}).some(key => key.startsWith('__reactProps')))

function assertClean(row) {
  assert.deepEqual(row.errors, [], 'Uncaught page errors')
  assert.deepEqual(row.console, [], 'Unexpected console errors')
  assert.deepEqual(row.resources, [], 'Missing resources')
}

async function runCase(browser, row) {
  const [size, language] = row.key.split('-')
  const [width, height] = sizes[size] ?? sizes.phone
  const mobile = size !== 'desktop'
  const prefix = language === 'zh' ? '/zh' : ''
  const context = await browser.newContext({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    locale: language === 'zh' ? 'zh-CN' : 'en-US', serviceWorkers: 'block',
    reducedMotion: size === 'narrow' ? 'reduce' : 'no-preference',
    recordVideo: video ? { dir: out, size: { width, height } } : undefined,
  })
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    // The dev server also hands out a small module for each imported sound.
    if (url.origin !== origin.origin || url.pathname === '/api/event' || route.request().resourceType() === 'media' ||
      (route.request().resourceType() !== 'script' && /\.(mp3|m4a|ogg|opus|flac|wav|aac)$/i.test(url.pathname))) {
      row.blocked++
      return route.fulfill({ status: 204 })
    }
    return route.continue()
  })
  const page = await context.newPage()
  const recording = page.video()
  page.setDefaultTimeout(45_000)
  page.setDefaultNavigationTimeout(60_000)
  page.on('pageerror', error => row.errors.push(error.message.slice(0, 240)))
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource')) {
      row.console.push(message.text().slice(0, 240))
    }
  })
  page.on('response', response => {
    if (response.status() >= 400) row.resources.push([response.status(), new URL(response.url()).pathname])
  })
  try {
    if (size === 'links' || size === 'filters') {
      if (size === 'links') await checkLinks(page, prefix, row)
      else await checkFilters(page, prefix, row)
      return assertClean(row)
    }
    await open(page, prefix || '/')
    row.home = await readHome(page)
    await shot(page, row.key, 'first')
    const { home } = row
    assert.ok(home.lang.startsWith(language))
    assert.equal(home.scrollY, 0)
    assert.ok(home.width <= width + 1, 'Unexpected horizontal scroll')
    assert.ok(home.cover, 'Hero poster did not load')
    assert.ok(home.primary?.usable, 'Primary link is clipped or obscured')
    if (mode !== 'baseline') {
      assert.deepEqual(home.visiblePicks, home.picks, 'A cover button is clipped or obscured')
      assert.deepEqual(home.making, [], 'An unfinished world is linked from the home page')
    }
    if (currentEdition && mode !== 'baseline') {
      assert.equal(new Set(home.picks).size, 5)
      assert.equal(home.works.length, 12)
    }
    if (size === 'returning') {
      await checkReturning(page, prefix, row)
      return assertClean(row)
    }
    if (mode !== 'baseline') await discover(page, prefix, row)
    if (home.works.length) {
      // Read the page from top to bottom: every picture loads before it is needed and nothing moves.
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      const step = sizes[size][1]
      for (let y = step, index = 1; y < height; y += step, index++) {
        await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), y)
        await page.waitForTimeout(200)
        await visibleImages(page)
        await shot(page, row.key, 'page-' + String(index).padStart(2, '0'))
      }
      // On a phone the last spread slides sideways, and its pictures wait for that.
      for (const pick of await page.locator('.home-spread--strip a.home-pick').all()) {
        await pick.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'start', behavior: 'instant' }))
        await page.waitForTimeout(200)
        await visibleImages(page)
      }
      row.height = height
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height, 'A late picture changed the page height')
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('.home-pick img')].every(img => img.naturalWidth > 0)), 'A pick has no picture')
    }
    if (size === 'phone' || size === 'desktop') await newest(page, prefix, row)
    if (mode === 'full' && size === 'narrow') await checkFallbacks(page, prefix, row)
    if (mode === 'full' && currentEdition && row.key === 'phone-zh') await checkFreshVisits(page, prefix, row)
    assertClean(row)
  } catch (error) {
    row.failure = error.message
    row.path = new URL(page.url()).pathname + new URL(page.url()).search
    await shot(page, row.key, 'failure').catch(() => {})
    console.error(row.key, error)
    process.exitCode = 1
  } finally {
    await context.close()
    if (recording) {
      await recording.saveAs(join(out, row.key + '.webm'))
      await recording.delete()
    }
  }
}

await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  headless: true, executablePath: process.env.CHROMIUM_PATH,
  args: ['--use-gl=angle', '--disable-background-networking',
    ...(process.env.HOME_QA_GPU === 'metal'
      ? ['--enable-gpu', '--use-angle=metal']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'],
})
const report = { mode, version: release.version, browser: browser.version(), requestedGPU: process.env.HOME_QA_GPU || 'swiftshader', expected, additions, cases: [] }
try {
  for (const key of cases) {
    const row = { key, blocked: 0, errors: [], console: [], resources: [] }
    report.cases.push(row)
    await runCase(browser, row)
    await writeFile(join(out, 'journey.json'), JSON.stringify(report, null, 2) + '\n')
    console.log(key, row.failure ? 'failed' : 'passed', `(${row.resources.length} resource errors)`)
  }
} finally {
  await browser.close()
}
