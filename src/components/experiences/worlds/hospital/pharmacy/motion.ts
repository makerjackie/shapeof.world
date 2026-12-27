/** Local metres, +z towards the service window. Timings are narrative beats, not measured throughput. */
export const PICK = {
  onShelf: -1.95,
  shelfY: 2.07,
  shelfZ: -1.2,
  pitch: 0.055,
  beltX: 0.44,
  beltY: 1.09,
  beltZ: -0.68,
  windowX: 1.68,
  windowZ: 1.03,
  handedZ: 1.48,
  width: 0.218,
  height: 0.1,
  depth: 0.142,
  grasp: 0.22,
  placed: 0.53,
  checked: 0.88,
  handoff: 0.9,
} as const

/** The gantry and parcel move together only while the jaws are closed.
 * Derive every position from the scrubber so that scrubbing backwards also works.
 */
export function dispense(progress: number) {
  const p = Number.isFinite(progress) ? progress : 0
  function ease(a: number, b: number) {
    const f = Math.max(0, Math.min(1, (p - a) / (b - a)))
    return f * f * (3 - 2 * f)
  }

  const { onShelf, shelfY, shelfZ, beltX, beltY, beltZ, windowX, windowZ, handedZ } = PICK
  const extend = ease(0.15, 0.202) - ease(0.239, 0.313)
  const clamp = ease(0.202, PICK.grasp) - ease(PICK.placed, 0.555)
  const lift = 0.024 * (ease(PICK.grasp, 0.239) - ease(0.314, 0.5))
  const x = onShelf + (beltX - onShelf) * ease(0.314, 0.5)
  const y = shelfY + lift - (shelfY - beltY - 0.13) * ease(0.32, 0.49) - 0.13 * ease(0.5, PICK.placed)
  const z = shelfZ + (beltZ - shelfZ) * ease(0.239, 0.313)
  const along = ease(0.579, 0.675)
  const across = ease(0.675, 0.757)
  const deliver = (handedZ - windowZ) * ease(PICK.handoff, 0.99)
  return {
    mast: x + 1.35 * (1 - ease(0, 0.15)) - 1.04 * ease(0.614, 0.792),
    carriage: y - 0.7 * (1 - ease(0, 0.15)) + 0.28 * ease(0.555, 0.61),
    claw: beltZ + (shelfZ - beltZ) * extend,
    gap: PICK.width / 2 + (1 - clamp) * 0.021,
    x: x + (windowX - beltX) * across,
    y,
    z: z + (windowZ - beltZ) * along + deliver,
    pitch: PICK.pitch * (1 - ease(0.255, 0.313)),
    along, across, deliver,
    scan: ease(0.762, 0.856),
    checking: p >= 0.762 && p < 0.856,
    checked: p >= PICK.checked,
  }
}
