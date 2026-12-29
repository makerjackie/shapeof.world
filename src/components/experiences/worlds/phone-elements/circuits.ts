/** The cutaway and magnified assemblies use the phone model's centimetres.
 * Separations, travel and marker radii are deliberately much larger. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ease, focusAt, mix, type Live, type OpticPart } from './model'

export type V3 = [number, number, number]
export type Diagram = {
  group: T.Group
  min: V3; max: V3
  update: (drive: number, time: number, dt: number, still: boolean, optics?: Pick<Live, 'af' | 'probe' | 'seat'>) => void
  anchors?: Record<OpticPart, T.Vector3>
}
const v = new T.Vector3(), matrix = new T.Matrix4(), colour = new T.Color()
const tau = Math.PI * 2
const rnd = (i: number) => { const a = Math.sin(i * 971.027) * 43204; return a - Math.floor(a) }
function lamp(hex: string, intensity: number) {
  const c = new T.Color(hex).multiplyScalar(intensity)
  return new T.MeshBasicMaterial({ color: c })
}
const metal = (color: string, metalness = .86, roughness = .32) => new T.MeshStandardMaterial({ color, metalness, roughness })
function mount(group: T.Group, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(g, m)
  mesh.position.set(x, y, z)
  group.add(mesh)
  return mesh
}
function instances(g: T.BufferGeometry, m: T.Material, count: number, group: T.Group) {
  const mesh = new T.InstancedMesh(g, m, count)
  mesh.frustumCulled = false
  group.add(mesh)
  return mesh
}
/** Batch stationary parts once, rather than making each winding its own draw call. */
function merge(group: T.Group, geometries: T.BufferGeometry[], material: T.Material) {
  const geometry = mergeGeometries(geometries)
  geometries.forEach(g => g.dispose())
  return mount(group, geometry, material)
}
const box = (x: number, y: number, z: number, r: number) => new RoundedBoxGeometry(x, y, z, 2, r)

/** The eight positions are the SC anchors in tools/phone.py. A faint
 * guide binds each screw to its own socket throughout the lift. */
export function screws(): Diagram {
  const group = new T.Group()
  const at = [[-2.88, 6.62], [2.88, 6.62], [-3.04, 3.16], [3.04, 3.16], [-2.95, -4.45], [-.68, -4.7], [.98, -4.7], [3, -6.6]]
  const rings = [], seats = [], marks = []
  const guides = new T.Group(), heads = new T.Group()
  group.add(guides, heads)
  for (const [x, y] of at) {
    rings.push(new T.TorusGeometry(.159, .028, 8, 40).translate(x, y, .258))
    seats.push(new T.CircleGeometry(.143, 20).translate(x, y, .256))
    for (let n = 0; n < 10; n++) marks.push(new T.CylinderGeometry(.014, .014, .049, 6).rotateX(Math.PI / 2).translate(x, y, n / 10 + .05))
  }
  merge(group, rings, metal('#b3bfcf', .78, .22))
  merge(group, seats, metal('#121721', .12, .47))
  merge(guides, marks, lamp('#e7bc73', 1.38))
  guides.position.z = .265
  const slots = instances(new T.BoxGeometry(.126, .027, .012), metal('#2c201d', .58), at.length * 2, heads)
  return {
    group, min: [-3.22, -6.81, .27], max: [3.22, 6.8, 3.65],
    update(drive) {
      guides.scale.z = .01 + 3.3 * drive
      guides.visible = drive > .03
      heads.position.z = .26 + 3.3 * drive + .163
      at.forEach(([x, y], i) => {
        for (let n = 0; n < 2; n++) slots.setMatrixAt(2 * i + n, matrix.makeRotationZ(i + n * tau / 4 + 3 * tau * drive).setPosition(x, y, 0))
      })
      slots.instanceMatrix.needsUpdate = true
    },
  }
}

/** A patch of the cover glass, enlarged. Potassium takes the places of sodium at the surface; it is
 * bigger, so the surface ends up squeezed. The two balls keep the ratio of the ionic radii, 138 to 102 pm. */
