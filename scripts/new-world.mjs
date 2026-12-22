/**
 * Starts a new world: a working scene with the shared controls, both languages,
 * a test and its catalogue entry. It opens as "making", not in the directory.
 *
 *   pnpm world:new <id> --category cosmos-motion --zh 池塘一滴水 --en "A drop of pond water"
 *
 * Run it without --category to list the categories. See WORLDS.md.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'

const root = resolve(import.meta.dirname, '..')
const { values, positionals: [id] } = parseArgs({
  allowPositionals: true,
  options: { category: { type: 'string' }, zh: { type: 'string' }, en: { type: 'string' } },
})

const categoryFolder = join(root, 'src/data/content-graph/categories')
const parents = new Map(readdirSync(categoryFolder).filter(name => name.endsWith('.ts')).map(name => {
  const source = readFileSync(join(categoryFolder, name), 'utf8')
  return [name.slice(0, -3), source.match(/primaryParentId:\s*'([^']+)'/u)?.[1]]
}))
if (!id || !values.category || !parents.has(values.category)) {
  console.log('pnpm world:new <id> --category <category> --zh <中文名> --en <English name>\n\nCategories:')
  for (const [name, parent] of parents) console.log(`  ${name}${parent ? `  (${parent})` : ''}`)
  process.exit(1)
}
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(id)) throw new Error(`"${id}" must be lowercase words joined by hyphens`)
let folder = values.category
while (parents.get(folder)) folder = parents.get(folder)

const zh = values.zh ?? id
const en = values.en ?? id
const name = id.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join('')
const component = /^\d/u.test(name) ? `World${name}` : name
const text = value => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
const world = join(root, 'src/components/experiences/worlds', id)
if (existsSync(world)) throw new Error(`${world} already exists`)

const files = {
  [join(root, 'src/data/worlds/catalog', folder, `${id}.ts`)]: `import type { WorldExperience } from '../../types'

export default {
  id: ${text(id)},
  publication: 'making',
  title: ${text(zh)},
  poster: '/assets/posters/${id}.webp',
  posterMobile: '/assets/posters/mobile/${id}.webp',
  posterDesktop: '/assets/posters/desktop/${id}.webp',
  posterTitle: ${text(zh)},
  posterHook: '待写：一句话说清能做什么。',
  posterSource: '待写：依据什么建模',
  posterPosition: '50% 50%',
  question: '待写：这个世界回答的问题？',
  hook: '待写：打开后能看到什么、动手做什么。',
  payoff: '待写：玩完能说出的那句“原来如此”，以及哪些是示意。',
  topicLabel: '待写',
  translations: {
    en: {
      title: ${text(en)},
      posterTitle: ${text(en)},
      posterHook: 'To write: what you can do here, in one line.',
      posterSource: 'To write: what the model is based on',
      question: 'To write: the question this world answers?',
      hook: 'To write: what you see and what you can do.',
      payoff: 'To write: what becomes clear, and what is illustrative.',
      topicLabel: 'To write',
    },
  },
  primaryCategoryId: ${text(values.category)},
  runtime: 'scene-3d',
  difficulty: 'intro',
  lane: 'structure',
  renderer: ${text(id)},
  experiencePolicy: { entryMode: 'direct', shellMode: 'minimal' },
  duration: 300,
  evidence: 'modeled',
  accent: '#ffb468',
  related: [],
  sources: [],
  provenance: { origin: 'human-led' },
  presentation: 'full-bleed',
  transferBudgetMb: 6,
  fallback: 'poster',
} satisfies WorldExperience
`,
  [join(world, 'index.tsx')]: `export { ${component} as worldRenderer } from './${component}'
`,
  [join(world, `${component}.tsx`)]: `import { useState } from 'react'
import { ArrowCounterClockwise, Planet, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { Scene } from './Scene'
import './styles/${id}.css'

const modes = ['look', 'open'] as const
type ModeId = (typeof modes)[number]

export function ${component}({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  // A shared link opens where the sender was.
  const incoming = useIncomingShareState()
  const [mode, setMode] = useState<ModeId>(() => readOption(incoming, 'mode', modes, 'look'))
  const [spread, setSpread] = useState(() => readNumber(incoming, 'spread', 1, { min: 0, max: 1 }))
  const [view, setView] = useState(0)
  useShareableState({ state: { mode, spread } })

  return (
    <WorldStage id=${JSON.stringify(id)} label={tx(${text(zh)})} controls={controls}>
      <Scene key={view} opening={mode === 'look'} spread={mode === 'open' ? spread : 0} />
      {mode === 'look' ? (
        <WorldTitle opening title={tx(${text(zh)})} text={tx('拖动看看，再把它拆开。')}>
          <Action primary icon={Stack} onClick={() => setMode('open')}>{tx('拆开看看')}</Action>
        </WorldTitle>
      ) : (
        <>
          <WorldTitle title={tx('里面有什么')} text={tx('拖动滑块，把外壳一层层移开。')} />
          <Transport label={tx('拆开程度')} value={spread} onChange={setSpread} start={tx('合拢')} end={tx('展开')} />
        </>
      )}
      <ModeBar label={tx('选择体验')} value={mode} onChange={setMode} modes={[
        { id: 'look', label: tx('自由环绕'), icon: Planet },
        { id: 'open', label: tx('结构拆解'), icon: Stack },
      ]} />
      <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools><Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={() => setView(count => count + 1)} /></Tools>
    </WorldStage>
  )
}
`,
  [join(world, 'Scene.tsx')]: `import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useMemo } from 'react'
import { FitView } from '~/components/experiences/world-kit/FitView'
import { shells } from './model'

/** Everything drawn in 3D. Text and buttons stay in the world component. */
export function Scene({ spread, opening }: { spread: number; opening: boolean }) {
  const layers = useMemo(() => shells(spread), [spread])
  return (
    <Canvas camera={{ fov: 34 }} dpr={[1, 2]}>
      <FitView radius={1.5} beside={opening} />
      <color attach="background" args={['#050a12']} />
      <hemisphereLight args={['#bcd6ff', '#1a120c', 0.7]} />
      <directionalLight position={[5, 6, 4]} intensity={2.6} />
      {layers.map(({ radius, offset, color }) => (
        <mesh key={radius} position={[offset, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <sphereGeometry args={[radius, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={color} roughness={0.45} metalness={0.2} side={2} />
        </mesh>
      ))}
      <OrbitControls enablePan={false} minDistance={3} maxDistance={24} />
    </Canvas>
  )
}
`,
  [join(world, 'model.ts')]: `/** The numbers behind the picture, kept apart from drawing so they can be tested. */
export function shells(spread: number) {
  return [
    { radius: 1.3, color: '#d98a4e' },
    { radius: 1, color: '#e9d3a8' },
    { radius: 0.62, color: '#7fb6d9' },
  ].map((layer, index) => ({ ...layer, offset: (1 - index) * 1.1 * Math.min(1, Math.max(0, spread)) }))
}
`,
  [join(world, 'model.test.ts')]: `import { expect, it } from 'vitest'
import { shells } from './model'

it('closes at zero and opens in order', () => {
  expect(shells(0).every(({ offset }) => Math.abs(offset) === 0)).toBe(true)
  const offsets = shells(1).map(({ offset }) => offset)
  expect(offsets).toEqual([...offsets].sort((a, b) => b - a))
})
`,
  [join(world, 'styles', `${id}.css`)]: `/* Only what the shared controls do not cover. Start every selector with .wk[aria-label] or your own class. */
`,
  [join(world, 'SOURCE.md')]: `# ${zh}

- 依据：
- 第三方素材（文件、来源、许可）：无
- 示意部分：
`,
  [join(root, 'src/i18n/experience-en-overrides', `${id}.json`)]: `${JSON.stringify({
    [zh]: en,
    '拖动看看，再把它拆开。': 'Drag to look around, then take it apart.',
    拆开看看: 'Take it apart',
    里面有什么: 'What is inside',
    '拖动滑块，把外壳一层层移开。': 'Move the slider to lift the shells away one by one.',
    拆开程度: 'How far it is open',
    合拢: 'Close',
    展开: 'Open',
    选择体验: 'Choose a view',
    自由环绕: 'Orbit',
    结构拆解: 'Take apart',
    '拖动旋转 · 滚轮或双指缩放': 'Drag to turn · scroll or pinch to zoom',
    复位: 'Reset',
  }, null, 2)}
`,
}
for (const [file, content] of Object.entries(files)) {
  mkdirSync(resolve(file, '..'), { recursive: true })
  writeFileSync(file, content)
}

for (const [args, env] of [[['generate-experience-dictionaries.mjs'], { ONEWORLD_I18N_IDS: id }], [['generate-world-summaries.mjs']], [['generate-world-artifacts.mjs']]]) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', args[0])], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })
  if (result.status !== 0) process.exit(result.status ?? 1)
}
console.log(`
${zh} is ready: pnpm dev, then open /${id}
Next: WORLDS.md
`)
