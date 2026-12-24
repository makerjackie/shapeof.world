/**
 * The instrument on its table: source, plate with two slits, screen. One unit is about a centimetre of metal.
 * Light runs along −z. The slits and the screen are drawn far larger than they are; see `ACROSS_SLITS` and `ACROSS_SCREEN`.
 */
import * as T from 'three'
import { clamp, HALF_TALL, HALF_WIDE, START } from './optics'
import { at, bar, Bin, block, box2, brushed, cable, drawn, knurled, pushed, turned, type Turn } from './parts'

/** Height of the beam, and how far behind the slits the screen stands. */
export const BEAM = 17, FAR = 46
/** Units per millimetre on the screen and at the slits. */
export const ACROSS_SCREEN = 48 / (2 * HALF_WIDE), ACROSS_SLITS = 12
export const SLIT_TALL = 9.4
const MUZZLE = 15
const UP: Turn = [Math.PI / 2, 0, 0], RIGHT: Turn = [0, 0, -Math.PI / 2], LEFT: Turn = [0, 0, Math.PI / 2]

type Stuff = 'black' | 'dark' | 'steel' | 'blade' | 'bright' | 'brass' | 'hole' | 'rubber'

export class Bench {
  readonly scene = new T.Scene()
  /** Holds the screen; its own coordinates are millimetres on the screen. */
  readonly record = new T.Group()
  readonly screen: T.ShaderMaterial
  readonly table: T.Mesh
  readonly tableLook = { uMirror: { value: null as T.Texture | null }, uSize: { value: new T.Vector2(1, 1) }, uBlur: { value: 1.6 }, uOn: { value: 1 } }
  private stuff: Record<Stuff, T.MeshStandardMaterial>
  private blades: [T.Mesh, T.Mesh]
  private middle: T.Mesh
  private inSlits: T.MeshBasicMaterial
  private gaps: T.Mesh[] = []
  private vanes: T.Group[] = []
  private head = new T.Group()
  private loops: T.Group[] = []
  private lamps: T.MeshBasicMaterial[] = []
  private lid = new T.Group()
  private thimble = new T.Group()
  private pilot: T.MeshBasicMaterial
  private spill: T.PointLight
  private key: T.SpotLight
  /** What the two marks add up to when they fall on the metal. */
  private both = new T.Color(0.62, 0.6, 0.4)
  private now = { gap: 0, width: 0, shut: [0, 0], meter: 0, lid: 0 }

