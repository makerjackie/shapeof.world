import * as T from 'three'
import { Batch, group, painted, pi, random, tau, type XYZ } from './craft'
import { liveries } from './aircraft-paint'
import { lights } from './pavement'

const dark = '#233544', steel = '#6d858f', shell = '#d3dcd9', warm = '#ffdd8e'
type Lamps = Parameters<typeof lights>[1]

/** A few hundred faces per distant aeroplane, merged into the concourse.
 * At the closest camera, these ships are only a few dozen pixels tall. */
function outline(batch: Batch, x: number, z: number, scheme: number, size: number) {
  const { dark: body, trim, sea } = liveries[scheme % liveries.length]
  const pt = (u: number, v: number, w: number): XYZ => [x + size * u, v * size, z + w * size]
  const form = [
    [-18.8, 5.37, .15], [-11.5, 4.5, 1.56], [-7, 4.15, 1.99], [13.9, 4.15, 1.99],
    [16.6, 4, 1.64], [18.32, 3.69, .86], [18.8, 3.62, .09],
  ]
  function edge(j: number, i: number): XYZ {
    const [pos, height, radius] = form[j], a = tau * i / 10
    return pt(pos, height + radius * Math.cos(a), radius * Math.sin(a))
  }
  for (let j = 0; j < form.length - 1; j++) for (let k = 0; k < 10; k++) {
    const col = k > 3 && k < 6 || !j ? body : j === 4 && (k === 1 || k === 8) ? dark : '#e4e3d9'
    batch.quad(edge(j, k), edge(j, k + 1), edge(j + 1, k + 1), edge(j + 1, k), col)
  }
  batch.quad(pt(-14, 5, 0), pt(-6, 5, 0), pt(-14.4, 11.78, 0), pt(-17.1, 11.78, 0), body)
  batch.beam(pt(-12.4, 7.25, 0), pt(-16.3, 10.42, 0), size * .46, trim, 'paint', true)
  batch.beam(pt(-10.4, 6.8, 0), pt(-16.3, 9.32, 0), size * .21, sea, 'paint', true)
  batch.stripe(x - 21 * size, z, x + 17 * size, z, 3.4 * size, '#4e5b64', .068)
  for (const k of [-1, 1]) {
    batch.quad(pt(5, 3.29, k), pt(-3, 3.09, k), pt(-8.4, 4.27, k * 17.9), pt(-6.96, 4.24, k * 17.9), '#bdc3c5')
    batch.quad(pt(-14, 5, k), pt(-9.7, 5, k), pt(-15.4, 5.7, k * 6.2), pt(-16.7, 5.7, k * 6.2), shell)
    batch.beam(pt(-7.8, 4.23, k * 17.84), pt(-8.23, 5.88, k * 18.11), .27 * size, body, 'paint', true)
    batch.beam(pt(3.2, 1.9, k * 5.8), pt(7.21, 1.9, k * 5.8), 1.29 * size, body, 'paint')
    batch.beam(pt(7.2, 1.9, k * 5.8), pt(7.43, 1.9, k * 5.8), 1.15 * size, dark, 'paint')
    batch.beam(pt(-.2, .15, k * 3.8), pt(1.1, 2.89, k * 3.8), .41 * size, dark, 'paint', true)
    batch.beam(pt(-8, 4.4, k * 1.97), pt(13.31, 4.4, k * 1.97), .1 * size, dark, 'paint', true)
  }
  batch.beam(pt(13.7, .04, 0), pt(13.7, 2.5, 0), .21 * size, dark, 'paint', true)
}

