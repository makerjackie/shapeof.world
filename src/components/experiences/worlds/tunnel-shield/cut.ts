import * as T from 'three'
import { randomSequence } from './load'
import { passed, screwFrom, screwTo, shield, TABLE_X } from './model'

export const TURN = -0.6

/** The back of the soil section follows the open half of the tunnel. */
export function section(height: number) {
  const geo = new T.PlaneGeometry(74, 1, 188, 88)
  const p = geo.getAttribute('position')
  const rand = randomSequence(92)
  for (let i = 0; i < p.count; i++) {
    // Stretch only the distant margins. In a wide, low viewport the
    // receding wall otherwise ends before the left edge of the screen.
    const u = p.getX(i) - 6
    const x = u - 0.113 * Math.max(0, -u - 25) ** 2
    const y = height - 0.263 - (0.5 - p.getY(i)) * (height + 13)
    const barrel = Math.sqrt(Math.max(0, (shield.diameter * 0.5) ** 2 - y * y))
    const wall = T.MathUtils.clamp(x * Math.tan(-TURN) - barrel * 1.337, -20, 0.95)
    const t = T.MathUtils.smoothstep(y, 3.22, height - 0.278)
    const stone = (rand() - 0.5) * 0.074
    p.setXYZ(i, x, y + stone * (1 - t), T.MathUtils.lerp(wall, 0.89, t) + stone)
  }
  geo.computeVertexNormals()
  return geo
}

const glowGeometry = () => new T.PlaneGeometry(1, 1)
const glowShader = `
uniform float displaced;
varying vec2 v;
void main(){
  v=uv;
  vec4 world=modelMatrix*vec4(0.,0.,0.,1.);
  #ifdef STEAM
    world.y-=displaced*${passed(TABLE_X).toFixed(6)};
  #endif
  vec4 p=viewMatrix*world;
  vec2 d=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
  gl_Position=projectionMatrix*(p+vec4(position.xy*d,0.,0.));
}
`
export function lamps(shaft = false) {
  const group = new T.Group()
  const shape = glowGeometry()
  const effect = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: glowShader,
    fragmentShader: `
      varying vec2 v;
      void main(){
        vec2 p=v-.5;
        float h=exp(-24.*dot(p,p))*.29+exp(-82.*dot(p,p*vec2(1.,27.)))*.49;
        gl_FragColor=vec4(1.,.72,.36,h);
      }`,
  })
  const sources = shaft
    ? [
        [1.55, -1.372, 3.86],
        [1.55, -1.372, -3.86],
      ]
    : [
        [-7.64, 2.15, 1.52],
        [-4.49, 2.055, 1.705],
        [-2.04, 1.98, 2.23],
        [-2.236, -2.105, 2.185],
        [-10.362, 1.63, 1.41],
        [-13.758, 1.63, 1.41],
      ]
  for (const [x, y, z] of sources) {
    const light = new T.Mesh(shape, effect)
    light.position.set(x, y, z)
    light.scale.set(shaft ? 4.72 : 2.61, shaft ? 3.46 : 1.56, 1)
    group.add(light)
  }
  return group
}

export function steam(uniforms: Record<string, T.IUniform>) {
  const group = new T.Group()
  const shape = glowGeometry(),
    material = new T.ShaderMaterial({
      uniforms,
      defines: { STEAM: 1 },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: glowShader,
      fragmentShader: `
      varying vec2 v;
      uniform sampler2D grain;
      uniform float seconds;
      void main(){
        float y=v.y;
        vec2 p=v*vec2(.47,.32)-vec2(.005,.041)*seconds;
        float wobble=texture2D(grain,p*.78).g-.5;
        float curl=texture2D(grain,p+wobble*.113).g;
        float d=(v.x-.5+y*.107+.253*wobble)/(.285+.217*y);
        float fade=exp(-d*d*3.2)*smoothstep(0.,.11,y)*(1.-smoothstep(.22,.937,y));
        gl_FragColor=vec4(1.,.947,.87,fade*smoothstep(.292,.816,curl)*.14);
      }`,
    })
  for (const [x, y, z, w, h] of [
    [0, 0.153, 0.006, 0.14, 0.201],
    [-0.015, 0.167, -0.054, 0.124, 0.211],
    [-0.44, 0.405, -0.17, 0.253, 0.419],
    [-2.094, 1.065, -1.6, 0.488, 1.279],
    [-1.313, 1.078, -1.569, 0.518, 1.363],
  ]) {
    const puff = new T.Mesh(shape, material)
    puff.position.set(x, y, z)
    puff.scale.set(w, h, 1)
    group.add(puff)
  }
  return group
}

