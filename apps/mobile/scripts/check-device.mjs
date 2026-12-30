/**
 * Plays the installed Android app with real touches, one world after another, and writes down what happened: opening
 * times, frame rate, whether the picture answers a finger, whether the last step can be reached with the bar's button,
 * whether the back key leaves, memory, and everything that went wrong. Needs a device or emulator on adb;
 * ANDROID_SERIAL chooses one of several. `setprop log.tag.SowInspect DEBUG` is set here and the app is started again.
 * The network is expected to be off.
 *
 *   node scripts/check-device.mjs --out <folder> [--rounds 2] [--port 9345] [--short] [world…]
 *
 * --short stops after the first touches instead of walking to the last step.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { readPack } from './lib/pack.mjs'
import { changed, patience, place } from './lib/walk.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1] }
const flag = (name) => { const at = args.indexOf(name); return at >= 0 && Boolean(args.splice(at, 1)) }
const out = option('--out', 'device-check'), rounds = Number(option('--rounds', '1')), port = Number(option('--port', '9345')), short = flag('--short')
const worlds = args.length ? args : (await readPack()).worlds.map(({ id }) => id), APP = 'world.shapeof.shape_of_world'
mkdirSync(out, { recursive: true })

const adb = (...rest) => execFileSync('adb', rest, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] })
const shell = (line) => adb('shell', line).trim()
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const grab = () => execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 })
const keep = async (name, data) => writeFileSync(path.join(out, `${name}.jpg`), await sharp(data).jpeg({ quality: 82 }).toBuffer())
const picture = (name) => keep(name, grab())
const density = Number(shell('wm density').match(/(\d+)\s*$/u)[1]) / 160
/** What the app wrote while being measured: [seconds, words…]. */
const notes = () => adb('logcat', '-d', '-v', 'epoch', '-s', 'SowInspect:D', 'WorldStage:W').split('\n').flatMap((line) => {
  const [, at, tag, text] = line.match(/^\s*(\d+\.\d+)\s.*?\s[DW] (SowInspect|WorldStage)\s*:\s(.*)$/u) ?? []
  return at ? [{ at: Number(at), tag, words: text.trim().split(' ') }] : []
})
async function until(test, limit, what) {
  for (const end = Date.now() + limit; Date.now() < end; await sleep(80)) { const found = test(); if (found) return found }
  throw new Error(`waited ${limit / 1000} s for ${what}`)
}
/** Megabytes held by the app and by the page's own process. */
function memory() {
  const names = shell('ps -A -o PID,NAME').split('\n').map((line) => line.trim().split(/\s+/u))
  const sizes = names.filter(([, name]) => name === APP || /webview.*sandboxed/u.test(name ?? '')).map(([pid]) => Number(shell(`dumpsys meminfo ${pid}`).match(/TOTAL PSS:\s+(\d+)/u)?.[1] ?? 0))
  return Math.round(sizes.reduce((sum, size) => sum + size, 0) / 1024)
}

