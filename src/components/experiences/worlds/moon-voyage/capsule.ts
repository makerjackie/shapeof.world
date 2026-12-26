/** Columbia. Local +Y runs from the ablative shield to the docking port.
 * The Saturn stack, orbital and recovery views use the same silhouette.
 * At 24,000 ft only the forward cover departs. */
import * as T from 'three'
import { flange } from './hardware'
import { Kit, looks, put, type Look } from './kit'
import { mix, vec } from './math'

const silver: Look = [.83, .835, .84, .84, .29, .095]
const gasket: Look = [.038, .033, .03, .35, .49, .018]
const trim: Look = [.5, .493, .48, .72, .3, .025]
const bolts: Look = [.3, .292, .28, .79, .35, 0]
const shellRadius = (y: number) => mix(1.9, 1.05, (y - .46) / 1.64)

export function commandModule(body: Kit, cover = body) {
  body.turned(looks.dark, [[0, -.28], [.43, -.265], [.9, -.22], [1.6, -.06], [1.9, .12]], 72)
  body.turned(silver, [[1.9, .12], [1.955, .3], [1.9, .46], [1.05, 2.1]], 72)
  cover.turned(silver, [[1.05, 2.1], [.62, 2.72], [.42, 2.86], [.42, 3.1], [0, 3.12]], 56)
  flange(body, looks.dark, 1.953, .316, .025, .007, 72)
  flange(body, trim, 1.904, .456, .02, .012, 72)
  flange(cover, looks.dark, .416, 3.015, .055, .046)
  flange(cover, looks.steel, .418, 3.08, .046, .028)
  flange(cover, bolts, .343, 3.116, .011, .025)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + .15
    const station = (r: number, h: number) => vec(Math.sin(a) * r, h, Math.cos(a) * r)
    body.rod(bolts, station(1.904, .46), station(1.053, 2.1), .007, 4)
    cover.rod(looks.steel, station(1.053, 2.1), station(.622, 2.72), .009, 4)
    cover.rod(gasket, station(.378, 3.1), station(.378, 3.128), .016)
    for (let j = 0; j < 4; j++) {
      const b = a + j * Math.PI / 24
      const pin = (r: number) => vec(Math.sin(b) * r, .383, Math.cos(b) * r)
      body.rod(trim, pin(1.918), pin(1.941), .012, 5)
    }
  }
  // The centre pane is on the hinged side hatch, with two separate pairs
  // of windows for looking out and for sighting along the docking axis.
  for (const [a, y, w, h] of [[0, 1.55, .34, .36], [.75, 1.3, .3, .34], [-.75, 1.3, .3, .34],
    [.32, 1.95, .22, .3], [-.32, 1.95, .22, .3]]) {
    const frame = put(0, 0, 0, 0, a).multiply(put(0, y, shellRadius(y) + .018, -Math.atan(.85 / 1.64)))
    const plate = (look: Look, width: number, height: number, z: number) =>
      body.add(look, new T.BoxGeometry(width, height, .039), frame.clone().multiply(put(0, 0, z)))
    plate(looks.steel, w + .108, h + .108, .004)
    plate(gasket, w + .036, h + .036, .021)
    plate(looks.glass, w, h, .031)
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      body.add(bolts, new T.SphereGeometry(.012, 5, 3),
        frame.clone().multiply(put((w / 2 + .033) * side, (h / 2 + .034) * end, .024)))
    }
  }
  const corner = (x: number, y: number) => vec(x, y, Math.sqrt(shellRadius(y)**2 - x*x) + .013)
  for (const s of [-1, 1]) {
    body.rod(gasket, corner(.47 * s, .87), corner(.427 * s, 1.73), .015)
    body.rod(gasket, corner(.427 * s, 1.73), corner(.31 * s, 1.82), .015)
    for (const y of [.87, 1.82]) {
      const width = y === .87 ? .47 : .31
      for (let i = 0; i < 6; i++) {
        body.rod(gasket, corner(s * width * (i / 6), y), corner(s * width * ((i + 1) / 6), y), .015)
      }
    }
    for (const y of [.978, 1.159, 1.37, 1.608]) {
      const p = corner(s * .445, y)
      body.box(s === 1 ? trim : bolts, .115, .057, .046, p.x, p.y, p.z, -.478, .28 * s)
    }
  }
  body.box(trim, .18, .072, .07, .191, 1.09, shellRadius(1.09), -.48)
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + .42
    const point = (r: number, y: number) => vec(Math.sin(a) * r, y, Math.cos(a) * r)
    body.rod(trim, point(1.733, .707), point(1.81, .747), .099, 10)
    body.rod(looks.black, point(1.806, .74), point(1.818, .751), .076, 10)
    body.rod(looks.dark, point(1.435, -.06), point(1.435, -.124), .071, 10)
  }
  if (body === cover) return
  // The exposed recovery compartment, attachment points and mortar wells.
  body.turned(gasket, [[1.05, 2.1], [.98, 2.16], [.54, 2.145], [.52, 2.42], [.46, 2.44], [.44, 2.16], [0, 2.16]], 48)
  flange(body, looks.steel, .501, 2.388, .061, .028, 48)
  cover.turned(gasket, [[.997, 2.124], [.58, 2.71], [.401, 2.84], [.38, 3.05], [0, 3.05]], 48)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    const at = (y: number) => vec(Math.sin(a) * .731, y, Math.cos(a) * .731)
    body.rod(i % 4 ? trim : looks.white, at(2.12), at(2.26), .135, 12)
    body.rod(gasket, at(2.23), at(2.268), .106, 12)
  }
}