export function strengthen(): Diagram {
  const group = new T.Group(), n = 9, gap = .47, z = 5.86, at = new T.Vector3(0, .5, z)
  group.position.copy(at)
  const pane = new T.MeshStandardMaterial({ color: '#8fc4dc', transparent: true, opacity: .3, roughness: .2, depthWrite: false })
  mount(group, box(4.72, 4.72, .16, .07), pane, 0, 0, -.12)
  const rim = metal('#dff2ff', .3, .3)
  merge(group, [-1, 1].flatMap(s => [box(4.86, .05, .2, .02).translate(0, 2.4 * s, -.12), box(.05, 4.86, .2, .02).translate(2.4 * s, 0, -.12)]), rim)
  const ball = new T.SphereGeometry(1, 20, 14)
  const sodium = instances(ball, new T.MeshStandardMaterial({ color: '#ffc46b', emissive: '#7a3d08', roughness: .3 }), n * n, group)
  const purple = new T.MeshStandardMaterial({ color: '#b98aff', emissive: '#3c1688', roughness: .24 })
  const potassium = instances(ball, purple, n * n, group)
  // Four arrows pressing in on the filled surface.
  const chevron = new T.Shape()
  for (const [x, y] of [[-.42, .13], [-.02, .13], [-.02, .3], [.36, 0], [-.02, -.3], [-.02, -.13], [-.42, -.13]]) chevron.lineTo(x, y)
  chevron.closePath()
  const sign = new T.ShapeGeometry(chevron), squeeze = new T.Group(), light = lamp('#c79bff', 1.9)
  group.add(squeeze)
  const signs = [0, 1, 2, 3].map(i => { const m = mount(squeeze, sign, light); m.rotation.z = i * tau / 4; return m })
  return {
    group, min: [-3.1, -2.6, 5.4], max: [3.1, 3.6, 7.4],
    update(drive, time, _dt, still) {
      for (let i = 0; i < n * n; i++) {
        const x = (i % n - 4) * gap, y = (Math.floor(i / n) - 4) * gap
        const begin = .04 + .46 * Math.hypot(x, y) / 2.7 + .1 * rnd(i), s = ease(begin, begin + .3, drive)
        const away = ease(0, .62, s), home = ease(.3, 1, s)
        const small = .162 * (1 - ease(.55, 1, away)), big = .219 * ease(0, .25, s)
        matrix.makeScale(small, small, small).setPosition(x * (1 + .3 * away), y * (1 + .3 * away), .06 + 1.5 * away)
        sodium.setMatrixAt(i, matrix)
        matrix.makeScale(big, big, big).setPosition(x + .34 * Math.sin(i * 7) * (1 - home), y + .34 * Math.cos(i * 5) * (1 - home), .06 + 2.5 * (1 - home) ** 1.5)
        potassium.setMatrixAt(i, matrix)
      }
      sodium.instanceMatrix.needsUpdate = potassium.instanceMatrix.needsUpdate = true
      const full = ease(.72, 1, drive)
      purple.emissive.set('#3c1688').multiplyScalar(1 + 1.1 * full)
      pane.color.set('#8fc4dc').lerp(colour.set('#b98aff'), full * .8)
      squeeze.visible = full > .02
      const push = .1 * (still ? 0 : Math.sin(time * 3.4))
      signs.forEach((m, i) => {
        const a = i * tau / 4 + Math.PI, d = 3.02 - .24 * full + push
        m.position.set(Math.cos(a) * d, Math.sin(a) * d, .05)
        m.scale.setScalar(full)
      })
    },
  }
}

/** Graphite on copper, separator, oxide on aluminium. The dots on the
 * outer wire go the same way as the ions through the separator. */
