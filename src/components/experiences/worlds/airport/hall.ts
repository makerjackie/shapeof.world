import * as T from 'three'
import { GATE, LOBBY } from './bridge'
import { Batch, group, painted, panel, pi } from './craft'
import { BENCHES, BOARDS, BOARD_READ, DESKS, gateAngle, WAITING } from './concourse'
import type { Shot } from './model'
import { signTexture } from './pavement'

const alloy = '#a7b4bc', ink = '#192737', light = '#fff3ce', oak = '#ac7b4c'

/** A second UV set preserves the fine terrazzo joints while the much larger
 * baked maps keep the pool of light under each skylight and the occlusion
 * at the feet of the seats, passengers, pillars and scanners in world space. */
export function floorFinish(floor: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>) {
  const material = floor.material
  const uv = new T.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)
  floor.geometry.setAttribute('uv1', uv)
  function sheet(shadow: boolean) {
    const map = painted(shadow ? 816 : 408, shadow ? 1296 : 648, (ctx, w, h) => {
      ctx.fillStyle = shadow ? '#fff' : '#090d12'; ctx.fillRect(0, 0, w, h)
      ctx.scale(w / 68, h / 108); ctx.translate(-32, 81)
      function glow(x: number, z: number, a: number, b: number, color: string) {
        ctx.save()
        ctx.translate(x, z); ctx.scale(a, b)
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, color); g.addColorStop(.53, color + '71'); g.addColorStop(1, color + '00')
        ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2)
        ctx.restore()
      }
      if (shadow) {
        for (const { x, z } of BENCHES) {
          glow(x, z, 2.5, 1.47, '#3a3a3a')
          for (const k of [-1, 1]) glow(x + k * 1.13, z, .34, .95, '#292929')
        }
        for (const { x, z } of DESKS) glow(x, z, 1.28, 2.14, '#131313')
        for (const z of BOARDS) glow(48.08, z, .84, 1.7, '#272727')
        for (let z = -81; z < 27; z += 9) for (const x of [33.29, 38.53]) glow(x, z, 1.16, 1.16, '#232323')
        for (let i = 0; i < 5; i++) glow(41 + 1.46 * i, -39, .62, 2.27, '#252525')
        for (const { x, z } of WAITING.standing) glow(x, z, .53, .5, '#5b5b5b')
        for (const { x, z, yaw } of WAITING.seated) glow(x, z - .46 * Math.sin(yaw), .48, .47, '#606060')
      } else {
        for (let z = -78; z < 27; z += 6) {
          glow(36, z, 6, 5, '#67737b')
          glow(44, z, 6.75, 5.2, '#9b9489')
          glow(44.45, z, 1.8, 4.1, '#e9c99a')
          glow(53.24, z, 1.1, 3.6, '#ca8959')
        }
        for (let i = 0; i < 5; i++) glow(41 + 1.46 * i, -40.7, .46, .86, '#53d7c4')
      }
    })
    map.colorSpace = T.NoColorSpace
    map.channel = 1
    return map
  }
  material.aoMap = sheet(true)
  material.aoMapIntensity = .96
  material.lightMap = sheet(false)
  material.lightMapIntensity = .78
  material.metalness = .11
  material.roughness = .287
}

