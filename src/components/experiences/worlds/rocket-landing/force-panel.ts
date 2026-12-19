/**
 * What the forces panel lists, kept apart from the React code so its arithmetic is tested
 * (force-panel.test.ts, mission.test.ts): every force on the stage appears in exactly one row,
 * the rows add up to the net force, and the net force over the mass is the acceleration of the
 * trajectory. Two columns: along the local vertical (up positive) and along the ground
 * (downrange positive).
 */

import type { Forces } from './mission'

export type ForceRowId = 'thrust' | 'gravity' | 'drag' | 'deck'

/** One force, newtons. */
export type ForceRow = { id: ForceRowId; up: number; along: number }

/** Every force acting now. The deck row appears from touchdown on. */
export function forceRows(f: Forces): Array<ForceRow> {
  const rows: Array<ForceRow> = [
    { id: 'thrust', up: f.thrustUp, along: f.thrustEast },
    { id: 'gravity', up: f.gravityUp, along: 0 },
    { id: 'drag', up: f.dragUp, along: f.dragEast },
  ]
  if (f.contact !== 'air') rows.push({ id: 'deck', up: f.deckUp, along: f.deckEast })
  return rows
}

/** Newtons to whole kilonewtons for the screen, never −0. */
export function kiloNewtons(newtons: number): number {
  return Math.round(newtons / 1000) || 0
}

export type ForceTable = {
  /** Whole kilonewtons, as shown. */
  rows: Array<{ id: ForceRowId; up: number; along: number }>
  /** The sum of the rows as shown, kN, so each row adds up on screen. */
  net: { up: number; along: number }
  /**
   * The net force as shown over the mass, m/s², so a student's arithmetic from the screen gives
   * the same number. Within 2 kN ÷ mass (under 0.1 m/s²) of the unrounded value.
   */
  accel: { up: number; along: number }
}

export function forceTable(f: Forces): ForceTable {
  const rows = forceRows(f).map((row) => ({ id: row.id, up: kiloNewtons(row.up), along: kiloNewtons(row.along) }))
  const net = rows.reduce((sum, row) => ({ up: sum.up + row.up, along: sum.along + row.along }), { up: 0, along: 0 })
  return { rows, net, accel: { up: (net.up * 1000) / f.mass, along: (net.along * 1000) / f.mass } }
}

/** Direction of the thrust for the caption: degrees from vertical and which way it leans. */
export function thrustLean(f: Forces): { degrees: number; toward: 'none' | 'downrange' | 'back' } {
  if (f.thrust <= 0) return { degrees: 0, toward: 'none' }
  const degrees = Math.abs((f.thrustTilt * 180) / Math.PI)
  if (degrees < 0.5) return { degrees: 0, toward: 'none' }
  return { degrees, toward: f.thrustTilt > 0 ? 'downrange' : 'back' }
}
