import * as T from 'three'
import { Batch, painted, panel, pi, random, tau, type XYZ } from './craft'
import { RUNWAY, STAND, lineUp, taxiIn, towOut } from './model'

type Surface = 'concrete' | 'asphalt' | 'grass' | 'floor'
export function materialFor(kind: Surface) {
  const rand = random(821 + kind.length)
  const concrete = kind === 'concrete', tile = kind === 'floor', grass = kind === 'grass'
  const map = painted(512, 512, (ctx, w, h) => {
    const img = ctx.createImageData(w, h)
    const field = new Float32Array(w * h)
    // Combine coarse weathering, aggregate, sand and small stains without a
    // full-colour photograph on every stand.
    for (let n = 2; n <= w; n *= 2) {
      const values = Float32Array.from({ length: n * n }, () => rand() - .5)
      const amplitude = grass ? (n < 16 ? 9.6 : 15.8) : tile ? 3.8 : n === w ? 24 : n < 8 ? 11 : 5.5
      for (let y = 0; y < h; y++) {
        const t = y / h * n, z1 = Math.floor(t), z2 = (z1 + 1) % n, v = t - z1
        for (let x = 0; x < w; x++) {
          const s = x / w * n, a = Math.floor(s), b = (a + 1) % n, u = s - a
          field[y * w + x] += amplitude * (
            (values[z1 * n + a] * (1 - u) + values[z1 * n + b] * u) * (1 - v) +
            (values[z2 * n + a] * (1 - u) + values[z2 * n + b] * u) * v)
        }
      }
    }
    const col = concrete ? [160, 152, 143] : grass ? [116, 112, 62] : tile ? [188, 182, 172] : [76, 72, 70]
    for (let i = 0; i < field.length; i++) {
      for (let c = 0; c < 3; c++) img.data[i * 4 + c] = col[c] + field[i]
      img.data[i * 4 + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
    if (concrete || tile) {
      const s = tile ? 64 : 128
      for (let x = 0; x < w; x += s) for (let y = 0; y < h; y += s) {
        ctx.fillStyle = rand() < .5 ? 'white' : 'black'
        ctx.globalAlpha = rand() * (tile ? .028 : .059)
        ctx.fillRect(x, y, s, s)
        ctx.globalAlpha = tile ? .22 : .45
        ctx.strokeStyle = '#414646'; ctx.lineWidth = tile ? 1 : 1.6
        ctx.strokeRect(x + .6, y + .6, s, s)
        ctx.strokeStyle = '#e1e1e1'; ctx.lineWidth = .65
        ctx.strokeRect(x + 1.7, y + 1.7, s - 2, s - 2)
      }
    }
    ctx.globalAlpha = 1
    if (grass) {
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = x % 64 ? '#4852351d' : '#e5d8a60e'
        ctx.fillRect(x, 0, 32, h)
        ctx.fillStyle = '#34441e13'
        ctx.fillRect(x + 5, 0, 1.2, h); ctx.fillRect(x + 13, 0, 1.2, h)
      }
      for (let i = 0; i < 7600; i++) {
        ctx.fillStyle = rand() > .56 ? '#dbc98619' : '#263d221c'
        ctx.fillRect(rand() * w, rand() * h, 1.1 + rand() * 2.5, 1.5 + rand() * 8)
      }
    }
    if (tile || grass) return
    for (let i = 0; i < 650; i++) {
      const x = rand() * w, y = rand() * h
      ctx.fillStyle = rand() > .28 ? '#302c2821' : '#f1af6614'
      ctx.beginPath(); ctx.ellipse(x, y, rand() ** 4 * 4 + .3, rand() * 1.7 + .3, tau * rand(), 0, tau); ctx.fill()
    }
    for (let i = 0; i < 27; i++) {
      let x = rand() * w, y = rand() * h
      ctx.beginPath(); ctx.moveTo(x, y)
      for (let j = 0; j < 16; j++) { x += rand() * 5 - 1; y += rand() * 7 - 3; ctx.lineTo(x, y) }
      ctx.strokeStyle = '#27262438'; ctx.lineWidth = .4 + rand() * .8; ctx.stroke()
    }
  }, true)
  const mat = new T.MeshStandardMaterial({ map, roughness: tile ? .35 : grass ? .98 : .86, metalness: tile ? .2 : .025 })
  if (!grass) { mat.bumpMap = map; mat.bumpScale = tile ? .035 : .14 }
  const period = concrete ? 20 : tile ? 7.2 : grass ? 122 : 16
  return { mat, period }
}

export function slab(parent: T.Object3D, surf: ReturnType<typeof materialFor>, x: number, y: number, z: number, w: number, d: number, yaw = 0) {
  const g = new T.PlaneGeometry(w, d)
  const uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + w * (uv.getX(i) - .5)) / surf.period, (-z + d * (uv.getY(i) - .5)) / surf.period)
  const o = new T.Mesh(g, surf.mat)
  o.receiveShadow = true; o.position.set(x, y, z)
  o.rotation.set(-pi / 2, yaw, 0, 'YXZ')
  parent.add(o)
  return o
}

