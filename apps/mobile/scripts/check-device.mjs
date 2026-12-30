/**
 * Plays the installed Android app with real touches and writes down what happened: opening times, frame rate,
 * memory, a picture of every world. Needs a device or emulator on adb and `setprop log.tag.SowInspect DEBUG`
 * (this script sets it and restarts the app). The network is expected to be off.
 *
 *   node scripts/check-device.mjs --out <folder> [--rounds 2] [world…]
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { readPack } from './lib/pack.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1] }
const out = option('--out', 'device-check'), rounds = Number(option('--rounds', '1')), port = Number(option('--port', '9345'))
const worlds = args.length ? args : readPack().worlds.map(({ id }) => id), APP = 'world.shapeof.shape_of_world'
mkdirSync(out, { recursive: true })

const adb = (...rest) => execFileSync('adb', rest, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] })
const shell = (line) => adb('shell', line).trim()
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const picture = (name) => writeFileSync(path.join(out, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6 }))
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
  socket.onmessage = ({ data }) => { const message = JSON.parse(data); waiting.get(message.id)?.(message); waiting.delete(message.id) }
  let next = 0
  return {
    ask: (expression) => new Promise((resolve, reject) => {
      const id = ++next
      waiting.set(id, ({ result, error }) => (error || result.exceptionDetails ? reject(new Error(error?.message ?? result.exceptionDetails.exception?.description ?? 'page error')) : resolve(result.result.value)))
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    }),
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
picture('home')
const report = { device: `${shell('getprop ro.product.model')}, Android ${shell('getprop ro.build.version.release')}`, webview: shell('dumpsys webviewupdate').match(/Current WebView package[^:]*: \([^,]+, ([\d.]+)/u)?.[1], network: shell('cmd connectivity airplane-mode'), startMs: Number(start), idleMb: memory(), worlds: [] }
console.log(`${report.device}, WebView ${report.webview}, airplane mode ${report.network}, start ${start} ms, idle ${report.idleMb} MB`)

let failed = 0
for (let round = 1; round <= rounds; round++) for (const id of worlds) {
  const line = { round, id }
  try {
    adb('logcat', '-c')
    shell(`am start -a android.intent.action.VIEW -d shapeofworld://world/${id} ${APP}`)
    const said = (type) => notes().find(({ words }) => words[0] === type && (type === 'closed' || words[1] === id))
    await until(() => said('ready'), 40_000, `${id} to be ready`)
    const at = (type) => said(type)?.at ?? NaN
    line.pictureMs = Math.round((at('poster') - at('open')) * 1000)
    line.readyMs = Math.round((at('ready') - at('open')) * 1000)
    await sleep(1400)
    const page = await connect()
    const size = await page.ask('[innerWidth, innerHeight]'), [w, h] = size.map((side) => side * density)
    if (round === 1) picture(`${id}-1`)
    const measured = page.ask(frames)
    shell(`input swipe ${Math.round(w * 0.35)} ${Math.round(h * 0.42)} ${Math.round(w * 0.68)} ${Math.round(h * 0.47)} 700`)
    shell(`input tap ${Math.round(w * 0.5)} ${Math.round(h * 0.42)}`)
    Object.assign(line, await measured)
    // Two steps on, with a finger on the button like anybody else.
    for (const _ of [1, 2]) {
      const spot = await page.ask(`(() => { const r = document.querySelector('.wk-next')?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2] })()`)
      if (spot) { shell(`input tap ${Math.round(spot[0] * density)} ${Math.round(spot[1] * density)}`); await sleep(1500) }
    }
    shell(`input swipe ${Math.round(w * 0.6)} ${Math.round(h * 0.44)} ${Math.round(w * 0.36)} ${Math.round(h * 0.4)} 500`)
    await sleep(700)
    line.step = await page.ask(`document.querySelector('.wk-steps [aria-current]')?.textContent || document.querySelector('.wk-steps [aria-current]')?.ariaLabel`)
    if (round === 1) picture(`${id}-2`)
    line.playMb = memory()
    page.close()
    // An edge swipe in the middle of play must not leave.
    if (round === 1) { shell(`input swipe 2 ${Math.round(h * 0.5)} ${Math.round(w * 0.5)} ${Math.round(h * 0.5)} 220`); await sleep(500); line.stayed = !said('closed') }
    await sleep(1000)
    shell('input keyevent 4')
    await until(() => said('closed'), 6000, `${id} to close`)
    await sleep(2200)
    line.restMb = memory()
    line.problems = notes().filter(({ tag, words }) => tag === 'WorldStage' || words[0] === 'error').map(({ words }) => words.join(' ').slice(0, 200))
  } catch (error) { line.failed = error.message; failed++; picture(`${id}-failed`); shell(`am force-stop ${APP}`); shell(`am start -W -n ${APP}/.MainActivity`); await sleep(3000) }
  report.worlds.push(line)
  console.log(JSON.stringify(line))
}
writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 1)}\n`)
adb('forward', '--remove', `tcp:${port}`)
process.exit(failed ? 1 : 0)
