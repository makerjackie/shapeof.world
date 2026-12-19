import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { LstmPolicy, POLICY_FLOATS, POLICY_SHAPE } from './sim/policy'

const assets = resolve(import.meta.dirname, 'assets')
const weights = readFileSync(resolve(assets, 'g1-policy.bin'))
const manifest = JSON.parse(readFileSync(resolve(assets, 'manifest.json'), 'utf8')) as {
  outputs: Array<{ file: string; bytes: number; sha256: string }>
  upstream: { inputs: Record<string, string> }
}
type Sequence = { name: string; obs: Array<Array<number>>; actions: Array<Array<number>>; hFinal: Array<number>; cFinal: Array<number> }
const reference = JSON.parse(readFileSync(resolve(assets, 'policy-reference.json'), 'utf8')) as {
  sourceSha256: string
  sequences: Array<Sequence>
}

/**
 * Tolerance against the original TorchScript module (motion.pt, before any conversion).
 * Torch runs float32, this runs float64 on the same float32 weights; the export-time numpy
 * check measured 2.3e-6. 1e-4 is about 1/400 of a degree of joint target (x 0.25 rad).
 */
const ACTION_TOLERANCE = 1e-4

function run(policy: LstmPolicy, sequence: Sequence) {
  policy.reset()
  let maxError = 0
  for (let i = 0; i < sequence.obs.length; i++) {
    const actions = policy.step(Float32Array.from(sequence.obs[i]))
    for (let j = 0; j < POLICY_SHAPE.outputs; j++) maxError = Math.max(maxError, Math.abs(actions[j] - sequence.actions[i][j]))
  }
  let stateError = 0
  for (let k = 0; k < POLICY_SHAPE.lstm; k++) {
    stateError = Math.max(stateError, Math.abs(policy.h[k] - sequence.hFinal[k]), Math.abs(policy.c[k] - sequence.cFinal[k]))
  }
  return { maxError, stateError }
}

describe('G1 policy in plain JS', () => {
  it('ships the exported float32 weights unchanged', () => {
    expect(weights.byteLength).toBe(POLICY_FLOATS * 4)
    expect(POLICY_FLOATS).toBe(31_404) // LSTM 28,928 + MLP 2,476
    const record = manifest.outputs.find((output) => output.file === 'g1-policy.bin')
    expect(record?.sha256).toBe(createHash('sha256').update(weights).digest('hex'))
    expect(reference.sourceSha256).toBe(manifest.upstream.inputs['deploy/pre_train/g1/motion.pt'])
    expect(reference.sourceSha256.startsWith('cf668f75')).toBe(true)
  })

  it.each(reference.sequences.map((sequence) => [sequence.name, sequence] as const))(
    'matches the TorchScript reference on %s within 1e-4',
    (_name, sequence) => {
      const policy = LstmPolicy.fromBuffer(weights)
      const { maxError, stateError } = run(policy, sequence)
      expect(sequence.obs.length).toBeGreaterThanOrEqual(16)
      expect(maxError).toBeLessThan(ACTION_TOLERANCE)
      expect(stateError).toBeLessThan(ACTION_TOLERANCE)
    },
  )

  it('carries memory between calls and forgets it on reset', () => {
    const policy = LstmPolicy.fromBuffer(weights)
    const obs = Float32Array.from(reference.sequences[0].obs[5])
    policy.reset()
    const first = Float32Array.from(policy.step(obs))
    const second = Float32Array.from(policy.step(obs))
    expect(first).not.toEqual(second) // same input, different memory, different output
    policy.reset()
    expect(Float32Array.from(policy.step(obs))).toEqual(first)
  })

  it('rejects a weight file of the wrong size', () => {
    expect(() => new LstmPolicy(new Float32Array(10))).toThrow(/expected 31404/)
  })
})