/** Signage uses real glyphs on the object, shared across the two languages. */
export function signTexture(text: string, bg = '#151d25', ink = '#ffd156', size = 76, sub = '', ratio = 2) {
  return painted(128 * ratio, 128, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + size + 'px Helvetica Neue, Arial, sans-serif'
    ctx.fillText(text, w * .5, sub ? 49 : 66, w * .9)
    if (sub) {
      ctx.font = '500 24px Helvetica Neue, Arial, sans-serif'
      ctx.fillText(sub, w * .5, 103, w * .9)
    }
  })
}

function rubber() {
  const rand = random(183)
  return painted(256, 1024, (ctx, w, h) => {
    for (let i = 0; i < 1100; i++) {
      const x = w * .5 + (i % 2 ? 1 : -1) * (w * .2 + (rand() + rand() + rand() - 1.5) * 51)
      const y = rand() * h * .71
      const length = 40 + rand() * rand() * 250
      const g = ctx.createLinearGradient(0, y, 0, y + length)
      g.addColorStop(0, 'rgba(12,15,18,0)'); g.addColorStop(.17, 'rgba(12,15,18,.25)'); g.addColorStop(1, 'rgba(15,17,19,0)')
      ctx.fillStyle = g; ctx.fillRect(x, y, 1 + rand() * 5.4, length)
    }
  })
}