export function clodGeometry(color: number[], detail = 0) {
  const geo = new T.IcosahedronGeometry(1, detail)
  const count = geo.attributes.position.count
  const coat = new Uint8Array(count * 4)
  for (let i = 0; i < count; i++) coat.set(color, i * 4)
  geo.setAttribute('finish', new T.BufferAttribute(coat, 4, true))
  geo.setAttribute('kind', new T.BufferAttribute(new Uint8Array(count).fill(5), 1))
  return geo
}

/** Spoil remaining on the cradle and around the lip of the opening. */
export function rubble(material: T.Material) {
  const rng = randomSequence(7078)
  const mesh = new T.InstancedMesh(clodGeometry([115, 76, 50, 206]), material, 1450)
  const pose = new T.Object3D()
  for (let i = 0; i < mesh.count; i++) {
    const a = rng(),
      b = rng(),
      c = rng(),
      d = rng()
    let r = 0.029 + 0.253 * c ** 3
    if (i < 1020) {
      const z = (a - 0.5) * 6.5
      const x = -0.23 + b ** 1.7 * 3.366
      const hump = 1.33 * Math.exp(-0.81 * (x + 0.16) ** 2) * (0.8 + 0.2 * Math.cos(z * 3))
      const y = -4.02 + hump * d ** 0.84
      pose.position.set(x, y + r * 0.46, z)
      r *= 1.18 - x * 0.2
    } else {
      const angle = 1.632 + a * 3.262
      const radius = 3.268 + b * 0.27
      pose.position.set(-0.371 + r * 0.35, Math.cos(angle) * radius, Math.sin(angle) * radius)
      r *= 0.93
    }
    pose.scale.set(1.67 * r, 0.872 * r, r)
    pose.rotation.set(d * 6.28, rng() * 6.28, b * 0.71)
    pose.updateMatrix()
    mesh.setMatrixAt(i, pose.matrix)
  }
  return mesh
}

const run = screwTo[0] - screwFrom[0],
  rise = screwFrom[1] - screwTo[1]
const tubeLength = Math.hypot(run, rise)

export class Spoil {
  mesh: T.InstancedMesh
  private pose = new T.Object3D()
  private seed: number[][]
  constructor(material: T.Material) {
    const rnd = randomSequence(741)
    this.seed = Array.from({ length: 882 }, () => Array.from({ length: 6 }, rnd))
    this.mesh = new T.InstancedMesh(clodGeometry([131, 79, 45, 225]), material, this.seed.length)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  }
  at(t: number, setting: number, inspection = 0) {
    const move = this.pose,
      drop = Math.max(0, setting)
    for (let i = 0; i < this.seed.length; i++) {
      const [a, b, c, d, e, f] = this.seed[i]
      let size = 0.027 + 0.105 * f * f
      if (i < 230) {
        // The exposed edge is a section through the filled chamber.
        const x = -0.565 - 0.966 * c,
          y = (a - 0.5) * 4.28
        const z = Math.sqrt(3.09 ** 2 - y * y)
        move.position.set(x, y, z - 0.02 + 0.043 * Math.sin(t * 1.6 + a * 314) - setting * 0.066)
      } else if (i < 392) {
        // Fine slips move down and into the face when pressure drops.
        const u = (b + t * (0.44 + 0.21 * e)) % 1
        const y = 2.824 - 4.85 * u * u
        const z = Math.sqrt(3.242 ** 2 - y * y)
        const slip = Math.sin(Math.PI * u)
        move.position.set(0.495 + 0.557 * c - u * u * 1.291, y, -z * (0.677 + 0.34 * a))
        size *= (0.073 + 0.78 * drop) * slip
      } else if (i < 481) {
        // Clods landing on the belt below the screw outlet.
        const s = (t * 0.124 + b) % 1
        move.position.set(-9.68 - 10.697 * s, 0.578 + 0.124 * a, 0.15 + 0.574 * (c - 0.5))
        size *= 0.934
      } else if (i < 647) {
        // The plug travels one pitch per revolution, mostly behind the cut.
        const s = (b + (t * shield.screwRpm) / (60 * shield.flights)) % 1
        const y = (a - 0.5) * 0.526
        move.position.set(
          screwTo[0] - run * s + (y * rise) / tubeLength,
          screwTo[1] + rise * s + (y * run) / tubeLength,
          screwTo[2] + 0.145 * c + 0.032 * inspection,
        )
        size *= 0.716 + 0.346 * inspection
      } else {
        // Mud seen in the openings, just behind the moving tools.
        const theta = b * Math.PI * 2,
          r = 1.13 + 1.716 * c
        move.position.set(
          -0.412 + 0.078 * Math.sin(t * 1.84 + a * 34) - setting * 0.061,
          Math.cos(theta) * r,
          Math.sin(theta) * r,
        )
        size *= 1.38
      }
      move.scale.set(size * 1.36, size * (1 + 0.319 * d), size)
      move.rotation.set(a * 6.28, d * 6.28, e * 6.28)
      move.updateMatrix()
      this.mesh.setMatrixAt(i, move.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