export function battery(): Diagram {
  const group = new T.Group()
  mount(group, box(6.02, 7.04, .17, .08), metal('#14202c', .5), 0, -.74, .265)
  mount(group, box(.125, 5.4, .92, .03), metal('#ed9551'), -2.73, -1.18, .8)
  mount(group, box(.125, 5.4, .92, .03), metal('#e3f0ff'), 2.73, -1.18, .8)
  const clear = new T.MeshPhysicalMaterial({ color: '#d8eeff', transparent: true, opacity: .46, depthWrite: false, roughness: .62 })
  mount(group, box(.11, 5.6, 1.26, .025), clear, 0, -1.18, .976)
  const seams: T.BufferGeometry[] = [], graphite: T.BufferGeometry[] = []
  for (let i = 0; i < 30; i++) {
    const y = -3.72 + .174 * i
    seams.push(new T.BoxGeometry(.13, .034, 1.25).translate(0, y, .976))
    graphite.push(box(.82, .121, .97, .028).rotateZ(.054 * Math.sin(i * 5)).translate(-2.26 + .058 * rnd(i), y, .831))
  }
  merge(group, seams, metal('#b1c8da', .12, .67))
  const layers = metal('#48596c', .65, .41), grains = metal('#6c7fc1', .58, .41)
  merge(group, graphite, layers)
  const matrixCount = 5 * 30 * 5
  const oxide = instances(new T.IcosahedronGeometry(.118, 1), grains, matrixCount, group)
  for (let n = 0; n < matrixCount; n++) {
    const x = n % 5, y = Math.floor(n / 5) % 30, z = Math.floor(n / 150)
    matrix.makeRotationY(2.3 * n)
    matrix.setPosition(1.84 + .18 * x + .04 * rnd(n), -3.76 + .176 * y, .46 + .19 * z)
    oxide.setMatrixAt(n, matrix)
    oxide.setColorAt(n, colour.setScalar(.47 + .7 * rnd(n * 1.9)))
  }

  const lead = new T.CatmullRomCurve3(([
    [-2.73, 1.22, .71], [-2.73, 1.99, .71], [-2.51, 2.17, .71], [-1.72, 2.17, .71],
    [1.72, 2.17, .71], [2.51, 2.17, .71], [2.73, 1.99, .71], [2.73, 1.22, .71],
  ] as V3[]).map(p => new T.Vector3(...p)))
  mount(group, new T.TubeGeometry(lead, 90, .049, 10), metal('#be8759'))
  const ions = instances(new T.SphereGeometry(.061, 12, 8), lamp('#59e2ff', 2.1), 84, group)
  // The crowd that moves house: in the oxide of an empty cell, between the graphite layers of a full one.
  const crowd = instances(new T.SphereGeometry(.078, 12, 8), lamp('#7feaff', 1.9), 168, group)
  const electrons = instances(new T.SphereGeometry(.085, 14, 9), lamp('#ffb831', 2.6), 15, group)
  const signs = [box(.49, .075, .02, .01).translate(-2.18, 1.71, 1.35), box(.49, .075, .02, .01).translate(2.18, 1.71, 1.35), box(.075, .49, .02, .01).translate(2.18, 1.71, 1.35)]
  merge(group, signs, lamp('#e6f1ff', .77))
  const chevron = new T.Shape()
  chevron.moveTo(-.24, .16)
  for (const [x, y] of [[.03, .16], [.03, .32], [.38, 0], [.03, -.32], [.03, -.16], [-.24, -.16]]) chevron.lineTo(x, y)
  chevron.closePath()
  const mark = new T.ShapeGeometry(chevron)
  const flow = new T.Group()
  group.add(flow)
  mount(flow, box(.96, .72, .076, .032), metal('#142433', .12, .42), 0, 2.17, .91)
  mount(flow, mark, lamp('#ffb132', 2.6), 0, 2.17, 1.04)
  mount(flow, mark, lamp('#73eaff', 1.67), -1.04, -1.24, 1.44)
  mount(flow, mark, lamp('#73eaff', 1.67), 1.04, -1.24, 1.44)
  let phase = 0
  return {
    group, min: [-3.1, -4.65, -.24], max: [3.1, 3.22, 1.58],
    update(drive, time, dt, still) {
      const speed = 1 - 2 * drive
      if (!still) phase += speed * dt * .34
      flow.scale.x = speed > 0 ? 1 : -1
      flow.visible = Math.abs(speed) > .04
      for (let i = 0; i < ions.count; i++) {
        const t = T.MathUtils.euclideanModulo(phase + rnd(i), 1)
        const y = -3.67 + 5 * rnd(i * 2.89) + .056 * Math.sin(i + time * 7)
        const intensity = .62 + .38 * Math.abs(speed)
        matrix.makeScale(intensity, intensity, intensity).setPosition(mix(-1.92, 1.92, t), y, .50 + .72 * rnd(i + 81))
        ions.setMatrixAt(i, matrix)
      }
      for (let i = 0; i < electrons.count; i++) {
        const t = T.MathUtils.euclideanModulo(phase * 1.7 + i / electrons.count, 1)
        lead.getPointAt(t, v)
        electrons.setMatrixAt(i, matrix.makeTranslation(v.x, v.y, v.z))
      }
      for (let i = 0; i < crowd.count; i++) {
        const begin = .06 + .5 * rnd(i + 300), s = ease(begin, begin + .36, drive), arc = 4 * s * (1 - s)
        const row = -3.72 + .174 * (Math.floor(rnd(i + 340) * 29) + .5), depth = .52 + .86 * rnd(i + 380)
        v.set(mix(1.86 + .72 * rnd(i + 420), -2.62 + .74 * rnd(i + 460), s), mix(-3.7 + 5.1 * rnd(i + 500), row, s) + .3 * arc * Math.sin(i), mix(1.36, depth + .34 * rnd(i + 540), s) + .28 * arc)
        crowd.setMatrixAt(i, matrix.makeTranslation(v.x, v.y, v.z))
      }
      layers.emissive.set('#0e6d8f').multiplyScalar(.9 * drive)
      grains.emissive.set('#1a4d9e').multiplyScalar(.75 * (1 - drive))
      crowd.instanceMatrix.needsUpdate = true
      ions.instanceMatrix.needsUpdate = electrons.instanceMatrix.needsUpdate = true
    },
  }
}