export function lights(parent: T.Object3D, points: { pos: XYZ; color: string; size?: number }[]) {
  const position: number[] = [], colors: number[] = [], sizes: number[] = []
  for (const p of points) {
    position.push(...p.pos); sizes.push(p.size ?? 1.2)
    colors.push(...new T.Color(p.color).toArray())
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('tint', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('width', new T.Float32BufferAttribute(sizes, 1))
  const m = new T.ShaderMaterial({
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    uniforms: { night: { value: 0 }, scale: { value: 800 } },
    vertexShader: `
      attribute vec3 tint;
      attribute float width;
      varying vec3 light;
      uniform float scale, night;
      void main(){
        vec4 v = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * v;
        gl_PointSize = clamp(scale*width*(.46+night*.9)/max(1.,-v.z), 2.7, 95.);
        light = tint * (.55 + night * 1.9) * (1.-smoothstep(750.,3300.,-v.z));
      }`,
    fragmentShader: `
      varying vec3 light;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float core=1.-smoothstep(.0,.24,r);
        gl_FragColor=vec4(light+vec3(.17)*core, .94*core + .59*pow(max(0.,1.-r),3.5));
        #include <colorspace_fragment>
      }`,
  })
  const layer = new T.Points(geo, m)
  parent.add(layer)
  return (night: number, height: number) => {
    m.uniforms.night.value = night; m.uniforms.scale.value = height
  }
}

/** The mast at A12 lights the actual service vehicles. A second UV set
 * repeats the pools of the other high masts, 54 m apart, on the concrete
 * without adding a separate dynamic light for every stand. */
function apronLighting(scene: T.Scene, slab: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>, soak: (material: T.Material) => void) {
  const map = painted(1152, 224, (g, w, h) => {
    g.scale(w / 290, h / 54)
    g.translate(148, 27)
    g.fillStyle = '#05080c'
    g.fillRect(-148, -27, 290, 54)
    function pool(x: number, z: number, rx: number, rz: number, color: string) {
      g.save()
      g.translate(x, z); g.scale(rx, rz)
      const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      fill.addColorStop(0, color); fill.addColorStop(.51, color + 'ac'); fill.addColorStop(1, color + '00')
      g.fillStyle = fill; g.fillRect(-1, -1, 2, 2)
      g.restore()
    }
    for (const z of [-54, 0, 54]) {
      pool(-6, z + 6, 35, 24, '#bd9166')
      pool(18, z - 6, 21, 18, '#90aecc')
      pool(22, z + 16, 17, 16, '#e6b782')
      pool(-32, z - 13, 21, 13, '#44566d')
    }
  }, true)
  map.colorSpace = T.NoColorSpace
  map.channel = 1
  map.wrapS = T.ClampToEdgeWrapping
  const v = slab.geometry.getAttribute('position')
  const uv = new T.BufferAttribute(new Float32Array(v.count * 2), 2)
  for (let i = 0; i < v.count; i++) uv.setXY(i, v.getX(i) / 290 + .5, v.getY(i) / 54 + .5)
  slab.geometry.setAttribute('uv1', uv)
  const mat = slab.material = slab.material.clone()
  soak(mat)
  mat.lightMap = map
  mat.lightMapIntensity = 0
  const key = new T.SpotLight('#ffe2b9', 0, 68, .697, .76, 2)
  key.position.set(19.32, 21.37, 20.2)
  key.target.position.set(-4, 0, 1)
  scene.add(key, key.target)
  return (night: number) => {
    mat.lightMapIntensity = 1.6 * night
    key.intensity = night * 2030
  }
}

/** Pave turns with the same world-space aggregate texture as the straight
 * sections. Short overlapping quads used as solid stripes had visible seams. */
function paving(scene: T.Scene, surface: ReturnType<typeof materialFor>) {
  const positions: number[] = [], uv: number[] = [], index: number[] = []
  function point(x: number, z: number) {
    positions.push(x, -.045, z)
    uv.push(x / surface.period, -z / surface.period)
  }
  function turn(x: number, z: number, x1: number, z1: number, halfWidth = 14.5) {
    const dx = x1 - x, dz = z1 - z, radius = halfWidth / Math.max(.001, Math.hypot(dx, dz))
    const a = dz * radius, b = -dx * radius
    const i = positions.length / 3
    point(x + a, z + b); point(x - a, z - b)
    point(x1 - a, z1 - b); point(x1 + a, z1 + b)
    index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // Fill the corner with tangent arcs. A diagonal slab left sharp
  // triangular tips past the shoulder when viewed down the taxiway.
  function fillet(x: number, z: number, sx: number, sz: number, radius = 16) {
    const base = positions.length / 3
    point(x, z)
    for (let i = 0; i <= 14; i++) {
      const a = i * pi / 28
      point(x + sx * (14 + radius * (1 - Math.cos(a))), z + sz * (14.5 + radius * (1 - Math.sin(a))))
      if (i === 0) continue
      const k = base + i
      if (sx * sz > 0) index.push(base, k, k + 1)
      else index.push(base, k + 1, k)
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setIndex(index)
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, surface.mat)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  return { turn, fillet, finish }
}

/** A broad colour wash in world coordinates prevents the mowing tracks
 * and the fine turf texture from repeating at airliner height. */
function infield(scene: T.Scene, surface: ReturnType<typeof materialFor>) {
  const width = 2610, depth = 3690
  const g = new T.PlaneGeometry(width, depth, 78, 109)
  const v = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const tint: number[] = []
  const rnd = random(2027)
  for (let j = 0; j < v.count; j++) {
    const x = v.getX(j) + 320, z = -v.getY(j)
    const dry = .5 + .19 * Math.sin(x * .038 + .76 * Math.cos(z * .017)) + .15 * Math.sin(.0091 * z + .011 * x)
      + .1 * Math.cos(x * .13 + z * .024) + .12 * (rnd() - .5)
    const value = .72 + .52 * dry + .11 * Math.cos(x * .071 - z * .004)
    tint.push(value * (.82 + .45 * dry), value, value * (.94 - .12 * dry))
    uv.setXY(j, x / surface.period, -z / 172)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  surface.mat.vertexColors = true
  const field = new T.Mesh(g, surface.mat)
  field.position.set(320, -.21, 0); field.rotation.x = -pi / 2
  field.receiveShadow = true
  scene.add(field)
}

function windsock(b: Batch, x: number, z: number) {
  const orange = '#e5582f', white = '#faf4d7'
  b.box(x, -.058, z, 4.5, .32, 4.5, '#b7b6ac', 'matte')
  for (let k = 0; k < 8; k++)
    b.beam([x, k * .75, z], [x, (k + 1) * .75, z], .062, k % 2 ? orange : white)
  b.beam([x, 6, z], [x + .8, 6.45, z], .027, '#4f5963')
  b.beam([x, 6, z], [x + .8, 5.55, z], .027, '#4f5963')
  // Modest wind across the strip, the fabric tapers and hangs at the tip.
  const point = (t: number, a: number): XYZ => [
    x + .8 + 3.35 * t, 6 - 1.18 * t ** 2 + (.45 - .26 * t) * Math.cos(a), z + (.45 - .26 * t) * Math.sin(a),
  ]
  for (let k = 0; k < 5; k++) for (let j = 0; j < 12; j++) {
    const a = j * tau / 12, c = (j + 1) * tau / 12, f = k / 5, t = (k + 1) / 5
    b.quad(point(f, a), point(f, c), point(t, c), point(t, a), k % 2 ? white : orange)
  }
}

export function airfield(scene: T.Scene, soak: (material: T.Material) => void) {
  const grass = materialFor('grass'), concrete = materialFor('concrete'), asphalt = materialFor('asphalt')
  soak(concrete.mat); soak(asphalt.mat)
  const bg = new Batch(), lamps: Parameters<typeof lights>[1] = []
  const white = '#f6f5ec', yellow = '#f9b32f', dark = '#333534', red = '#c94535'
  infield(scene, grass)
  const lightApron = apronLighting(scene, slab(scene, concrete, -3, 0, 0, 290, 768), soak)
  const curves = paving(scene, asphalt)
  slab(scene, concrete, 57, -.091, 0, 365, 3138)
  // A continuous taxi lane links the three piers with the parallel taxiway.
  for (const side of [-1, 1]) {
    for (const join of [432, 934, 1508]) {
      const z = join * side
      slab(scene, asphalt, -156, -.129, z, 129, 24)
      bg.stripe(-210, z, -104, z, .37, '#ffbf49', -.059)
      for (let k = 0; k < 6; k++) lamps.push({ pos: [-201 + 16 * k, .15, z + 11.4], color: '#348df7', size: 2.58 })
    }
    bg.stripe(-102, 410 * side, -102, 1537 * side, .34, '#edaf42', -.041)
    for (let z = 394; z < 1526; z += 31) {
      lamps.push({ pos: [-112.6, .16, z * side], color: '#5797ff', size: 2.5 })
    }
  }
  // Reinforced embankment, parallel taxiway and runway shoulders.
  bg.box(320, -3.9, 0, 2610, 2.45, 3690, '#666f64')
  for (const x of [-938, -884, -830]) {
    for (let i = 0; i < 80; i++) bg.stripe(x - 15, i * 44 - 1760, x + 15, i * 44 - 1718, 13, '#8e9560', -.19)
  }
  const marks = rubber()
  for (const x of [RUNWAY.x, -760]) {
    slab(scene, asphalt, x, 0, 0, 60, 3050)
    for (const side of [-1, 1]) {
      bg.stripe(x + side * 22.5, -1500, x + side * 22.5, 1500, .84, white)
      for (let j = -1490; j <= 1490; j += 40) {
        lamps.push({ pos: [x + side * 23.6, .24, j], color: '#ffe6b2', size: 2.2 })
        bg.box(x + side * 23.6, .095, j, .24, .19, .24, '#e7c173')
      }
    }
    for (let j = -1240; j <= 1240; j += 60) {
      bg.stripe(x, j, x, j + 30, .92, white)
      for (let i = 0; i < 4; i++) lamps.push({ pos: [x - .58, .075, j + i * 15], color: '#fff7ee', size: 1.1 })
    }
    for (const side of [-1, 1]) {
      const start = side * 1500
      const z = (m: number) => start - m * side
      for (let i = 0; i < 12; i++) {
        const dx = (i - 5.5) * 3.38 + (i < 6 ? -.79 : .79)
        bg.stripe(x + dx, z(6), x + dx, z(40), 1.77, white)
        lamps.push({ pos: [x + dx, .28, start], color: side < 0 ? '#55ffc2' : '#ff4932', size: 2.4 })
      }
      for (const k of [-1, 1]) {
        bg.stripe(x + k * 11, z(305), x + k * 11, z(351), 6.1, white)
        for (const [m, count] of [[150, 3], [451, 2], [605, 1], [755, 1]]) for (let j = 0; j < count; j++)
          bg.stripe(x + k * (10 + j * 2.2), z(m), x + k * (10 + j * 2.2), z(m + 22), 1, white)
        for (let i = 0; i < 72; i++) {
          const dz = z(3 + i * 7.4)
          bg.stripe(x + k * 23.8, dz, x + k * 29.9, dz - 3 * side, .48, yellow, .032)
        }
      }
      const number = side < 0 ? '09' : '27'
      const letter = (side > 0) === (x === RUNWAY.x) ? 'R' : 'L'
      const tex = painted(256, 512, (ctx, w) => {
        ctx.textAlign = 'center'; ctx.fillStyle = white; ctx.font = 'bold 236px Arial'
        ctx.fillText(number, w / 2, 218, 235)
        ctx.font = 'bold 184px Arial'; ctx.fillText(letter, w / 2, 426, 114)
      })
      panel(scene, tex, 20, 54, [x, .05, z(82)], side < 0 ? pi : 0, -pi / 2)
      const skid = panel(scene, marks, 21, 444, [x, .047, z(473)], side < 0 ? 0 : pi, -pi / 2, true)
      skid.material.alphaTest = .009; skid.material.depthWrite = false
      for (let j = 1; j < 12; j++) {
        const pos = z(-j * 28)
        bg.box(x, .62, pos, j === 6 ? 30 : 4.7, .15, .19, '#a46153')
        for (const offset of j === 6 ? [-14, -7, 0, 7, 14] : [-1.7, 1.7])
          bg.box(x + offset, .2, pos, .117, .84, .117, '#aeaaa0')
        for (let i = -2; i <= 2; i++) {
          lamps.push({ pos: [x + i * (j === 6 ? 7.3 : 1.05), .81, pos], color: '#fff6c8', size: 2.1 })
        }
      }
    }
  }
  // Curved centreline on the same paths as the simulated aircraft.
  const line = (path: typeof taxiIn, start: number, end: number, paved: boolean, count = 114) => {
    let a = path(start)
    for (let i = 1; i <= count; i++) {
      const b = path(start + (end - start) * i / count)
      if (paved) {
        const dx = (b.x - a.x) * .21, dz = (b.z - a.z) * .21
        curves.turn(a.x - dx, a.z - dz, b.x + dx, b.z + dz)
      }
      bg.stripe(a.x, a.z, b.x, b.z, .59, dark, .032)
      bg.stripe(a.x, a.z, b.x, b.z, .28, yellow, .04)
      if (i % 2 === 0) lamps.push({ pos: [b.x, .063, b.z], color: '#54ffd1', size: .9 })
      a = b
    }
  }
  const lateral = [-1420, -900, -620, 700, 970, 1420]
  // Small fillets at taxiway junctions and paired edge strips along the
  // unbroken runs. Keep the blue lights out of exit and crossing paths.
  for (const x of [-590, -210]) {
    slab(scene, asphalt, x, -.09, 0, 28, 2910)
    bg.stripe(x, -1455, x, 1455, .25, yellow, .023)
    const junctions = x === -210 ? [...lateral, -320, -309, 309, -432, 432, 934, -934] : lateral
    const clear = (z: number) => junctions.every(j => Math.abs(j - z) > 31)
    for (let i = -1450; i <= 1450; i += 28) {
      if (clear(i)) for (const side of [-1, 1]) {
        const edge = x + side * 13.58
        lamps.push({ pos: [edge, .325, i], color: '#3189fa', size: 1.85 })
        bg.box(edge, .053, i, .17, .26, .17, '#c9a648')
        bg.box(edge, .224, i, .119, .091, .119, '#386ad6')
      }
      lamps.push({ pos: [x, .04, i], color: '#60ffb0', size: 1.1 })
    }
    for (let i = -1455; i < 1455; i += 10) {
      if (!clear(i + 5)) continue
      for (const side of [-1, 1]) {
        for (const w of [11.91, 12.25])
          bg.stripe(x + side * w, i, x + side * w, i + 10, .14, '#e8b441', -.041)
        if (i % 50 === 5 || i % 50 === -45) {
          bg.stripe(x + side * 14.2, i, x + side * 17, i, .75, '#808373', -.187)
          for (let k = 0; k < 7; k++) {
            const at = x + side * (14.51 + k * .36)
            bg.stripe(at, i - .32, at, i + .32, .163, '#40484b', -.165)
          }
        }
      }
    }
    for (const z of lateral) {
      slab(scene, asphalt, x - 80, -.07, z, 176, 29)
      bg.stripe(x - 170, z, x, z, .23, yellow, .032)
      for (const side of [-1, 1]) {
        curves.fillet(x, z, -1, side)
        for (let j = 0; j < 5; j++)
          lamps.push({ pos: [x - 36 - 19 * j, .18, z + 14.15 * side], color: '#2b7be9', size: 1.9 })
      }
    }
  }
  // The inbound turn already links the apron, leaving the infield open.
  for (const side of [-1, 1]) {
    curves.fillet(-210, -320, -1, side, 15)
    curves.fillet(-210, -320, 1, side, 10)
  }
  windsock(bg, -255, -483)
  windsock(bg, -265, -1175)
  windsock(bg, -514, 488)
  slab(scene, asphalt, -170, -.08, 309, 109, 28)
  bg.stripe(-130, -345, -130, 345, .26, yellow)
  bg.stripe(-210, 309, -130, 309, .26, yellow)
  line(taxiIn, .368, 1, true)
  line(towOut, 0, 1, false, 36)
  line(lineUp, 0, 1, true, 45)
  curves.finish()
  for (let i = 0; i < 4; i++) {
    const x = -300 - .5 * i
    // Dash side faces the runway, solid side faces the holding aircraft.
    if (i < 2) bg.stripe(x, -334, x, -306, .17, yellow, .052)
    else for (let j = 0; j < 14; j++) bg.stripe(x, -334 + j * 2, x, -333 + j * 2, .17, yellow, .052)
    if (i < 2) bg.stripe(x, -1434, x, -1406, .17, yellow, .046)
    else for (let j = 0; j < 14; j++) bg.stripe(x, -1434 + j * 2, x, -1433 + j * 2, .17, yellow, .046)
  }
  const sign = signTexture('09L – 27R', '#b62c24', '#fff9e1', 72, '', 4)
  const boundary = painted(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#eab337'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#292725'
    for (const y of [29, 50]) ctx.fillRect(15, y, w - 30, 11)
    for (const y of [71, 92]) for (let j = 0; j < 9; j++) ctx.fillRect(15 + j * 56, y, 34, 11)
  })
  for (const z of [-1403, -1437, -303, -337]) {
    bg.box(-300.5, .64, z, .28, 1.22, 4.45, dark)
    panel(scene, sign, 4.35, 1.12, [-300.34, .64, z], pi / 2, 0, true)
    panel(scene, boundary, 4.35, 1.12, [-300.66, .64, z], -pi / 2, 0, true)
  }
  for (let i = -6; i <= 6; i++) {
    const z = i * STAND.pitch
    for (const [width, height, tint] of [[.55, .035, dark], [.23, .045, yellow]] as const) {
      bg.stripe(-130, z, 16, z, width, tint, height)
    }
    // Stand envelope, service lanes, wingtip protection and stop marks.
    for (const k of [-1, 1]) {
      bg.stripe(-24, z + 22 * k, 12, z + 22 * k, .19, red)
      bg.stripe(12, z + 22 * k, 20, z + 9 * k, .19, red)
      bg.stripe(-24, z + 22 * k, -24, z + 1.2 * k, .19, red)
      bg.stripe(20, z, 20, z + 9 * k, .19, red)
      for (let j = 0; j < 12; j++) bg.stripe(-17 + j * 2, z + 22 * k, -14 + j * 2, z + 24.9 * k, .14, red)
      for (const pos of [-45, -34, 22, 30]) bg.stripe(pos, z, pos, z + 27 * k, .19, white)
      for (let j = 0; j < 5; j++) {
        bg.stripe(26, z + (1 + j * 5.4) * k, 26, z + (3.5 + j * 5.4) * k, .13, white)
        bg.stripe(-39.5, z + (1 + j * 5.4) * k, -39.5, z + (3.5 + j * 5.4) * k, .13, white)
      }
    }
    for (let j = 0; j < 6; j++) {
      bg.stripe(17 + j * .81, z - 15.5, 17 + j * .81, z - 12, .46, white)
      bg.stripe(-108, z + 17 + j * 1.55, -97, z + 17 + j * 1.55, .24, yellow)
    }
    for (const x of [9.2, 11.2, 13.73, 16]) {
      bg.stripe(x, z - 1.35, x, z + 1.35, .5, dark, .049)
      bg.stripe(x, z - 1.35, x, z + 1.35, .22, yellow, .052)
    }
    const tag = signTexture('A' + (12 + i).toString().padStart(2, '0'), '#393b36', '#ffc143', 88)
    panel(scene, tag, 6.7, 3.5, [-27.8, .06, z], -pi / 2, -pi / 2)
  }
  bg.finish(scene, false)
  const illuminate = lights(scene, lamps)
  return (night: number, height: number) => {
    lightApron(night)
    illuminate(night, height)
  }
}