function concourse(parent: T.Group, z0: number, count: number, apron: boolean, points: Lamps) {
  const b = new Batch(), rand = random(901 + count)
  const step = apron ? 60 : 54, width = step * count, side = apron ? 8 : 32
  const bottom = z0 - width / 2
  const lip = (z: number) => 19.5 + 2.05 * Math.cos((z - z0) * tau / (step * 2))
  const skin = (z: number, s: number, offset = 0): XYZ => [
    side - 10 + 86 * s, lip(z) + 9.3 * Math.sin(pi * s) - 3.6 * s + offset, z,
  ]
  // Folded roof with recessed skylights. The eave casts a deep band over the glazing.
  const divs = 10
  for (let j = 0; j < count * divs; j++) {
    const z = bottom + j * step / divs, w = step / divs
    for (let i = 0; i < 9; i++) {
      const a = i / 9, c = (i + 1) / 9
      b.quad(skin(z, a), skin(z + w, a), skin(z + w, c), skin(z, c),
        i === 3 || i === 6 ? '#527483' : j % 2 ? '#bfc9ca' : shell)
    }
    b.quad(skin(z, 0), skin(z, 0, -1.4), skin(z + w, 0, -1.4), skin(z + w, 0), '#7c8b91')
    b.beam(skin(z, 0, -.84), skin(z + w, 0, -.84), .17, '#ffe5ab', 'lit', true)
    const h = lip(z)
    const blue = ['#3a657a', '#29485d', '#203e50', '#3a5b6c'][Math.floor(rand() * 4)]
    b.box(side + .78, h * .5 + .5, z + w * .5, 2.6, h + 1, w + .03, blue, 'steel')
    b.box(side - .92, h * .5, z, .5, h, .39, '#789099')
    b.box(side - .64, 11.13, z + w * .5, .7, .24, w, rand() > .26 ? '#f5d88c' : '#768f96', 'lit')
    if (j % 3 === 0) {
      b.beam([side - 1, 4, z], skin(z, .03, -1), .37, '#ccd3ce', 'paint', true)
      b.beam([side - 1, 7, z], skin(z + w, .05, -1), .23, '#afbabc', 'paint', true)
    }
  }
  b.box(side + 37, 7.2, z0, 69, 15.4, width, '#4a5a65')
  b.box(side - 1, 2.28, z0, 2, 4.56, width, '#49585d')
  b.box(side - .98, 5.8, z0, 1, 1.13, width, shell)
  // Broad cast shadow under the apron-facing side, baked for the long shots.
  b.stripe(side - 15, bottom, side - 15, bottom + width, 31, '#69737a', -.037)
  if (apron) {
    for (const x of [-122, -82, -45]) b.stripe(x, bottom, x, bottom + width, .47, '#ecad44', .01)
    for (const x of [-71, -58]) b.stripe(x, bottom, x, bottom + width, .29, shell, .018)
  }
  for (let j = 0; j < count; j++) {
    const z = bottom + (j + .5) * step, x = side - 34
    const occupied = j % 7 !== 4
    const scale = j % 4 === 1 && apron ? 1.34 : 1
    const door = x + 13.7 * scale
    if (occupied && apron) outline(b, x, z, j + 1, scale)
    if (apron) {
      b.stripe(-119, z, x + 18, z, .42, '#eeb256', .03)
      b.stripe(x - 26, z + 23, x + 25, z + 23, .38, '#a83931', .036)
    }
    if (occupied) {
      b.beam([side, 5.24, z - 14], [door, 5.03, z - 9.4], 1.41, shell, 'paint', true)
      b.box(door, 5, z - 5.1, 3, 2.7, 8.5, shell)
      b.box(door, 2.1, z - 9, 1.36, 4.2, 1.32, steel)
    }
    const lightZ = z + 24
    b.box(side - 10, 13, lightZ, .32, 26, .34, steel)
    b.box(side - 10, 25.6, lightZ, .81, 1.01, 4.3, warm, 'lit')
    points.push({ pos: [side - 10.59, 25.45, lightZ], color: warm, size: 12.2 })
    if (!apron) continue
    for (let k = 0; k < 8; k++) {
      const tx = x + (k % 4) * 6 - 5, tz = z + (k < 4 ? -1 : 1) * (17 + rand() * 7)
      b.box(tx, 1.02, tz, 4.6, 1.73, 2.4, k % 3 ? '#e3e2d5' : steel)
      b.box(tx - 1.72, 1.5, tz, 1.62, 1.82, 2.21, shell)
      b.box(tx - 2.49, 1.9, tz, .3, .7, 2, dark)
      b.box(tx, .23, tz, 4.39, .43, 2.24, dark)
    }
  }
  b.finish(parent, false, true)
}

/** Long lenses see this illuminated strip between the structural mullions.
 * The near pier uses the actual room, queues and furniture instead. */