/** The main BGA package on the model is centred at (-.55, 4.05).
 * These are illustrative joints, not the pinout of a commercial part. */
export function joints(): Diagram {
  const group = new T.Group(), n = 15
  const balls = instances(new T.SphereGeometry(.033, 10, 7), metal('#ebeff2', .92, .23), n * n, group)
  const pads = instances(new T.CylinderGeometry(.034, .034, .006, 12).rotateX(Math.PI / 2), metal('#ffcb66'), n * n, group)
  for (let i = 0; i < n * n; i++) {
    const x = -.55 + (i % n - 7) * .087, y = 4.05 + (Math.floor(i / n) - 7) * .087
    pads.setMatrixAt(i, matrix.makeTranslation(x, y, .079))
    balls.setMatrixAt(i, matrix.makeTranslation(x, y, .113))
  }
  return {
    group, min: [-2.11, 2.85, 0], max: [1.01, 5.25, 1.37],
    update(drive) {
      balls.position.z = Math.max(0, drive * 1.27 - .065)
      group.visible = drive > .052
    },
  }
}

/** Shift the lens carrier away from the sensor for nearer objects.
 * The absolute travel is exaggerated. The ends follow the thin lens formula. */
export const lensTravel = (near: number, absent = false, seat = 1) => focusAt(near, absent, seat).offset
// Constant space in the cutaway to expose the rays under the copper winding.
// It is the same for both trials and never contributes to measured travel.
export const OPTICS_GAP = .48

/** A faint envelope keeps the four individual rays legible on high-DPI
 * screens. The two eyes share a single open frustum and draw call. */
