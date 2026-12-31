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

/** The side of the lead car is cut away. A moving saddle rests on a visible
 * spring, and an independent lap bar limits upward travel of the wooden thighs. */
export class Seat {
  group = new T.Group()
  private spring: Coil
  private pad: T.Mesh
  constructor(mat: T.Material) {
    const frame = new Batch(),
      pad = new Batch()
    const x = -0.096,
      z = 0.375
    frame.lathe(
      [x, 0.418, z],
      [0, 1, 0],
      [
        [0, 0.224],
        [0.021, 0.226],
        [0.039, 0.206],
        [0.043, 0],
      ],
      iron,
      32,
    )
    frame.rod([x, 0.442, z], [x, 0.455, z], 0.228, honey, 32)
    frame.rod([x, 0.444, z], [x, 0.697, z], 0.057, iron, 16)
    pad.rod([0, -0.313, 0], [0, 0.018, 0], 0.042, nickel, 14)
    pad.lathe(
      [0, 0, 0],
      [0, 1, 0],
      [
        [-0.019, 0],
        [-0.015, 0.205],
        [0.009, 0.233],
        [0.018, 0.21],
      ],
      brass,
      28,
    )
    pad.box([0, 0.026, 0], [0.566, 0.04, 0.559], oxblood, 0.016)
    pad.ball([0, 0.054, 0], [0.369, 0.077, 0.302], leather, 30, 14)
    pad.tube(
      Array.from({ length: 46 }, (_, i) => [0.361 * Math.cos((TAU * i) / 46), 0.065, 0.297 * Math.sin((TAU * i) / 46)] as Point),
      0.008,
      honey,
      6,
      true,
    )
    // Reclined back and a side handle behind the rider, with a leather safety pad.
    frame.beam([-0.49, 0.586, z], [-0.63, 1.694, z], 0.142, 0.556, leather, 0.058)
    for (const dir of [-1, 1]) {
      const side = z + dir * 0.277
      frame.tube(
        [
          [-0.45, 0.535, side],
          [-0.45, 0.74, side],
          [-0.565, 1.624, side],
          [-0.594, 1.681, side],
        ],
        0.023,
        brass,
        9,
      )
      frame.rod([-0.531, 0.675, side], [-0.528, 1.13, side], 0.027, nickel, 10)
      const arm: Point[] = [
        [0.557, 0.423, side],
        [0.557, 1.289, side],
        [0.522, 1.463, side],
        [0.411, 1.555, side],
        [0.242, 1.566, side],
      ]
      frame.tube(arm, 0.034, brass, 12)
      frame.rod([0.557, 0.488, side], [0.557, 0.894, side], 0.053, iron, 14, true)
      frame.rod([0.557, 0.507, side], [0.557, 0.548, side], 0.058, honey, 14)
      frame.rod([0.242, 1.568, side], [0.242, 1.568, side + dir * 0.03], 0.066, brass, 18, true)
      frame.rod([0.242, 1.568, side + dir * 0.027], [0.242, 1.568, side + dir * 0.04], 0.034, nickel, 8, true)
    }
    frame.rod([0.242, 1.568, z - 0.29], [0.242, 1.568, z + 0.29], 0.067, leather, 20, true)
    this.spring = new Coil(mat, 4.25, 0.173, 0.022, 0.455)
    this.spring.position.set(x, 0.467, z)
    this.pad = new T.Mesh(pad.build(), mat)
    this.pad.position.set(x, 0.98, z)
    this.group.add(new T.Mesh(frame.build(), mat), this.spring, this.pad)
  }
  set(weight: number, fall: number) {
    const h = 0.534 - 0.335 * clamp(weight / 3.5)
    this.spring.stretch(h)
    this.pad.position.y = 0.467 + h
    return this.pad.position.y + 0.125 + 0.175 * fall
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
      gl_FragColor=vec4(1.,.13+.721*exp(-d*7.),.018+.31*exp(-d*12.),opacity*a*(1.87*exp(-d*d*78.)+.59*exp(-d*5.6)));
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
      this.points.setXYZ(i * 2, ...onRail(rail, s, 1.45 - 3.83, 1.12))
      this.points.setXYZ(i * 2 + 1, ...onRail(rail, s, 1.45 + 3.83, 1.12))
    }
    this.points.needsUpdate = true
  }
}
