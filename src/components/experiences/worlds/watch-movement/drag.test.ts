// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { captureDrag, gripFor } from './drag'

function pointer(type: string, pointerId = 1, x = 20, y = 40) {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true })
  return Object.assign(e, { pointerId }) as PointerEvent
}
function grab() {
  const grip = document.createElement('button'), label = document.createElement('span')
  grip.appendChild(label)
  grip.setPointerCapture = vi.fn()
  grip.hasPointerCapture = () => true
  grip.releasePointerCapture = vi.fn()
  const first = pointer('pointerdown')
  label.dispatchEvent(first)
  const moved = { current: false }, move = vi.fn(), end = vi.fn()
  const cancel = captureDrag(first, moved, move, end)
  return { grip, moved, move, end, cancel }
}

describe('watch grips', () => {
  it('only engages a control in its own chapter', () => {
    expect(gripFor('spring', 'crown')).toBe('crown')
    expect(gripFor('balance', 'regulator')).toBe('regulator')
    expect(gripFor('train', 'crown')).toBeUndefined()
    expect(gripFor('apart', 'regulator')).toBeUndefined()
  })

  it('keeps the first finger, ignores jitter and counts only signed motion after capture', () => {
    const { grip, moved, move, end, cancel } = grab()
    expect(grip.setPointerCapture).toHaveBeenCalledWith(1)
    window.dispatchEvent(pointer('pointermove', 1, 20, 38))
    window.dispatchEvent(pointer('pointermove', 2, 10, 10))
    window.dispatchEvent(pointer('pointerup', 2))
    expect(move).not.toHaveBeenCalled()
    expect(end).not.toHaveBeenCalled()
    window.dispatchEvent(pointer('pointermove', 1, 21, 32))
    window.dispatchEvent(pointer('pointermove', 1, 25, 33))
    expect(move.mock.calls.map(call => call.slice(1))).toEqual([[1, -8], [4, 1]])
    window.dispatchEvent(pointer('pointerup'))
    cancel()
    expect(moved.current).toBe(true)
    expect(end).toHaveBeenCalledTimes(1)
    expect(grip.releasePointerCapture).toHaveBeenCalledWith(1)
  })

  it.each(['pointercancel', 'lostpointercapture', 'blur', 'pagehide', 'chapter'])(
    'releases orbit exactly once on %s without committing a click', type => {
      const { moved, move, end, cancel } = grab()
      window.dispatchEvent(pointer('pointermove', 1, 20, 32))
      if (type === 'chapter') cancel()
      else window.dispatchEvent(pointer(type))
      window.dispatchEvent(pointer('pointermove', 1, 20, 16))
      window.dispatchEvent(pointer('pointerup'))
      expect(move).toHaveBeenCalledTimes(1)
      expect(end).toHaveBeenCalledTimes(1)
      expect(moved.current).toBe(false)
    },
  )
})