function lightEnvelope(group: T.Group, colour: T.Color) {
  const aperture = .267 * Math.SQRT2
  const g = new T.CylinderGeometry(aperture, aperture, 1, 24, 1, true).rotateX(Math.PI / 2)
  const p = g.getAttribute('position')
  const edge: { i: number; x: number; y: number }[] = []
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) edge.push({ i, x: p.getX(i), y: p.getY(i) })
  const material = new T.MeshBasicMaterial({ transparent: true, opacity: .125, depthWrite: false, blending: T.AdditiveBlending })
  material.color = colour
  const shell = instances(g, material, 2, group)
  shell.raycast = () => {}
  for (let i = 0; i < 2; i++) shell.setMatrixAt(i, matrix.makeTranslation(i ? 1.42 : -1.42, 5.95, 0))
  let previous = -1
  return (start: number, spread: number) => {
    shell.scale.z = -.454 - start
    shell.position.z = (start - .454) / 2
    if (previous === spread) return
    previous = spread
    const fraction = .133 / .267 * spread
    for (const { i, x, y } of edge) p.setXY(i, x * fraction, y * fraction)
    p.needsUpdate = true
  }
}

/** Interference colour appears mainly on oblique reflections. The aperture
 * and the baffles behind the first convex surface stay almost black. */
function coatedGlass() {
  return new T.ShaderMaterial({
    vertexShader: /* glsl */`
      varying vec3 vN, vEye, vAxis;
      varying vec2 vUV;
      void main() {
        vN = normalMatrix * normal;
        vAxis = normalize(normalMatrix * vec3(0.,0.,-1.));
        vUV = position.xy;
        vec4 pos = modelViewMatrix * vec4(position, 1.);
        vEye = -pos.xyz;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vN, vEye, vAxis;
      varying vec2 vUV;
      float strip(vec3 R, vec3 light, vec2 size) {
        vec3 n=normalize(light), a=normalize(cross(n, vec3(0.,1.,0.)));
        float d=dot(R,n);
        vec2 p=vec2(dot(R,a),dot(R,cross(n,a)))/max(.01,d);
        vec2 edge=1.-smoothstep(size*.66,size,abs(p));
        return edge.x*edge.y*step(0.,d);
      }
      void main() {
        vec3 N=normalize(vN), E=normalize(vEye), R=reflect(-E,N);
        vec2 q=vUV+vec2(dot(E, vec3(vAxis.z,0.,-vAxis.x)),dot(E,vec3(0.,vAxis.z,-vAxis.y)))*.12;
        float r=length(vUV), f=1.-clamp(dot(N,E),0.,1.);
        float pupil=1.-smoothstep(.32,.38,length(q));
        float band=sin(r*96.) * (1. - smoothstep(.012,.044,fwidth(r)));
        vec3 body=mix(vec3(.009,.019,.035)*(1.+.24*band),vec3(.001,.002,.007),pupil);
        vec3 film=.5+.5*cos(vec3(1.96, .83, -.9)+f*5.7+1.4*r);
        vec3 c=body+(.007+.08*pow(f,2.))*film;
        c+=vec3(.11,.22,.8)*.42*exp(-26.*dot(q+vec2(-.37,.19),q+vec2(-.37,.19)));
        c+=vec3(.05,.37,.51)*.68*exp(-63.*dot(q+vec2(.24,-.4),q+vec2(.24,-.4)));
        c+=vec3(.51,.32,.97)*strip(R,vec3(-.65,.58,.7),vec2(.31,.19))*.58;
        c+=vec3(.36,.94,1.6)*strip(R,vec3(.43,.24,.72),vec2(.083,.34))*.84;
        c+=vec3(.17,.53,1.)*strip(R,vec3(.12,-.69,.9),vec2(.6,.13))*.27;
        c+=vec3(.76,.9,1.2)*strip(R,vec3(.53,.61,.47),vec2(.048,.12));
        gl_FragColor=vec4(c,1.);
      }`,
  })
}

/** A surface hidden behind the mounting plate cannot be selected. */
export function visibleOptic(ray: T.Raycaster, ...surfaces: T.Object3D[]): OpticPart | null {
  const hit = ray.intersectObjects(surfaces, true).find(h => h.object instanceof T.Mesh)
  const name = hit?.object.name
  return name === 'lens' || name === 'coil' || name === 'magnet' ? name : null
}

