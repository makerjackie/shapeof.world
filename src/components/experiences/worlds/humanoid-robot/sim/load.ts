import loadMujoco from '@mujoco/mujoco'
import mujocoWasmUrl from '@mujoco/mujoco/mujoco.wasm?url'

import robotXml from '../assets/g1_12dof.physics.xml?raw'
import sceneXml from '../assets/scene.physics.xml?raw'
import policyUrl from '../assets/g1-policy.bin?url'
import visualUrl from '../assets/g1-visual.bin?url'
import { LstmPolicy } from './policy'
import { HumanoidSim } from './simulation'
import { decodeVisualPack, inflateIfGzip, type VisualMesh } from './visual-pack'

export type LoadTimings = { engineMs: number; compileMs: number; visualMs: number; totalMs: number }
export type LoadedHumanoid = { sim: HumanoidSim; meshes: Array<VisualMesh>; timings: LoadTimings }

/** Physics and network files, also used to list what the first visit downloads. */
export const RUNTIME_ASSET_URLS = { mujocoWasmUrl, policyUrl, visualUrl } as const

async function fetchBytes(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return new Uint8Array(await response.arrayBuffer())
}

/**
 * Download the MuJoCo engine, the network weights and the visual meshes in parallel, then compile
 * the physics model. The physics model never sees a mesh: it is the 9 KB XML, compiled in tens of
 * milliseconds, while the meshes go straight to three.js.
 */
export async function loadHumanoid(signal: AbortSignal): Promise<LoadedHumanoid> {
  const started = performance.now()
  const enginePromise = loadMujoco({
    locateFile: (path: string) => (path.endsWith('.wasm') ? mujocoWasmUrl : path),
  }).then((engine) => ({ engine, at: performance.now() }))
  const policyPromise = fetchBytes(policyUrl, signal)
  const visualPromise = fetchBytes(visualUrl, signal)
    .then(inflateIfGzip)
    .then((raw) => {
      const decodeStarted = performance.now()
      const meshes = decodeVisualPack(raw)
      return { meshes, ms: performance.now() - decodeStarted }
    })
  const [{ engine, at }, policyBytes, visual] = await Promise.all([enginePromise, policyPromise, visualPromise])
  signal.throwIfAborted()
  const compileStarted = performance.now()
  const sim = new HumanoidSim(engine, { scene: sceneXml, robot: robotXml }, LstmPolicy.fromBuffer(policyBytes))
  const done = performance.now()
  return {
    sim,
    meshes: visual.meshes,
    timings: { engineMs: at - started, compileMs: done - compileStarted, visualMs: visual.ms, totalMs: done - started },
  }
}
