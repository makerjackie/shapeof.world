import * as T from 'three'
import { Batch, brass, finish, iron, nickel, oxblood, TAU, type Point } from './geometry'
import { clamp, type Motion, type Rail } from './model'
import { onRail } from './track'

const honey = finish(0xffc352, 0.19, 0.71, 3),
  body = finish(0x8b3425, 0.31, 0.42),
  leather = finish(0x7c2d23, 0.51, 0.04, 2)
/** Change only the pitch of the helix, preserving the cross-section of the wire. */
class Coil extends T.Mesh {
  private wire: Float32Array
  private height = 0
  private samples = 144
  private sides = 10
  constructor(
    mat: T.Material,
    turns: number,
    r: number,
    thickness: number,
    private rest: number,
  ) {
    const b = new Batch()
    const path = Array.from({ length: 145 }, (_, i) => {
      const a = (TAU * turns * i) / 144
      return [Math.cos(a) * r, (rest * i) / 144, Math.sin(a) * r] as Point
    })
    b.tube(path, thickness, honey, 10)
    super(b.build(), mat)
    this.wire = new Float32Array(this.geometry.getAttribute('position').array)
    this.frustumCulled = false
  }
  stretch(h: number) {
    if (Math.abs(h - this.height) < 0.0005) return
    const pos = this.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.wire[i * 3 + 1] + (Math.floor(i / this.sides) * (h - this.rest)) / this.samples)
    pos.needsUpdate = true
    this.height = h
  }
}

/** Identical scales sit behind the passing track. */
export class Spring {
  group = new T.Group()
  private coil: Coil
  private lid: T.Mesh
  constructor(mat: T.Material) {
    const fixed = new Batch(),
      plunger = new Batch()
    fixed.lathe(
      [0, 0, 0],
      [0, 1, 0],
      [
        [0, 1.32],
        [0.33, 1.31],
        [0.66, 0.78],
        [0.92, 0.58],
        [1.01, 0.46],
        [9.85, 0.4],
        [10.15, 1.01],
        [10.41, 1.79],
      ],
      body,
      32,
    )
    for (const h of [0.89, 2.1, 9.4]) fixed.rod([0, h, 0], [0, h + 0.15, 0], h < 2 ? 0.62 : 0.52, brass, 24)
    fixed.lathe(
      [0, 10.35, 0],
      [0, 1, 0],
      [
        [-0.17, 1.67],
        [0.08, 1.91],
        [0.22, 1.94],
        [0.36, 1.81],
        [0.4, 0],
      ],
      iron,
      36,
    )
    fixed.rod([0, 10.48, 0], [0, 10.615, 0], 1.96, brass, 36)
    fixed.rod([0, 10.7, 0], [0, 12.11, 0], 0.345, iron, 20)
    for (const s of [-1, 1]) {
      fixed.rod([0.34 * s, 7.84, 0], [1.46 * s, 10.21, 0], 0.138, body, 10)
      fixed.rod([0, 0.41, -0.28], [1.22 * s, 0.41, -0.28], 0.189, iron, 10)
    }
    fixed.rod([0, 7.91, 0], [0, 8.11, 0], 0.525, brass, 24)
    plunger.lathe(
      [0, 0, 0],
      [0, 1, 0],
      [
        [-0.07, 0],
        [0, 1.575],
        [0.098, 1.911],
        [0.268, 1.93],
        [0.43, 1.755],
        [0.47, 0.4],
      ],
      brass,
      38,
    )
    plunger.lathe(
      [0, 0, 0],
      [0, 1, 0],
      [
        [0.38, 1.79],
        [0.5, 1.92],
        [0.751, 1.86],
        [0.9, 1.6],
        [0.976, 1.13],
        [0.978, 0],
      ],
      leather,
      38,
    )
    plunger.rod([0, 0.476, 0], [0, 0.544, 0], 1.933, honey, 38)
    this.coil = new Coil(mat, 4.25, 1.213, 0.216, 5)
    this.lid = new T.Mesh(plunger.build(), mat)
    this.group.add(new T.Mesh(fixed.build(), mat), this.coil, this.lid)
    this.group.position.set(0, 0, -5.82)
    this.group.scale.set(1.08, 1, 1.08)
    this.coil.position.y = 10.74
    this.group.traverse((o) => o.layers.set(1))
  }
  set(g: number) {
    const h = 8.84 - 6.91 * clamp(g / 6.63)
    this.coil.stretch(h)
    this.lid.position.y = 10.74 + h
  }
}

/** A visible test weight between an inverted cushion and a lap bar.
 * This is a magnified analogy, not a second vehicle or the car's suspension. */