function office(parent: T.Group, b: Batch) {
  const display = signTexture('BY 218   /   A12', '#102b40', '#f6fbff', 47, '17:46    •    BLUEHAVEN', 3)
  const lines = ['NEWS   +   BOOKS', 'H A R B O R    C A F É', 'T R A V E L']
    .map((s, i) => signTexture(s, i === 1 ? '#654832' : '#13384a', '#fff3cf', 54, '', 7))
  for (const { x, z } of DESKS) {
    // Workstations face the gate agents. The passenger side carries a smaller route display.
    b.box(x - .38, 5.519, z, .182, .023, .435, '#212931')
    b.box(x - .076, 5.614, z, .036, .219, .045, alloy, 'steel')
    b.box(x - .055, 5.818, z, .067, .363, .593, ink, 'paint', 0, -.075)
    b.box(x - .093, 5.818, z, .009, .326, .563, '#267288', 'lit', 0, -.075)
    b.box(x + .46, 5.654, z + .412, .064, .253, .704, ink)
    panel(parent, display, .682, .227, [x + .495, 5.654, z + .412], pi / 2, 0, true)
    b.box(x + .602, 4.57, z, .024, .126, 2.196, alloy, 'steel')
    for (const k of [-1, 1]) {
      b.box(x + .611, 4.98, z + k * 1.053, .037, .806, .025, oak)
      b.box(x + .39, 5.4, z + k * 1.01, .423, .008, .066, light, 'lit')
    }
  }
  for (let i = 0; i < 7; i++) {
    const z = -74 + 15 * i
    b.box(61.5, 6.13, z, 9.5, 3.36, 14.65, '#192c35')
    b.box(57.42, 8.39, z, 4, 1.14, 14.72, i % 2 ? oak : '#0f3344')
    panel(parent, lines[i % 3], 7.5, 1.06, [55.4, 8.4, z], -pi / 2, 0, true)
    b.box(55.59, 7.74, z, .32, .05, 14.55, light, 'lit')
    for (const k of [-1, 1]) {
      b.box(56.43, 6.1, z + 7.22 * k, 1.6, 3.48, .31, oak)
      b.box(56.63, 5.01, z + 4.29 * k, 1.13, 1.18, 5.06, '#a36e4d')
      for (let j = 0; j < 4; j++) {
        b.box(56.44, 5.44 + j * .53, z + 4.29 * k, .77, .074, 4.78, oak)
        b.box(56.073, 5.454 + j * .53, z + 4.29 * k, .022, .035, 4.78, light, 'lit')
      }
    }
  }
  // Depth cues at the end of the pier. The corridor continues under the lintel.
  for (let j = 0; j < 5; j++) {
    const z = 24 + j * 15
    b.box(45.6, 11.86, z, 26.6, 4.25, .42, j ? '#70818b' : '#354e60')
    b.box(45.6, 9.63, z, 26.61, .064, .44, light, 'lit')
    for (const k of [-1, 1]) {
      b.box(45.6 + k * 8.24, 7.04, z, .71, 5.5, .76, alloy)
      if (j > 0) b.box(45.6 + k * 10.48, 6.97, z, 4.33, 5.23, 1.6, '#22465a')
    }
  }
  panel(parent, signTexture('A13 – A18   ↑', ink, light, 65, '', 6), 10.58, 1.7, [45.6, 11.64, 23.77], pi, 0, true)
  for (const x of [40.16, 47.62]) b.stripe(x, -80, x, 25, .065, '#987958', LOBBY + .004)
  for (let z = -61; z < -15; z += 6) {
    if (Math.abs(z + 39) < 3) continue
    for (const k of [-1, 1]) b.stripe(43.19 + .21 * k, z, 43.19, z + .21, .052, '#477782', LOBBY + .006)
  }
}

/** Glazed gates are a simplified transfer-card check. The contactless
 * reader is inside the terminal, separate from the gate agent's reader. */
export function hallDetails(parent: T.Group, b: Batch) {
  office(parent, b)
  const gate = group(parent)
  const screen = signTexture('↑', '#0a2933', '#82ffe6', 96)
  const desk = group(gate, 38.16, 0, GATE - .631)
  b.box(38.16, 4.99, GATE - .631, .103, 1.17, .1, alloy, 'steel')
  b.box(38.16, 4.44, GATE - .631, .296, .08, .27, ink)
  b.box(38.16, 5.534, GATE - .631, .368, .113, .259, ink, 'paint', 0, -.182)
  const beam = new T.Mesh(new T.BoxGeometry(.257, .016, .176), new T.MeshBasicMaterial({ color: 0xffc359 }))
  beam.position.y = 5.601
  beam.rotation.z = -.182
  desk.add(beam)
  const panes: T.Group[] = []
  for (let i = 0; i < 5; i++) {
    const x = 41 + i * 1.46
    b.box(x, 4.553, -39, .388, .19, 2.453, '#182b32')
    b.box(x, 5.252, -40.233, .389, .362, .034, '#0f2b37')
    b.box(x, 4.797, -40.233, .193, .013, .017, '#40c7ab', 'lit')
    b.box(x, 5.756, -39.782, .209, .375, .048, ink)
    panel(gate, screen, .172, .185, [x, 5.77, -39.81], pi, 0, true)
    for (const k of [-1, 1]) {
      b.box(x + .142 * k, 5.813, -39.665, .023, .519, .097, alloy, 'steel')
      b.box(x + .143 * k, 5.498, -39.072, .024, .042, 1.47, '#89f4de', 'lit')
    }
  }
  for (const side of [-1, 1]) {
    const leaf = group(gate, 43.19 + side * .536, 0, -39.27)
    const panel = new Batch()
    panel.box(-side * .252, 5.027, 0, .509, .871, .028, '#4facc6', 'glass')
    for (const y of [4.792, 5.168, 5.401]) panel.box(-side * .252, y, 0, .508, .021, .03, '#dbe8e9')
    panel.box(-side * .498, 5.027, 0, .018, .866, .036, '#ffb83c', 'lit')
    panel.finish(leaf, false)
    panes.push(leaf)
  }
  return (shot: Shot, u: number) => {
    const angle = shot === 'transfer' ? gateAngle(u) : 1.54
    panes[0].rotation.y = -angle
    panes[1].rotation.y = angle
    beam.material.color.setHex(shot === 'board' && u >= BOARD_READ && u < BOARD_READ + .08 ? 0x5fffad : 0xffc359)
  }
}
