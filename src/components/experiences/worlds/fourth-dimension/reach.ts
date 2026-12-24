/** Taking something out of a locked box. The box is closed in all its own directions; the way out is the one it does not have. */
import { clamp } from './space'

/** A closed box: half sizes of its outside and of the hollow, and how far it reaches into the extra direction. */
export type Vault = { middle: readonly number[]; outer: readonly number[]; inner: readonly number[]; deep: number }
export type Piece = { half: readonly number[]; deep: number }

/** True while the piece still shares some of the extra direction with the box, so walls are in its way. */
export const level = (vault: Vault, piece: Piece, away: number) => Math.abs(away) < vault.deep + piece.deep
const overlaps = (v: Vault, p: Piece, at: readonly number[], box: readonly number[]) => at.every((x, k) => Math.abs(x - v.middle[k]) < box[k] + p.half[k] - 1e-9)
const within = (v: Vault, p: Piece, at: readonly number[]) => at.every((x, k) => Math.abs(x - v.middle[k]) <= v.inner[k] - p.half[k] + 1e-9)
export const isInside = (v: Vault, at: readonly number[]) => at.every((x, k) => Math.abs(x - v.middle[k]) < v.inner[k])
/** True where the piece would be stuck in a wall. */
export const inWall = (v: Vault, p: Piece, at: readonly number[], away: number) => level(v, p, away) && overlaps(v, p, at, v.outer) && !within(v, p, at)

/** Moves the piece toward `to` and stops it at the walls. `hit` says a wall was in the way. */
export function slide(v: Vault, p: Piece, from: readonly number[], to: readonly number[], away: number): { at: number[]; hit: boolean } {
  let at = [...from], hit = false
  const far = Math.max(...to.map((x, k) => Math.abs(x - from[k]))), steps = Math.max(1, Math.ceil(far / 0.004))
  for (let i = 0; i < steps; i++) for (let k = 0; k < at.length; k++) {
    const next = [...at]; next[k] += clamp(to[k] - at[k], -0.004, 0.004)
    if (inWall(v, p, next, away)) hit = true; else at = next
  }
  return { at, hit }
}
/** May the piece come back level here, or is a wall in the way? */
export const canReturn = (v: Vault, p: Piece, at: readonly number[]) => !inWall(v, p, at, 0)