export function cameraOptics(): Diagram {
  const group = new T.Group(), carrier = new T.Group()
  const anchors = { lens: new T.Vector3(), coil: new T.Vector3(), magnet: new T.Vector3() }
  group.add(carrier)
  const copper: T.BufferGeometry[] = [], black: T.BufferGeometry[] = []
  const rings: T.BufferGeometry[] = [], rims: T.BufferGeometry[] = []
  const optical = coatedGlass()
  const sensor = new T.ShaderMaterial({
    uniforms: { blur: { value: 0 } },
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: /* glsl */`varying vec2 st;uniform float blur;
      void main(){
        vec2 p=st-.5, k=abs(fract(st*19.)-.5);
        float grid=max(k.x,k.y), q=max(abs(p.x),abs(p.y));
        float fine=1.-smoothstep(.016,.043,fwidth(st.x));
        vec3 c=mix(vec3(.005,.026,.059),vec3(.07,.15,.31),smoothstep(.15,1.36,st.x+st.y));
        c+=vec3(.27,.015,.33)*exp(-16.*abs(p.x-p.y-.25))*.57;
        c*=1.-max(smoothstep(.46,.485,q),fine*smoothstep(.3,.54,grid)*.58);
        float spot = 1.-smoothstep(.02+.24*blur,.05+.32*blur,length(p));
        c+=mix(vec3(.16,1.46,2.), vec3(1.5,.43,.09), blur)*spot/(1.+1.5*blur);
        gl_FragColor=vec4(c,1.);
      }`,
  })
  // These four rays per lens illustrate the optical axis and the image plane.
  const path = new T.BufferGeometry()
  const rays = new T.BufferAttribute(new Float32Array(8 * 2 * 3), 3)
  path.setAttribute('position', rays)
  const beams = new T.LineSegments(path, new T.LineBasicMaterial({ color: '#7ddaef', transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false }))
  beams.frustumCulled = false
  group.add(beams)
  const envelope = lightEnvelope(group, beams.material.color)
  const sockets = metal('#364347', .79, .2)
  // Cutaway of the two opposed sides of a voice-coil actuator. Leave the
  // camera-facing side open so that the copper and rays remain visible.
  const magnets: { pair: T.Group; sign: number }[] = [], rails: T.BufferGeometry[] = []
  const alloy = metal('#82aabd', .73, .23), edge = metal('#bbd9e9', .69, .16)
  for (const sign of [-1, 1]) {
    const pair = new T.Group()
    pair.position.z = -OPTICS_GAP
    const blocks = [], seams = []
    for (const x of [-1.42, 1.42]) {
      blocks.push(box(.702, .134, .90, .024).translate(x, 0, -1.246))
      seams.push(box(.631, .087, .016, .007).translate(x, 0, -1.699))
      for (const side of [-1, 1]) {
        const length = 1.485 + OPTICS_GAP
        rails.push(box(.055, .068, length, .012).translate(x + side * .405, 5.95 + sign * .563, -.115 - length / 2))
      }
    }
    merge(pair, blocks, alloy).name = 'magnet'
    merge(pair, seams, edge).name = 'magnet'
    magnets.push({ pair, sign })
    group.add(pair)
  }
  merge(group, rails, metal('#657482', .87, .3))
  for (const x of [-1.42, 1.42]) {
    const y = 5.95
    mount(group, box(.70, .70, .04, .019), sockets, x, y, -.42)
    mount(group, new T.PlaneGeometry(.574, .574).rotateY(Math.PI), sensor, x, y, -.446)
    rings.push(new T.TorusGeometry(.504, .013, 8, 80).translate(x, y, -.428))
    for (let j = 0; j < 3; j++) {
      const r = .39 + .025 * j
      black.push(new T.TorusGeometry(r, .035, 10, 72).translate(x, y, -.79 + j * .14))
    }
    black.push(new T.CylinderGeometry(.433, .397, .31, 72, 1, true).rotateX(Math.PI / 2).translate(x, y, -.648))
    rims.push(new T.TorusGeometry(.376, .012, 8, 80).translate(x, y, -.812))
    rims.push(new T.TorusGeometry(.431, .009, 8, 80).translate(x, y, -.752))
    const disc = mount(carrier, new T.SphereGeometry(1, 64, 28), optical, x, y, -.807)
    disc.scale.set(.371, .371, .123); disc.name = 'lens'
    for (let i = 0; i < 9; i++) copper.push(new T.TorusGeometry(.465, .013, 8, 64).translate(x, y, -.742 + .027 * i))
  }
  const winding = metal('#eb9350', .75, .21), rim = metal('#748497', .94, .2)
  merge(carrier, black, metal('#181a22', .67, .26)).name = 'lens'
  merge(carrier, copper, winding).name = 'coil'
  merge(carrier, rims, rim).name = 'lens'
  merge(group, rings, metal('#cec5ae'))
  let command = -1, fraction = -1, removed = false
  let lit: OpticPart | null | undefined
  return {
    group, anchors, min: [-2.39, 4.73, -1.85 - OPTICS_GAP], max: [2.39, 7.07, .25],
    update(drive, _time, _dt, _still, optics) {
      const absent = optics?.af === 'out', selected = optics?.probe
      const seat = optics?.seat ?? 1
      // Orbiting only changes the parent transform. Leave both beam buffers
      // on the GPU until a part or optical setting actually changes.
      if (command === drive && fraction === seat && removed === absent && lit === selected) return
      command = drive; fraction = seat; removed = absent; lit = selected
      const { offset, blur } = focusAt(drive, absent, seat)
      carrier.position.z = -.05 - offset - OPTICS_GAP
      const radius = absent ? 1.035 : mix(1.035, .563, ease(0, .4, seat))
      for (const { pair, sign } of magnets) pair.position.y = 5.95 + sign * radius
      alloy.color.set(absent || seat < .4 ? '#de8350' : '#82aabd')
      alloy.emissive.set(selected === 'magnet' ? '#a54a17' : '#000000')
      winding.emissive.set(selected === 'coil' ? '#cb5a15' : '#311405')
      rim.emissive.set(selected === 'lens' ? '#b15e1a' : '#000000')
      anchors.lens.set(1.42, 5.95, carrier.position.z - .93)
      anchors.coil.set(-1.42 - .368, 5.95 - .284, carrier.position.z - .634)
      anchors.magnet.set(-1.42, 5.95 + radius, -1.70 - OPTICS_GAP)
      // Geometric blur is 1/15 of the aperture radius at 6 cm. Expand the
      // spot on this tiny sensor for readability; all four rays share it.
      const spread = blur * 15
      sensor.uniforms.blur.value = spread
      beams.material.color.set(blur > 0 ? '#ffad61' : '#7ddaef')
      beams.material.opacity = .79
      envelope(carrier.position.z - .501, spread)
      for (let i = 0; i < 8; i++) {
        const x = i < 4 ? -1.42 : 1.42
        const dx = i % 2 === 0 ? 1 : -1, dy = i % 4 > 1 ? 1 : -1
        rays.setXYZ(i * 2, x + .267 * dx, 5.95 + .267 * dy, carrier.position.z - .501)
        rays.setXYZ(i * 2 + 1, x + .133 * spread * dx, 5.95 + .133 * spread * dy, -.454)
      }
      rays.needsUpdate = true
    },
  }
}