  constructor(gl: T.WebGLRenderer, light: boolean) {
    const s = this.scene; s.background = new T.Color(0x000000); this.studio(gl)
    const grain = brushed(512, 5200, 0.2, 0.62), fine = brushed(512, 4200, 0.3, 0.72, 9); grain.repeat.set(0.16, 0.16); fine.repeat.set(0.13, 0.13); fine.offset.set(0.5, 0.5)
    const metal = (color: number, roughness: number, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, metalness: 1, roughness, ...extra })
    this.stuff = {
      black: metal(0x4a4e55, 0.44, { metalness: 0.8 }), dark: metal(0x868c94, 0.38, { metalness: 0.92 }), steel: metal(0x9aa1aa, 0.82, { roughnessMap: grain, metalness: 0.96 }), bright: metal(0xdfe3e7, 0.2),
      blade: metal(0xe2e6ea, 0.92, { roughnessMap: fine, metalness: 0.9 }), brass: metal(0xd9a64f, 0.26), hole: new T.MeshStandardMaterial({ color: 0x020203, roughness: 1 }), rubber: new T.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.62 }),
    }
    const bin = new Bin<Stuff>()
    this.rail(bin); this.source(bin); this.mount(bin); this.stand(bin); s.add(bin.build(this.stuff))
    s.add(this.scale())

    // Three blades make the two slits. They stand behind a window in the ground steel plate.
    this.blades = [new T.Mesh(this.blade(-1), this.stuff.blade), new T.Mesh(this.blade(1), this.stuff.blade)]; this.middle = new T.Mesh(new T.BufferGeometry(), this.stuff.blade)
    for (const b of [...this.blades, this.middle]) { b.position.set(0, BEAM, -0.44); b.castShadow = b.receiveShadow = true; s.add(b) }
    this.inSlits = new T.MeshBasicMaterial({ color: 0, transparent: true, blending: T.AdditiveBlending, depthWrite: false, alphaMap: drawn(64, 64, c => { for (let x = 0; x < 64; x++) { const v = Math.round(255 * (0.3 + 0.7 * Math.sin((Math.PI * (x + 0.5)) / 64) ** 2)); c.fillStyle = `rgb(${v} ${v} ${v})`; c.fillRect(x, 0, 1, 64) } }) })
    for (let i = 0; i < 2; i++) { const e = new T.Mesh(new T.PlaneGeometry(1, SLIT_TALL + 1.1), this.inSlits); e.position.set(0, BEAM, -0.84); s.add(e); this.gaps.push(e) }
    this.shutters(); this.meter()

    this.pilot = new T.MeshBasicMaterial({ color: 0 }); const pilot = new T.Mesh(new T.TorusGeometry(3.06, 0.1, 10, 96), this.pilot); pilot.position.set(0, BEAM, MUZZLE + 5.7); s.add(pilot)

    this.screen = this.glass(); const face = new T.Mesh(new T.PlaneGeometry(2 * HALF_WIDE, 2 * HALF_TALL), this.screen)
    this.record.position.set(0, BEAM, -FAR); this.record.scale.set(ACROSS_SCREEN, ACROSS_SCREEN, 1); face.position.z = 0.02; this.record.add(face); s.add(this.record)

    this.table = this.top(); s.add(this.table)
    const wall = new T.Mesh(new T.PlaneGeometry(420, 150), new T.ShaderMaterial({ depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vUv; void main() { vec2 p = (vUv - vec2(.5, .36)) * vec2(2.3, 2.6); float d = exp(-dot(p, p) * 2.6) * smoothstep(.1, .34, vUv.y); gl_FragColor = vec4(vec3(.0105, .0135, .019) * d, 1.); }' })); wall.position.set(0, 58, -150); wall.renderOrder = -5; s.add(wall)
    const key = this.key = new T.SpotLight(0xffecd4, 9800, 0, 0.62, 0.9, 2); key.position.set(-40, 58, 48); key.target.position.set(0, 8, -6); key.castShadow = true
    key.shadow.mapSize.set(light ? 1024 : 2048, light ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.05; key.shadow.radius = 5; key.shadow.camera.near = 20; key.shadow.camera.far = 170; s.add(key, key.target)
    const rim = new T.SpotLight(0x9dbdff, 5200, 0, 0.7, 1, 2); rim.position.set(58, 34, -62); rim.target.position.set(0, 14, 6); s.add(rim, rim.target)
    this.spill = new T.PointLight(0x4080ff, 0, 90, 1.6); this.spill.position.set(0, BEAM, -FAR + 9); s.add(this.spill)
    this.set(START.gap, START.width)
  }

  /** Large soft lamps around the table, seen only in the metal. */
  private studio(gl: T.WebGLRenderer) {
    const room = new T.Scene(); room.background = new T.Color(0.012, 0.014, 0.018)
    const lamp = (w: number, h: number, x: number, y: number, z: number, r: number, g: number, b: number) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(r, g, b), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
    lamp(9, 2.2, -4, 9, 3, 5.4, 4.7, 3.8); lamp(1.3, 9, -10, 2, 2, 3.6, 3.2, 2.7); lamp(1.1, 8, 10, 3, -3, 1.6, 2.2, 3.4); lamp(9, 1, 2, 5, 10, 1.7, 1.5, 1.3); lamp(4, 1.2, 3, 7, -9, 0.9, 1.2, 1.8); lamp(24, 24, 0, -9, 0, 0.012, 0.013, 0.016)
    const maker = new T.PMREMGenerator(gl), made = maker.fromScene(room, 0.012); this.scene.environment = made.texture; this.scene.environmentIntensity = 0.8; maker.dispose()
    room.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  }

  private rail(bin: Bin<Stuff>) {
    bin.add('black', at(pushed([[-4.2, 0], [4.2, 0], [4.2, 0.7], [2.5, 1], [2.5, 1.7], [3.3, 2.3], [3.3, 3], [0.7, 3], [0.7, 2.7], [-0.7, 2.7], [-0.7, 3], [-3.3, 3], [-3.3, 2.3], [-2.5, 1.7], [-2.5, 1], [-4.2, 0.7]], 104, 0.08), 0, 0, -42))
    const feet: Turn[] = []; for (const z of [-34, -8, 12, 38, 56]) feet.push([-3.7, 0.7, z], [3.7, 0.7, z]); bin.screws(feet, 0.36, 0.34, [0, 0, 0], 'bright', 'hole')
  }
  /** Saddle, clamp and post, up to `top`. */
  private carrier(bin: Bin<Stuff>, z: number, top: number, long = 5.4) {
    bin.add('dark', at(pushed([[-5, 1.3], [-3.7, 1.3], [-3.7, 3.1], [3.7, 3.1], [3.7, 1.3], [5, 1.3], [5, 4.7], [4.5, 5.2], [-4.5, 5.2], [-5, 4.7]], long, 0.12), 0, 0, z - long / 2))
    bin.add('brass', at(knurled(0.95, 1.1), 5.35, 3.1, z, RIGHT)); bin.add('bright', at(bar(0.34, 0.6), 4.9, 3.1, z, RIGHT))
    bin.screws([[-4, 5.2, z - long / 2 + 0.9], [4, 5.2, z - long / 2 + 0.9], [-4, 5.2, z + long / 2 - 0.9], [4, 5.2, z + long / 2 - 0.9]], 0.34, 0.3, [0, 0, 0], 'bright', 'hole')
    bin.add('black', at(turned([[2.1, 0], [2.1, 0.35], [1.55, 0.6], [1.45, 0.75], [1.45, 2.7], [1.32, 2.85], [0.8, 2.85]]), 0, 5.2, z)); bin.add('bright', at(bar(0.8, top - 7.6), 0, 7.6, z)); bin.add('brass', at(knurled(0.5, 0.8, 26), 1.75, 7.1, z, RIGHT)); bin.add('bright', at(bar(0.17, 0.6, 0.03), 1.3, 7.1, z, RIGHT))
  }
  private source(bin: Bin<Stuff>) {
    // The barrel lies along the beam: its profile runs from the muzzle to the back.
    const barrel = (profile: readonly (readonly [number, number])[]) => at(turned(profile, 96), 0, BEAM, MUZZLE, UP)
    bin.add('hole', at(new T.CircleGeometry(0.62, 40), 0, BEAM, MUZZLE + 0.5)); bin.add('brass', barrel([[0.62, 0.5], [0.62, 0.1], [0.72, 0], [1.5, 0], [1.6, 0.1], [1.6, 0.9], [1.9, 0.92], [1.96, 1], [1.96, 1.5]]))
    bin.add('black', barrel([[1.96, 1.5], [2.1, 1.6], [2.1, 4.4], [2.5, 5], [2.95, 5], [3.05, 5.1], [3.05, 17.4], [2.95, 17.5], [2.6, 17.5]]))
    for (let i = 0; i < 7; i++) bin.add('black', barrel([[2.5, 17.6 + i * 0.86], [3, 17.6 + i * 0.86], [3.05, 17.65 + i * 0.86], [3.05, 18.02 + i * 0.86], [3, 18.07 + i * 0.86], [2.5, 18.07 + i * 0.86]]))
    bin.add('black', barrel([[2.5, 17.5], [2.5, 23.7]])); bin.add('dark', barrel([[2.5, 23.6], [2.8, 23.6], [2.8, 24.1], [2.6, 24.3], [0.9, 24.3], [0.9, 25], [0.6, 25.4], [0.35, 25.4]])); bin.add('steel', barrel([[3.07, 6.2], [3.07, 7.4]])); bin.add('brass', barrel([[3.05, 16.2], [3.12, 16.25], [3.12, 16.55], [3.05, 16.6]]))
    bin.add('rubber', cable([[0, BEAM, MUZZLE + 25], [0, BEAM - 0.4, MUZZLE + 28], [-1.4, BEAM - 5, MUZZLE + 31.5], [-5, 3.4, MUZZLE + 33], [-10, 0.5, MUZZLE + 29], [-22, 0.4, MUZZLE + 24], [-46, 0.4, MUZZLE + 30]], 0.34))
    for (const z of [MUZZLE + 9, MUZZLE + 15.6]) {
      this.carrier(bin, z, BEAM - 3.2, 3.6)
      const ring = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return [Math.cos(a) * 3.08, Math.sin(a) * 3.08] as [number, number] })
      bin.add('dark', at(pushed(box2(8.2, 7.8, 1.9), 1.5, 0.1, [ring]), 0, BEAM, z - 0.75)); bin.screws([[-2.6, BEAM + 3.9, z], [2.6, BEAM + 3.9, z]], 0.32, 0.36, [0, 0, 0], 'bright', 'hole')
    }
  }
  private mount(bin: Bin<Stuff>) {
    this.carrier(bin, 0, BEAM - 9)
    bin.add('black', at(pushed(box2(14.8, 16.4, 1.2), 2.3, 0.16, [box2(10.6, 11.4, 0.7)]), 0, BEAM, -1.35))
    // Ground steel plate with the window; the slits themselves are the gaps between the blades behind it.
    const plate = pushed(box2(11.4, 12.2), 0.36, 0.05, [box2(7.6, SLIT_TALL, 0.5)]); bin.add('steel', at(plate, 0, BEAM, -0.42))
    bin.screws([[-4.55, 5.2, 0], [4.55, 5.2, 0], [-4.55, -5.2, 0], [4.55, -5.2, 0]].map(([x, y]) => [x, BEAM + y, -0.08] as Turn), 0.3, 0.2, UP, 'bright', 'hole')
    bin.screws([[-6, 6.8], [6, 6.8], [-6, -6.8], [6, -6.8]].map(([x, y]) => [x, BEAM + y, 0.93] as Turn), 0.42, 0.36, UP, 'bright', 'hole')
    bin.add('dark', at(block(5.4, 1.1, 2.6), 0, BEAM - 8.6, -0.2))
  }
  /** Black glass in a slim frame on two feet, bolted to the table. */
  private stand(bin: Bin<Stuff>) {
    const w = 2 * HALF_WIDE * ACROSS_SCREEN, h = 2 * HALF_TALL * ACROSS_SCREEN
    bin.add('black', at(pushed(box2(w + 3, h + 3, 0.7), 2, 0.16, [box2(w + 0.5, h + 0.5, 0.2)]), 0, BEAM, -FAR - 1.5)); bin.add('hole', at(block(w + 0.7, h + 0.7, 0.5, 0.02), 0, BEAM, -FAR - 0.6))
    const rim: Turn[] = []; for (const y of [-1, 1]) for (const x of [-0.97, -0.33, 0.33, 0.97]) rim.push([(x * (w + 1.5)) / 2, BEAM + (y * (h + 1.75)) / 2, -FAR + 0.48]); bin.screws(rim, 0.3, 0.2, UP, 'bright', 'hole')
    for (const x of [-17, 17]) {
      bin.add('dark', at(block(3.2, 1, 13, 0.14), x, 0.5, -FAR - 0.6)); bin.add('black', at(pushed([[-1.1, 0.9], [4.6, 0.9], [1.4, BEAM - 1], [-1.1, BEAM - 1]], 1.4, 0.1), x + 0.7, 0, -FAR - 1.4, [0, Math.PI / 2, 0]))
      bin.screws([[x, 1, -FAR + 4.6], [x, 1, -FAR - 5.9]], 0.55, 0.5, [0, 0, 0], 'bright', 'hole')
    }
    bin.add('rubber', cable([[25.2, BEAM - 8, -FAR - 0.8], [27.5, BEAM - 9, -FAR - 0.9], [29, 6, -FAR - 2], [31, 0.6, -FAR + 1], [40, 0.4, -FAR + 8], [70, 0.4, -FAR + 4]], 0.4)); bin.add('dark', at(bar(0.7, 1.2), 25, BEAM - 8, -FAR - 0.8, RIGHT))
  }
  /** Engraved millimetre scale along the rail. */
  private scale() {
    const map = drawn(128, 4096, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 128, 4096); c.fillStyle = '#fff'; c.font = '600 27px Inter, Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
      for (let i = 0; i <= 200; i++) { const y = 48 + i * 20, long = i % 10 === 0 ? 46 : i % 5 === 0 ? 32 : 20; c.fillRect(128 - long, y - 1.5, long, 3); if (i % 20 === 0) { c.save(); c.translate(40, y); c.rotate(-Math.PI / 2); c.fillText(String(i / 2), 0, 0); c.restore() } } })
    const m = new T.Mesh(new T.PlaneGeometry(2.4, 100).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.7, metalness: 0, alphaMap: map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
    m.position.set(1.98, 3.004, 10); return m
  }
  /** One outer blade, edge at x = 0; `side` says which way the metal lies. */
  private blade(side: -1 | 1) { const long = 3.6, tall = SLIT_TALL + 1.2; return this.knife(side < 0 ? [[-long, 0], [-0.42, 0], [0, -0.42], [0, -0.52], [-long, -0.52]] : [[long, 0], [long, -0.52], [0, -0.52], [0, -0.42], [0.42, 0]], tall) }
  private knife(section: [number, number][], tall: number) { return new T.ExtrudeGeometry(new T.Shape(section.map(([x, z]) => new T.Vector2(x, z))), { depth: tall, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, tall / 2, 0) }

  private shutters() {
    for (const side of [-1, 1]) {
      const bin = new Bin<Stuff>(), g = new T.Group(); g.position.set(0, BEAM, 0)
      bin.add('black', at(pushed(box2(1.9, SLIT_TALL + 1, 0.2), 0.3, 0.05), 0, 0, 0.12)); bin.add('bright', at(bar(0.24, 4.4, 0.05), side * 0.4, 0, 0.27, side > 0 ? RIGHT : LEFT)); bin.add('brass', at(knurled(0.7, 1.1, 34), side * 4.7, 0, 0.27, side > 0 ? RIGHT : LEFT))
      g.add(bin.build(this.stuff)); this.vanes.push(g); this.scene.add(g)
    }
  }
  /** Micrometer that sets the gap, and the two loops that tell which slit a photon took. */
  private meter() {
    const sleeve = new Bin<Stuff>(); sleeve.add('bright', at(bar(0.62, 1.2), 7.3, BEAM - 5.4, -0.2, RIGHT)); this.scene.add(sleeve.build(this.stuff))
    const grip = new Bin<Stuff>(); grip.add('dark', turned([[0.6, 0], [0.78, 0.3], [0.86, 0.35], [0.86, 1.1]])).add('dark', at(knurled(0.92, 1.2, 40), 0, 1.1, 0)); this.thimble.add(grip.build(this.stuff)); this.thimble.rotation.z = -Math.PI / 2; this.thimble.position.set(7.9, BEAM - 5.4, -0.2); this.scene.add(this.thimble)

    const h = this.head, body = new Bin<Stuff>(); body.add('dark', at(block(8.6, 2.6, 2.4, 0.2), 0, 7.4, 0)); body.add('bright', at(bar(0.42, 3.4), 0, 8.6, -0.1)); body.add('brass', at(knurled(0.9, 1.2, 36), 0, 11.6, -0.1)); body.add('dark', at(block(5.4, 1, 1.9, 0.14), 0, 6.1, -0.75)); body.screws([[-3.8, 8.2, 1.2], [3.8, 8.2, 1.2]], 0.24, 0.16, UP, 'bright', 'hole'); h.add(body.build(this.stuff))
    for (const side of [-1, 1]) {
      const g = new T.Group(), b = new Bin<Stuff>(), w = 1.5, t = SLIT_TALL + 0.5, r = 0.35
      const ring = new T.CurvePath<T.Vector3>(), v = (x: number, y: number) => new T.Vector3(x, y, 0), line = (a: T.Vector3, c: T.Vector3) => ring.add(new T.LineCurve3(a, c)), turn = (a: T.Vector3, k: T.Vector3, c: T.Vector3) => ring.add(new T.QuadraticBezierCurve3(a, k, c)), X = w / 2, Y = t / 2
      line(v(-X, -Y + r), v(-X, Y - r)); turn(v(-X, Y - r), v(-X, Y), v(-X + r, Y)); line(v(-X + r, Y), v(X - r, Y)); turn(v(X - r, Y), v(X, Y), v(X, Y - r)); line(v(X, Y - r), v(X, -Y + r)); turn(v(X, -Y + r), v(X, -Y), v(X - r, -Y)); line(v(X - r, -Y), v(-X + r, -Y)); turn(v(-X + r, -Y), v(-X, -Y), v(-X, -Y + r))
      b.add('brass', new T.TubeGeometry(ring, 220, 0.15, 10, true), at(bar(0.16, 1.5, 0.03), 0, Y, 0)); g.add(b.build(this.stuff)); g.position.z = -1.72
      this.loops.push(g); h.add(g)
      const lamp = new T.MeshBasicMaterial({ color: 0 }), lens = new T.Mesh(new T.SphereGeometry(0.62, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.55), lamp); lens.position.set(side * 1.9, 7.4, 1.2); this.lamps.push(lamp); h.add(lens)
      const rim = new Bin<Stuff>(); rim.add('bright', at(turned([[0.62, 0], [0.86, 0], [0.86, 0.14], [0.8, 0.2], [0.62, 0.2]]), side * 1.9, 7.4, 1.2, UP)); h.add(rim.build(this.stuff))
    }
    const lid = new Bin<Stuff>(); lid.add('black', at(block(6.6, 2.2, 0.7, 0.16), 0, 0, 0)); this.lid.add(lid.build(this.stuff)); h.add(this.lid); this.scene.add(h)
  }
  /** The face of the screen: black glass, etched millimetres, and the light of every photon caught. */
  private glass() {
    const etched = drawn(2048, 1152, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 2048, 1152); c.fillStyle = '#fff'; const mm = 2048 / 28; for (let i = -13; i <= 13; i++) { const x = 1024 + i * mm, long = i % 5 === 0 ? 26 : 13; c.fillRect(x - 1.25, 1152 - 14 - long, 2.5, long) } c.fillRect(1024 - 13 * mm, 1152 - 14, 26 * mm, 2) })
    return new T.ShaderMaterial({
      uniforms: { uDots: { value: null }, uEtched: { value: etched }, uTint: { value: new T.Color() }, uLeft: { value: new T.Color() }, uRight: { value: new T.Color() }, uGain: { value: 1 }, uSeen: { value: 1 }, uMark: { value: new T.Vector3(0, 0, 0) }, uSum: { value: new T.Vector4(0, 0, 0, 0) } },
      vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vAt; varying vec3 vWorld; void main() { vUv = uv; vAt = position; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`uniform sampler2D uDots, uEtched; uniform vec3 uTint, uLeft, uRight, uMark; uniform vec4 uSum; uniform float uGain, uSeen; varying vec2 vUv; varying vec3 vAt, vWorld;
void main() {
  vec2 dots = texture2D(uDots, vUv).rg; vec3 light = uLeft * dots.r + uRight * dots.g; float much = dots.r + dots.g;
  vec3 c = light * uGain * uSeen; c = c / (1. + .22 * much * uGain) + (much * uGain * uSeen > 1.4 ? (much * uGain * uSeen - 1.4) * .12 : 0.) * vec3(1.);
  // The lamp above leaves a soft sheen on the glass.
  vec3 toEye = normalize(cameraPosition - vWorld), back = reflect(-toEye, vec3(0., 0., 1.)); float shine = smoothstep(.12, .8, back.y) * .010 + .0035; c += shine * vec3(.8, .9, 1.) * (.35 + .65 * vUv.y);
  float line = texture2D(uEtched, vUv).r; c += line * vec3(.20, .21, .22);
  // Bracket around the stretch where dots are being counted.
  if (uMark.z > 0.) { float d = abs(vAt.x - uMark.x) - uMark.y, w = fwidth(vAt.x); float edge = 1. - smoothstep(w * .5, w * 1.4, abs(d)), tall = abs(vAt.y); float ends = smoothstep(6.95, 6.85, tall), cap = step(6.95, tall) * smoothstep(7.5, 7.42, tall) * step(d, .16 - (tall - 6.95) * -.5); c = mix(c, vec3(1., .8, .36) * .9, max(edge * ends * .62, cap) * uMark.z); }
  // One place on the screen, as bright as the two ways together make it.
  if (uSum.w > 0.) { float d = abs(vAt.x - uSum.x), w = fwidth(vAt.x); c += uSum.w * (uTint * 3.2 * uSum.y * exp(-d * d * 26.) + vec3(1., .82, .4) * .9 * (1. - smoothstep(w * .7, w * 1.8, d)) * step(.5, fract(vAt.y * 1.6))); }
  gl_FragColor = vec4(c, 1.);
}` })
  }
  /** Black breadboard with its grid of threaded holes. It mirrors the instrument a little. */
  private top() {
    const m = new T.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.5, metalness: 0.88 })
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.tableLook)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTable;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTable = position;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTable; uniform sampler2D uMirror; uniform vec2 uSize; uniform float uBlur, uOn; float gHole, gRing;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 cell = vTable.xz / 5. + .5, q = (fract(cell) - .5) * 5.; float r = length(q), w = max(fwidth(vTable.x), fwidth(vTable.z)) * .8, far = 1. - smoothstep(.5, 2.4, w);
    gHole = (1. - smoothstep(.46 - w, .46 + w, r)) * far; gRing = (1. - smoothstep(.62 - w, .62 + w, r)) * far * (1. - gHole);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12), gRing * (.35 + .65 * smoothstep(-.6, .6, dot(normalize(q + 1e-4), vec2(.5, -.8))))); diffuseColor.rgb *= 1. - .97 * gHole; }`)
        .replace('#include <opaque_fragment>', `
  { vec2 at = gl_FragCoord.xy / uSize; at.y = 1. - at.y; vec3 eye = normalize(vViewPosition); float slope = clamp(1. - abs(dot(eye, normal)), 0., 1.);
    vec3 seen = textureLod(uMirror, at, uBlur).rgb * .5 + textureLod(uMirror, at + vec2(0., .006), uBlur + 1.).rgb * .3 + textureLod(uMirror, at + vec2(0., -.012), uBlur + 1.8).rgb * .2;
    outgoingLight += min(seen, vec3(6.)) * (.10 + .42 * pow(slope, 3.)) * (1. - .92 * gHole) * uOn;
    outgoingLight *= 1. - smoothstep(60., 128., length(vTable.xz - vec2(0., -8.))); }