export class Seat {
  group = new T.Group()
  private spring: Coil
  private pad: T.Mesh
  private ball: T.Mesh
  private z = 1.49
  constructor(mat: T.Material) {
    const frame = new Batch(),
      cushion = new Batch(),
      bob = new Batch()
    const z = this.z
    for (const side of [-1, 1]) {
      const x = side * 0.852
      frame.rod([x, -0.851, 0.69], [x, -0.851, z], 0.119, iron, 12)
      frame.lathe(
        [x, -0.851, z],
        [0, 0, 1],
        [
          [-0.04, 0.161],
          [0.108, 0.163],
          [0.14, 0.126],
          [0.14, 0.02],
        ],
        brass,
        24,
      )
      frame.rod([x, -0.851, z + 0.124], [x, -0.851, z + 0.154], 0.074, nickel, 6, true)
      const bend: Point[] = Array.from({ length: 10 }, (_, i) => [
        side * (0.652 + 0.2 * Math.cos((i * TAU) / 36)),
        -3.48 - 0.2 * Math.sin((i * TAU) / 36),
        z,
      ])
      frame.tube([[x, -0.85, z], ...bend, [0, -3.68, z]], 0.072, brass, 14)
      frame.rod([x, -1.39, z], [x, -1.15, z], 0.094, iron, 16)
      for (const h of [-1.38, -1.185, -3.26]) frame.rod([x, h, z], [x, h - 0.043, z], 0.097, nickel, 14)
      frame.lathe(
        [x, -2.53, z],
        [0, 1, 0],
        [
          [-0.45, 0.075],
          [-0.42, 0.088],
          [0.42, 0.088],
          [0.45, 0.075],
        ],
        leather,
        18,
      )
    }
    frame.rod([-0.822, -0.883, z], [0.822, -0.883, z], 0.103, iron, 14)
    frame.rod([-0.663, -3.68, z], [0.663, -3.68, z], 0.145, leather, 20, true)
    for (const x of [-0.63, 0.63]) frame.rod([x - 0.034, -3.68, z], [x + 0.034, -3.68, z], 0.149, brass, 14)
    cushion.lathe(
      [0, 0, 0],
      [0, -1, 0],
      [
        [0, 0],
        [0, 0.496],
        [0.05, 0.581],
        [0.107, 0.573],
        [0.147, 0.48],
        [0.147, 0],
      ],
      oxblood,
      40,
    )
    cushion.rod([0, -0.03, 0], [0, -0.08, 0], 0.589, nickel, 36)
    bob.ball([0, 0, 0], [0.512, 0.512, 0.512], finish(0xffba3d, 0.132, 0.752, 3), 64, 42)
    for (const y of [-0.199, -0.169]) {
      const r = Math.sqrt(0.512 ** 2 - y * y) + 0.004
      bob.lathe(
        [0, y, 0],
        [0, 1, 0],
        [
          [-0.006, r],
          [0.006, r + 0.006],
        ],
        oxblood,
        52,
      )
    }
    this.ball = new T.Mesh(bob.build(), mat)
    this.pad = new T.Mesh(cushion.build(), mat)
    this.spring = new Coil(mat, 3.5, 0.344, 0.04, -0.745)
    this.spring.position.set(0, -0.962, z)
    this.group.add(new T.Mesh(frame.build(), mat), this.ball, this.pad, this.spring)
    // The moving parts of the magnified gauge sit in front of the car. They can
    // receive light without casting an oversized shadow back onto the real ride.
    for (const part of [this.ball, this.pad, this.spring]) part.layers.set(1)
  }
  set(weight: number, fall: number) {
    const h = 0.964 - 0.669 * clamp(weight / 1.37)
    this.spring.stretch(-h)
    this.pad.position.set(0, -0.962 - h, this.z)
    this.ball.position.set(0, -1.622 - h - fall * 0.437, this.z)
  }
}

/** A streak on the real path behind the last car. The distance represented is 0.8 seconds of speed. */
export class Streak {
  private points = new T.BufferAttribute(new Float32Array(3 * 2 * 52), 3)
  material = new T.ShaderMaterial({
    uniforms: { opacity: { value: 1 } },
    vertexShader: `varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st; uniform float opacity; void main(){
      float d=abs(st.y-.5);
      float a=pow(1.-st.x,.542);
      gl_FragColor=vec4(1.,.29+.678*exp(-d*9.),.06+.76*exp(-d*10.),opacity*a*(1.71*exp(-d*d*135.)+.56*exp(-d*6.)));
    }`,
    depthWrite: false,
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
  })
  mesh: T.Mesh
  constructor() {
    const geo = new T.BufferGeometry(),
      idx: number[] = [],
      uv: number[] = []
    for (let i = 0; i < 52; i++) {
      const j = i * 2
      if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
      uv.push(i / 51, 0, i / 51, 1)
    }
    geo.setIndex(idx)
    geo.setAttribute('position', this.points)
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    this.mesh = new T.Mesh(geo, this.material)
    this.mesh.frustumCulled = false
    this.mesh.layers.set(1)
  }
  set(rail: Rail, m: Motion) {
    this.material.uniforms.opacity.value = clamp(Math.abs(m.v) / 9)
    for (let i = 0; i < 52; i++) {
      const s = m.s - Math.sign(m.v) * 4.32 - ((m.v * i) / 51) * 0.8
      this.points.setXYZ(i * 2, ...onRail(rail, s, 1.2 - 2.81, 1.12))
      this.points.setXYZ(i * 2 + 1, ...onRail(rail, s, 1.2 + 2.81, 1.12))
    }
    this.points.needsUpdate = true
  }
}
