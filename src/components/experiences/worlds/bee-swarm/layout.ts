import { clamp, FAR, mix, NEAR, sitePoint, SPEED, timing, type Site } from './model'

export const GROUP_MM = 385
export const PATCH_MM = 68, SCOUT_MM = 20
export function framing(width: number, height: number) {
  const portrait = width / height < .9 || (width <= 720 && height > 510)
  const small = height < 710, low = height < 511
  const anchorX = width * (portrait ? .51 : .68)
  const anchorY = height * (portrait ? (small ? .404 : .36) : low ? .192 : .227)
  const proportion = portrait ? (small ? .407 : .482) : low ? .602 : .611
  const mm = Math.min(proportion * height, width * (portrait ? 1.12 : .63)) / GROUP_MM
  const imageH = Math.max(height * (portrait ? 1.078 : 1), width / 1.5)
  const imageW = imageH * 1.5
  const left = clamp(anchorX - imageW * (portrait ? .698 : .68), width - imageW, 0)
  const top = anchorY - imageH * .241
  const focusX = width * (portrait ? .506 : .69)
  const focusY = height * (portrait ? (small ? .637 : .651) : low ? .493 : .481)
  const room = Math.min(height * (portrait ? (small ? .338 : .387) : .728), width * (portrait ? .863 : .56))

  // A small patch of meadow is a plan view, with the solar bearing at its top.
  const cx = width * (portrait ? .5 : low ? .217 : .207), cy = height * (portrait ? (small ? .378 : .351) : low ? .606 : .647)
  const sunY = height * (portrait ? (small ? .245 : .21) : (low ? .371 : .372))
  const maxR = Math.min(width * (portrait ? .211 : .147), height * (portrait ? (small ? .07 : .087) : low ? .135 : .185))
  const minR = maxR * (portrait ? .36 : .304)
  return { width, height, portrait, low, anchorX, anchorY, mm, left, top, imageW, imageH, focusX, focusY, room, cx, cy, sunY, maxR, minR }
}
export type Frame = ReturnType<typeof framing>

export function oak(frame: Frame, site: Site) {
  const { cx, cy, minR, maxR, portrait } = frame
  const p = sitePoint(site, minR, maxR)
  const side = clamp(maxR * mix(.78, .44, (site.metres - NEAR) / (FAR - NEAR)), portrait || frame.low ? 32 : 37, 104)
  return { x: cx + p.x, y: cy - p.y, side }
}

/** Fit the whole run and the two turns, including tips of the antennae.
 * A single scale per distance keeps the camera fixed through the figure eight. */
export function macroScale(frame: Frame, metres: number) {
  const travel = SPEED * timing(metres).waggle
  const size = frame.room / (17.9 + .887 * travel)
  const { width, height, focusX, focusY, portrait, low } = frame
  const high = portrait ? height * .424 : low ? 50 : 57
  const lowEdge = portrait ? height - 122 : low ? height - 63 : Math.min(height - 91,height * .886)
  const margin = Math.min(width - focusX - 7, focusY - high, lowEdge - focusY)
  return Math.min(size, Math.max(1,margin) / (travel * .5 + 10.91))
}

/** Two apertures cut into different parts of the same side of the image. */
export function options(frame: Frame) {
  const { portrait, width:w, height:h, low } = frame
  const unit = Math.min(w * (portrait ? .332 : .175),h * (portrait ? .176 : .31))
  const first = { x:w*(portrait ? .265 : .141), y:h*(portrait ? .322 : low ? .533 : .498) }
  const second = { x:w*(portrait ? .74 : .343), y:h*(portrait ? .335 : low ? .598 : .626) }
  const side = Math.min(w*(portrait ? 1.27 : .732),h*(portrait ? .661 : 1.13))
  return { first,second,unit,side,x:w*(portrait?.497:.703),y:h*(portrait?.657:.48) }
}

export function entrance(frame: Frame, pan: { x:number; y:number }) {
  const { width:w, height:h, portrait, low } = frame
  const breadth = Math.min(w * (portrait ? 2.32 : 1.88), h * (portrait ? 1.52 : low ? 1.9 : 2.28))
  return { x:w*(portrait ? .508 : .695) + pan.x, y:h*(portrait ? .605 : low ? .491 : .49) + pan.y, breadth }
}