#include <opaque_fragment>`)
    }
    const g = new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), mesh = new T.Mesh(g, m); mesh.receiveShadow = true; return mesh
  }

  /** Moves the blades: real millimetres in, drawn metal out. */
  set(gap: number, width: number) {
    const n = this.now; if (n.gap === gap && n.width === width) return; n.gap = gap; n.width = width
    const g = (gap * ACROSS_SLITS) / 2, w = (width * ACROSS_SLITS) / 2; this.blades[0].position.x = -g - w; this.blades[1].position.x = g + w
    const e = g - w, c = Math.min(0.42, e * 0.6); this.middle.geometry.dispose(); this.middle.geometry = this.knife([[-e + c, 0], [e - c, 0], [e, -c], [e, -0.52], [-e, -0.52], [-e, -c]], SLIT_TALL + 1.2)
    ;this.gaps.forEach((s, i) => { s.position.x = i ? g : -g; s.scale.x = w * 2 }); this.loops.forEach((l, i) => { l.position.x = i ? g : -g }); this.thimble.rotation.x = gap * 40
    this.key.shadow.needsUpdate = true
  }
  slitAt(side: -1 | 1) { return (side * this.now.gap * ACROSS_SLITS) / 2 }
  /** Moving parts, 0 to 1: shutters over the left and right slit, detector in place, lid over its lamps. */
  pose(shut: readonly [number, number], meter: number, lid: number) {
    const n = this.now; if (n.shut[0] !== shut[0] || n.shut[1] !== shut[1] || n.meter !== meter || n.lid !== lid) this.key.shadow.needsUpdate = true
    n.shut = [...shut]; n.meter = meter; n.lid = lid
    this.vanes.forEach((v, i) => { const side = i ? 1 : -1; v.position.x = T.MathUtils.lerp(side * 6.5, this.slitAt(side as 1 | -1), shut[i]) })
    this.head.visible = meter > 0.002; this.head.position.set(0, BEAM + (1 - meter) * 26, 1.9); this.lid.position.set(0, T.MathUtils.lerp(10, 7.4, lid), 1.75); this.lid.rotation.x = (1 - lid) * -1.1
  }
  /** Light in the room: the source blinks, the slits catch some of it, the screen shines on the metal. */
  glow(tint: T.Color, marked: number, pulse: number, edge: number, screen: number, lamps: readonly [number, number], ways: readonly [T.Color, T.Color]) {
    this.pilot.color.copy(tint).multiplyScalar(0.1 + 7 * pulse); this.inSlits.color.copy(tint).multiplyScalar(edge); this.spill.color.copy(tint).lerp(this.both, marked); this.spill.intensity = screen
    this.lamps.forEach((l, i) => l.color.copy(ways[i]).multiplyScalar(0.035 + 5 * clamp(lamps[i])))
  }
  get shadow() { return this.key.shadow }
  dispose() { this.scene.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { for (const v of Object.values(m)) if (v instanceof T.Texture) v.dispose(); (m as T.Material).dispose() } } }); this.screen.uniforms.uEtched.value.dispose(); this.scene.environment?.dispose(); this.key.dispose() }
}