function fieldLines(group: T.Group) {
  const loops: T.BufferGeometry[] = []
  for (let i = 0; i < 12; i++) {
    const r = 1.4, a = i * tau / 12
    const points = Array.from({ length: 40 }, (_, j) => {
      const b = j * tau / 40, d = 1.66 + r * Math.cos(b)
      return new T.Vector3(d * Math.cos(a), d * Math.sin(a), Math.sin(b) * 2.95)
    })
    loops.push(new T.TubeGeometry(new T.CatmullRomCurve3(points, true), 60, .0085, 4, true))
  }
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uPower: { value: 0 } },
    vertexShader: 'varying float vAt;void main(){vAt=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying float vAt;uniform float uT,uPower;
      void main(){
        float phase=cos(uT*3.);
        float flow=.5+.5*cos(6.28318*(vAt*4.+phase*.67));
        gl_FragColor=vec4(vec3(.1,1.6,2.8),(.12+.64*pow(flow,3.))*uPower);
      }`,
  })
  merge(group, loops, material)
  return material.uniforms
}

/** Inside view of the receiving coil and a second, simplified charger coil. */
export function chargingCoils(): Diagram {
  const group = new T.Group(), charger = new T.Group()
  group.add(charger)
  const pad = mount(charger, new T.CylinderGeometry(2.42, 2.42, .16, 88).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: '#4d5d78', transparent: true, opacity: .26, depthWrite: false }), 0, 0, -.32)
  pad.material.side = T.DoubleSide
  const loops: T.BufferGeometry[] = []
  for (let i = 0; i < 12; i++) loops.push(new T.TorusGeometry(.86 + i * .10, .046, 7, 74))
  merge(charger, loops, metal('#ee9a52', .86, .22))
  const field = new T.Group()
  group.add(field)
  const u = fieldLines(field)
  return {
    group, min: [-3.13, -3.87, -4.25], max: [5.9, 2.45, .1],
    update(drive, time) {
      const offset = 3.35 * (1 - drive)
      charger.position.set(offset, -.7, -2.82)
      field.position.set(offset, -.7, -2.82)
      u.uT.value = time
      u.uPower.value = .30 + .68 * drive
    },
  }
}

/** Marks either side of the motor, the way a drawing shows that something shakes. */
export function tremor(): Diagram {
  const group = new T.Group(), arcs: { mesh: ReturnType<typeof mount>; side: number; row: number }[] = []
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
    const m = new T.MeshBasicMaterial({ color: '#ffc56e', transparent: true, depthWrite: false, blending: T.AdditiveBlending })
    m.color.multiplyScalar(1.7)
    const mesh = mount(group, new T.TorusGeometry(.62 + row * .16, .017, 8, 40, 1.15).rotateZ(-.575), m, 2.22 + side * (.42 + row * .06), -5.75, .5)
    if (side < 0) mesh.rotation.z = Math.PI
    arcs.push({ mesh, side, row })
  }
  return {
    group, min: [.92, -6.4, 0], max: [3.52, -5.1, 1.35],
    update(drive, time, _dt, still) {
      for (const { mesh, side, row } of arcs) {
        const beat = still ? 1 : Math.max(0, Math.sin(time * Math.PI * 6 * side - row * .9))
        mesh.position.x = 2.22 + side * (.42 + row * .06 + .09 * beat * drive)
        mesh.material.opacity = Math.min(1, drive * 1.4 - row * .3) * (.25 + .75 * beat)
        mesh.visible = mesh.material.opacity > .01
      }
    },
  }
}

/** Wavefronts stand for sound pressure, not material discs. */
export function speaker(): Diagram {
  const group = new T.Group()
  const rings = Array.from({ length: 7 }, () => {
    const m = new T.MeshBasicMaterial({ color: '#8fdaff', transparent: true, depthWrite: false, blending: T.AdditiveBlending })
    return mount(group, new T.TorusGeometry(1, .015, 8, 80), m, -2.05, -5.72)
  })
  return {
    group, min: [-3.3, -6.95, -.25], max: [-.8, -4.5, 2.2],
    update(drive, time) {
      rings.forEach((ring, i) => {
        // The louder it is, the further the fronts can be followed.
        const t = (time * .52 + i / rings.length) % 1, reach = .45 + .55 * drive
        ring.position.z = .87 + t * 1.75 * reach
        ring.scale.setScalar(.36 + t * 1.02 * reach)
        ring.material.opacity = Math.sqrt(drive) * (1 - t) * .95
        ring.visible = drive > .01
      })
    },
  }
}

export function disposeDiagram(g: T.Group) {
  const materials = new Set<T.Material>()
  g.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh && !(o instanceof T.LineSegments)) return
    mesh.geometry.dispose()
    if (mesh instanceof T.InstancedMesh) mesh.dispose()
    for (const mat of [mesh.material].flat()) materials.add(mat)
  })
  for (const m of materials) m.dispose()
  g.removeFromParent()
}
