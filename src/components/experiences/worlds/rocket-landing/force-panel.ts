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
  /** The mass as shown, tonnes to one decimal. */
  massTonnes: number
  /**
   * The net force as shown over the mass as shown (kN ÷ t = m/s²), so a student's arithmetic
   * from the screen gives the same number to the last digit. Off the unrounded value by at most
   * 2 kN ÷ mass plus the 0.05 t rounding of the mass (under 0.15 m/s² anywhere in the flight).
   */
  accel: { up: number; along: number }
  /** The total thrust as shown: the two thrust cells put together (√(up² + along²)), whole kN. */
  totalThrust: number
  /** The weight as shown (the gravity cell, made positive), whole kN. */
  weight: number
  /** The lowest thrust one engine can give here, whole kN. */
  minThrust: number
  /**
   * Ratios of the numbers as shown (r4 science review: 514 ÷ 326 showed 1.57, not 1.58): total
   * thrust ÷ weight and lowest thrust ÷ weight, so dividing the two figures on screen gives the
   * ratio on screen to the last digit.
   */
  thrustToWeight: number
  minThrustToWeight: number
}

/** Kilograms to tonnes with one decimal, as the panel shows the mass. */
export function shownTonnes(kilograms: number): number {
  return Number((kilograms / 1000).toFixed(1))
}

export function forceTable(f: Forces): ForceTable {
  const rows = forceRows(f).map((row) => ({ id: row.id, up: kiloNewtons(row.up), along: kiloNewtons(row.along) }))
  const net = rows.reduce((sum, row) => ({ up: sum.up + row.up, along: sum.along + row.along }), { up: 0, along: 0 })
  const massTonnes = shownTonnes(f.mass)
  const thrust = rows.find((row) => row.id === 'thrust')
  const totalThrust = thrust ? Math.round(Math.hypot(thrust.up, thrust.along)) : 0
  const weight = -(rows.find((row) => row.id === 'gravity')?.up ?? 0)
  const minThrust = kiloNewtons(f.minThrust)
  return {
    rows,
    net,
    massTonnes,
    accel: { up: net.up / massTonnes, along: net.along / massTonnes },
    totalThrust,
    weight,
    minThrust,
    thrustToWeight: weight > 0 ? totalThrust / weight : 0,
    minThrustToWeight: weight > 0 ? minThrust / weight : 0,
  }
}

/** Direction of the thrust for the caption: degrees from vertical and which way it leans. */
export function thrustLean(f: Forces): { degrees: number; toward: 'none' | 'downrange' | 'back' } {
  if (f.thrust <= 0) return { degrees: 0, toward: 'none' }
  const degrees = Math.abs((f.thrustTilt * 180) / Math.PI)
  if (degrees < 0.5) return { degrees: 0, toward: 'none' }
  return { degrees, toward: f.thrustTilt > 0 ? 'downrange' : 'back' }
}