/** The page's own console, over adb. */
async function connect() {
  const pid = shell(`pidof ${APP}`)
  adb('forward', `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`)
  const [page] = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const socket = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map()
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  const said = new Set()
  const hear = (text = '') => { if (/GL ERROR|INVALID_|too many errors|not renderable|Error/u.test(text)) said.add(text.replace(/\[\.WebGL-0x\w+\]/u, '').split('\n')[0].slice(0, 160)) }
  socket.onmessage = ({ data }) => {
    const { id, method, params } = JSON.parse(data)
    if (method === 'Log.entryAdded') hear(params.entry.text)
    if (method === 'Runtime.exceptionThrown') hear(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') hear(params.args.map((one) => one.value ?? one.description).join(' '))
    waiting.get(id)?.(JSON.parse(data)); waiting.delete(id)
  }
  let next = 0
  // Both tell what was said before, too.
  for (const method of ['Log.enable', 'Runtime.enable']) socket.send(JSON.stringify({ id: ++next, method }))
  return {
    ask: (expression) => new Promise((resolve, reject) => {
      const id = ++next
      waiting.set(id, ({ result, error }) => (error || result.exceptionDetails ? reject(new Error(error?.message ?? result.exceptionDetails.exception?.description ?? 'page error')) : resolve(result.result.value)))
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    }),
    /** What went wrong in the page since it started, drawing included. */
    wrong: () => [...said],
    close: () => socket.close(),
  }
}
const frames = `new Promise((done) => { const gaps = []; let last = 0; const step = (now) => { if (last) gaps.push(now - last); last = now; if (gaps.reduce((a, b) => a + b, 0) < 3000) requestAnimationFrame(step); else { gaps.sort((a, b) => a - b); done({ fps: Math.round(1000 * gaps.length / gaps.reduce((a, b) => a + b, 0)), slow: Math.round(gaps[Math.floor(gaps.length * .95)]), ratio: devicePixelRatio }) } }; requestAnimationFrame(step) })`

shell('setprop log.tag.SowInspect DEBUG')
shell('settings put secure immersive_mode_confirmations confirmed')
shell(`am force-stop ${APP}`)
adb('logcat', '-c')
const start = shell(`am start -W -n ${APP}/.MainActivity`).match(/TotalTime: (\d+)/u)?.[1]
await sleep(3500)
await picture('home')
const report = { device: `${shell('getprop ro.product.model')}, Android ${shell('getprop ro.build.version.release')}`, webview: shell('dumpsys webviewupdate').match(/Current WebView package[^:]*: \([^,]+, ([\d.]+)/u)?.[1], network: shell('cmd connectivity airplane-mode'), startMs: Number(start), idleMb: memory(), worlds: [] }
console.log(`${report.device}, WebView ${report.webview}, airplane mode ${report.network}, start ${start} ms, idle ${report.idleMb} MB`)

let failed = 0
for (let round = 1; round <= rounds; round++) for (const id of worlds) {
  const line = { round, id, problems: [] }, wrong = (text) => line.problems.push(text)
  let page
  try {
    adb('logcat', '-c')
    shell(`am start -a android.intent.action.VIEW -d shapeofworld://world/${id} ${APP}`)
    const said = (type) => notes().find(({ words }) => words[0] === type && (type === 'closed' || words[1] === id))
    await until(() => said('ready'), 40_000, `${id} to be ready`)
    const at = (type) => said(type)?.at ?? NaN
    line.pictureMs = Math.round((at('poster') - at('open')) * 1000)
    line.readyMs = Math.round((at('ready') - at('open')) * 1000)
    await sleep(1400)
    page = await connect()
    const size = await page.ask('[innerWidth, innerHeight]'), [w, h] = size.map((side) => side * density), at0 = (x, y) => `${Math.round(w * x)} ${Math.round(h * y)}`
    const first = grab()
    if (round === 1) await keep(`${id}-1`, first)
    await sleep(700)
    const still = grab()
    shell(`input swipe ${at0(0.35, 0.42)} ${at0(0.68, 0.47)} 500`)
    shell(`input tap ${at0(0.5, 0.42)}`)
    await sleep(500)
    line.touch = { alone: Number((await changed(first, still)).toFixed(3)), finger: Number((await changed(still, grab())).toFixed(3)) }
    const measured = page.ask(frames)
    shell(`input swipe ${at0(0.62, 0.44)} ${at0(0.36, 0.4)} 700`)
    Object.assign(line, await measured)

    const ask = () => page.ask(`(${place})()`)
    let now = await ask()
    if (now.bar && !short) {
      let presses = 0, waited = 0
      while (presses < 120 && waited < 6 && !now.leave) {
        shell(`input tap ${now.spot.map((side) => Math.round(side * density)).join(' ')}`)
        presses++
        await sleep(patience(waited))
        const { step } = now
        now = await ask()
        if (!now.bar) break
        waited = now.step === step ? waited + 1 : 0
        if (!waited && presses % 4 === 0) shell(`input swipe ${at0(0.6, 0.44)} ${at0(0.4, 0.42)} 300`)
      }
      // Some worlds end in a place of their own, where one plays on without the bar.
      Object.assign(line, { chapters: now.of, presses, last: now.leave || !now.bar, ...(!now.bar && { free: true }) })
      await sleep(1200)
      line.endFps = (await page.ask(frames)).fps
      if (!line.last) wrong(`stopped at ${now.step || `chapter ${now.chapter}`} after ${presses} presses`)
    } else {
      line.last = null
      if (!short) for (const [x, y] of now.views) { shell(`input tap ${Math.round(x * density)} ${Math.round(y * density)}`); await sleep(1500); line.views = (line.views ?? 0) + 1 }
    }
    if (round === 1) await picture(`${id}-2`)
    line.playMb = memory()
    page.wrong().slice(0, 6).forEach(wrong)
    page.close()
    page = undefined
    // An edge swipe in the middle of play must not leave.
    if (round === 1) { shell(`input swipe 2 ${Math.round(h * 0.5)} ${Math.round(w * 0.5)} ${Math.round(h * 0.5)} 220`); await sleep(500); line.stayed = !said('closed') }
    await sleep(1000)
    shell('input keyevent 4')
    await until(() => said('closed'), 6000, `${id} to close`)
    await sleep(2200)
    line.restMb = memory()
    for (const { tag, words } of notes()) if (tag === 'WorldStage' || words[0] === 'error') wrong(words.join(' ').slice(0, 200))
  } catch (error) { page?.close(); line.failed = error.message; failed++; await picture(`${id}-failed`); shell(`am force-stop ${APP}`); shell(`am start -W -n ${APP}/.MainActivity`); await sleep(3000) }
  report.worlds.push(line)
  writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 1)}\n`)
  console.log(JSON.stringify(line))
}
adb('forward', '--remove', `tcp:${port}`)
process.exit(failed ? 1 : 0)
