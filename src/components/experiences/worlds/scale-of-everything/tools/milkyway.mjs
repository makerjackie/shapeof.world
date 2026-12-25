import { createRequire } from 'node:module'; import { start } from './serve.mjs'
const { chromium } = createRequire(process.cwd() + '/package.json')('playwright'), s = await start(3505)
const b = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] }), p = await b.newPage(); p.on('console', m => console.log(m.text().slice(0, 600))); p.on('pageerror', m => console.log('E', m.message.slice(0, 600)))
await p.goto('http://127.0.0.1:3505/lab/milkyway.html'); await p.waitForFunction(() => window.ok, null, { timeout: 180000 })
const GC = JSON.parse(process.argv[2]), GY = JSON.parse(process.argv[3])
for (const size of process.argv.slice(4)) console.log(size, await p.evaluate(([a, b, c, n]) => window.shoot(a, b, c, n), [+size, GC, GY, `gal-${size}.f32`]))
await b.close(); s.close()