function windowStrip() {
  const rng = random(1974)
  return painted(1536, 160, (g, w, h) => {
    g.fillStyle = '#182331'; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 16; i++) {
      const x = i * 96
      const gradient = g.createLinearGradient(0, 0, 0, h)
      const warm = rng() > .45
      gradient.addColorStop(0, warm ? '#a57a60' : '#6d8f9f')
      gradient.addColorStop(.2, warm ? '#ffe6b8' : '#bfdaec')
      gradient.addColorStop(.68, warm ? '#bc855e' : '#526c8d')
      gradient.addColorStop(1, '#22323f')
      g.globalAlpha = rng() > .18 ? .73 + .27 * rng() : .33
      g.fillStyle = gradient; g.fillRect(x, 0, 92, h)
      g.fillStyle = '#fff4cb'; g.fillRect(x, 18, 92, 6); g.fillRect(x + 12, 49, 64, 2)
      if (i % 3 === 1) {
        g.fillStyle = '#132338'; g.fillRect(x, 55, 85, 25)
        g.fillStyle = '#ffd461'; g.fillRect(x + 3, 58, 19, 19)
        g.fillStyle = '#c9e4ea'; g.fillRect(x + 26, 61, 44, 4); g.fillRect(x + 26, 70, 30, 2)
      }
      g.globalAlpha = 1
      for (let j = 0; j < 7; j++) {
        const px = x + 13 * j, y = 115 + rng() * 19
        g.fillStyle = rng() > .3 ? '#36404b' : '#453844'
        g.fillRect(px, y, 11, h - y)
        if (rng() > .3) {
          g.fillRect(px + 3, y - 17, 6, 7)
          g.fillRect(px + 1, y - 10, 9, 18)
        }
      }
      g.fillStyle = '#1d3147'; g.fillRect(x + 45, 0, 2, h)
      g.fillRect(x, 83, 96, 4); g.fillRect(x, 27, 96, 3)
    }
  }, true)
}

function distantWindows(parent: T.Group, map: T.Texture, x: number, z: number, width: number, bays: number) {
  const facade = new T.PlaneGeometry(width, 8.6)
  const uv = facade.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * bays / 16)
  const glass = new T.MeshBasicMaterial({
    map, toneMapped: false, transparent: true, depthWrite: false, opacity: .18,
  })
  const windows = new T.Mesh(facade, glass)
  windows.rotation.y = -pi / 2
  windows.position.set(x - .617, 10.7, z)
  parent.add(windows)
  return glass
}

function pools(parent: T.Group) {
  const map = painted(128, 128, (ctx, w, h) => {
    const fill = ctx.createRadialGradient(65, 59, 0, 65, 59, w / 2)
    fill.addColorStop(0, '#ffcf9e'); fill.addColorStop(.36, '#f7cda6aa')
    fill.addColorStop(.72, '#99b4e23e'); fill.addColorStop(1, '#99b4e200')
    ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h)
  })
  const mat = new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0,
  })
  const plane = new T.PlaneGeometry(60, 53).rotateX(-pi / 2)
  const spill = new T.InstancedMesh(plane, mat, 20)
  const pose = new T.Matrix4()
  let i = 0
  for (const z of [-1277, 1255]) for (let j = 0; j < 10; j++)
    spill.setMatrixAt(i++, pose.makeTranslation(-24, -.021, z + (j - 4.5) * 60 + 5))
  parent.add(spill)
  return mat
}

/** A low-detail copy of the centre pier replaces hundreds of nearby railings,
 * trusses and signs when the viewer is a runway away. */
export function satellites(scene: T.Scene) {
  const central = group(scene), piers = group(scene)
  const points: Lamps = [], middle: Lamps = []
  concourse(central, 0, 13, false, middle)
  concourse(piers, -1277, 10, true, points)
  concourse(piers, 1255, 10, true, points)
  const beacons = lights(piers, points), masts = lights(central, middle)
  const map = windowStrip(), ramp = pools(piers)
  const glass = [
    distantWindows(central, map, 32, 0, 702, 130),
    distantWindows(piers, map, 8, -1277, 600, 100),
    distantWindows(piers, map, 8, 1255, 600, 100),
  ]
  return (detail: boolean, night: number, pixels: number) => {
    central.visible = !detail
    beacons(night, pixels)
    masts(night, pixels)
    for (const material of glass) material.opacity = .17 + .79 * night
    ramp.visible = night > .025
    ramp.opacity = .38 * night
  }
}
