import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs'
const [, , out, assets, repo] = process.argv, sharp = createRequire(repo + '/')(repo + '/node_modules/.pnpm/sharp@0.34.5/node_modules/sharp')
const [width, height] = JSON.parse(readFileSync(out + '/size.json', 'utf8'))
for (const quality of [70, 80, 88, 94]) { const b = await sharp(readFileSync(out + '/light.raw'), { raw: { width, height, channels: 1 } }).webp({ quality, effort: 6, smartSubsample: true }).toBuffer(); console.log(quality, width, height, b.length); if (quality === 80) writeFileSync(assets + '/light.webp', b) }
