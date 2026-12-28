import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { SceneProps } from '../contract'
import { Scene } from '../Scene'
import { fixture } from './fixture'

// Simulate a persistent underlying canvas. A previously copied callback must never
// expose the picture after the parent removes the public capture capability.
vi.mock('./viewer', () => ({
  mountScene: (_host: HTMLElement, initial: SceneProps) => {
    let scene = initial
    return {
      update(next: SceneProps) { scene = next },
      capture() { return scene.picture ? 'local' : 'public' },
      dispose() {},
    }
  },
}))

it('revokes shared capture functions on local input and unmount', () => {
  const root = createRoot(document.createElement('div'))
  const props = fixture('tokens')
  const captureRef: { current: (() => string | null) | null } = { current: null }
  const showPublic = () => flushSync(() => root.render(createElement(Scene, { ...props, captureRef })))
  let last: (() => string | null) | null = null
  try {
    showPublic()
    const original = captureRef.current
    expect(original?.()).toEqual('public')
    flushSync(() => root.render(createElement(Scene, {
      ...props, stage: 'vision', picture: document.createElement('canvas'),
    })))
    expect(captureRef.current).toBeNull()
    expect(original?.()).toBeNull()
    showPublic()
    expect(original?.()).toBeNull()
    last = captureRef.current
    expect(last?.()).toEqual('public')
  } finally {
    root.unmount()
  }
  expect(captureRef.current).toBeNull()
  expect(last?.()).toBeNull()
})
