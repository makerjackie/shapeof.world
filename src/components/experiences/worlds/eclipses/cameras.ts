/** Where the eye stands in each act. Scene units are Earth radii; the Sun lies along -x. */
import { Vector3 } from 'three'
import type { Camera } from './space'

const UP = new Vector3(0, 1, 0)
const lens = (far: number, fov: number) => 2 * far * Math.tan(fov * Math.PI / 360)

/**
 * Over the shadow, leaning back to see the curved edge of the Earth. North stays at the
 * top so that coasts are easy to recognise, with a turn towards where the shadow is going.
 * `far` 0 hangs just over the ground, 1 sees the whole ball.
 */
export function overShadow(spot: Vector3, ahead: Vector3, pole: Vector3, far: number, ax: number, ay: number, narrow: boolean): Camera {
  const up = spot.clone().normalize(), flat = (v: Vector3) => v.clone().addScaledVector(up, -v.dot(up)).normalize(), go = flat(flat(pole).addScaledVector(flat(ahead), 0.45))
  const k = far * far * (3 - 2 * far), tall = 0.05 + (narrow ? 0.95 : 0.66) * k + (narrow ? 5.6 : 3.3) * k * k * k, back = 0.04 + 0.6 * k + 0.4 * k * k
  const eye = spot.clone().addScaledVector(up, tall).addScaledVector(go, -back), look = spot.clone().multiplyScalar(1 - 0.82 * k * k * k)
  return { eye, look, up: go.multiplyScalar(1 - k * k).addScaledVector(UP, k * k).addScaledVector(up, 0.5).normalize(), fov: 38, ax, ay }
}

/** From the side, with the Earth and the Moon both in view at their true distance. `share` of the pane they fill. */
export function sideOn(moon: Vector3, upright: boolean, aspect: number, share: number, ax: number, ay: number): Camera {
  const fov = 14, along = moon.length() / share, far = (upright ? along : along / aspect) / lens(1, fov), mid = moon.clone().multiplyScalar(0.5)
  // On a tall screen the picture is turned: the Sun is up and the Earth is at the bottom.
  const eye = new Vector3(mid.x, mid.y + far * 0.022, mid.z + far)
  return { eye, look: mid, up: upright ? new Vector3(Math.sign(moon.x) || -1, 0, 0) : UP.clone(), fov, ax, ay }
}

/** Close on the Earth from the side, `tall` Earth radii of sky from top to bottom. */
export function nearEarth(tall: number, turn: number, ax: number, ay: number): Camera {
  const fov = 22, far = tall / lens(1, fov)
  return { eye: new Vector3(Math.sin(turn) * far, far * 0.045, Math.cos(turn) * far), look: new Vector3(), up: UP.clone(), fov, ax, ay }
}

/** Far out where the full Moon passes, looking across the Earth's shadow. */
export function nearShadow(tall: number, out: number, ax: number, ay: number): Camera {
  const fov = 22, far = tall / lens(1, fov)
  return { eye: new Vector3(out, far * 0.03, far), look: new Vector3(out, 0, 0), up: UP.clone(), fov, ax, ay }
}

/** Above one place on the globe, north up. */
export function overPlace(out: Vector3, far: number, ax: number, ay: number): Camera {
  return { eye: out.clone().normalize().multiplyScalar(far), look: new Vector3(), up: UP.clone(), fov: 30, ax, ay }
}

/** Part of the way from one view to another; distances shrink and grow by the same share each moment, and the eye slides in step with them, so what both views show never leaves the pane. */
export function between(a: Camera, b: Camera, k: number): Camera {
  const da = a.eye.clone().sub(a.look), db = b.eye.clone().sub(b.look), la = da.length(), lb = db.length(), long = Math.exp(Math.log(la) * (1 - k) + Math.log(lb) * k)
  const look = a.look.clone().lerp(b.look, Math.abs(Math.log(lb / la)) > .2 ? (long - la) / (lb - la) : k)
  return { eye: da.normalize().lerp(db.normalize(), k).normalize().multiplyScalar(long).add(look), look, up: a.up.clone().lerp(b.up, k).normalize(), fov: a.fov + (b.fov - a.fov) * k, ax: a.ax + (b.ax - a.ax) * k, ay: a.ay + (b.ay - a.ay) * k }
}

/** The visitor's own turn and zoom on top of a view. */
export function turned(c: Camera, yaw: number, pitch: number, zoom: number): Camera {
  if (!yaw && !pitch && zoom === 1) return c
  const out = c.eye.clone().sub(c.look), side = c.up.clone().cross(out).normalize(), up = c.up.clone()
  out.applyAxisAngle(up, yaw); side.applyAxisAngle(up, yaw); out.applyAxisAngle(side, pitch)
  return { ...c, eye: out.multiplyScalar(1 / zoom).add(c.look), up: up.applyAxisAngle(side, pitch) }
}
