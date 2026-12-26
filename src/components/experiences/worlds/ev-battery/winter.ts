/** Procedural close evergreens, hillside cabins and fine snow caught in the headlamps. */
import * as T from 'three'
import { dice, LIGHT, lightUniforms, NOISE, Pile, solidMaterial, tube } from './light'

type Terrain = (x: number, z: number) => number
type Point = [number, number, number]

/** Narrow clusters of hanging twigs. Each branch bends instead of forming a stack of cones. */
function boughs(seed: number, light: boolean) {
  const random = dice(seed), levels = light ? 14 : 19
  const xyz: number[] = [], tips: number[] = []
  for (let layer = 0; layer < levels; layer++) {
    const h = layer / levels, y = .12 + h * .87
    const radius = .218 * (1 - h) ** .88 + .009
    const branches = 7 + Math.floor(random() * 5)
    const offset = random() * Math.PI
    for (let k = 0; k < branches; k++) {
      const a = offset + (k + random() * .46) * 2 * Math.PI / branches
      const c = Math.cos(a), s = Math.sin(a)
      const wide = radius * (.65 + random() * .48)
      const drop = .021 + wide * (.19 + random() * .33)
      const start = y + random() * .037
      const point = (t: number, side: number, lift: number): Point => [
        wide * (c * t - s * side),
        start + drop * (lift - t ** .73) + .008 * Math.sin(t * 5),
        wide * (s * t + c * side),
      ]
      const count = light ? 3 : 4
      for (let j = 0; j < count; j++) {
        const t = j / count, reach = (j + 1) / count
        for (const side of [-1, 1]) {
          const spread = (.18 + random() * .18) * (1 - .64 * t)
          const inner = point(t, 0, .11)
          const outer = point(reach + random() * .13, side * spread, -.24 - random() * .27)
          const next = point(reach + .16, 0, .04)
          xyz.push(...inner, ...outer, ...next)
          tips.push(.03, 1, .33)
        }
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('tip', new T.Float32BufferAttribute(tips, 1))
  geometry.computeVertexNormals()
  return geometry
}

const needles = () => new T.ShaderMaterial({
  uniforms: lightUniforms(),
  side: T.DoubleSide,
  vertexShader: /* glsl */`
    attribute float tip;
    varying vec3 vPos, vN;
    varying float vTip, vHeight;
    void main() {
      vTip = tip;
      vHeight = position.y;
      vN = normalize(mat3(instanceMatrix) * normal);
      vec4 p = instanceMatrix * vec4(position,1.);
      vPos = p.xyz;
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `,
  fragmentShader: /* glsl */`${NOISE}${LIGHT}
    varying vec3 vPos, vN;
    varying float vTip, vHeight;
    void main() {
      vec3 n = normalize(vN.y < 0. ? -vN : vN);
      vec2 p = vPos.xz * 4.9 + vPos.y * vec2(4.,2.3);
      float tuft = soft(p) * .65 + soft(p * 2.4) * .35;
      if (vTip > .42 + tuft * .78) discard;
      float snow = uSnow * smoothstep(.23,.67,tuft + .46*n.y - .68*vTip);
      vec3 spruce = mix(vec3(.012,.023,.019), vec3(.026,.056,.048), tuft);
      vec3 tint = mix(spruce, vec3(.58,.69,.78), snow);
      vec3 light = vec3(.084,.14,.23) + moonColour() * max(.0,dot(n,MOON));
      float occlusion = (.31 + .61 * smoothstep(.0,.83,vHeight)) * (1. - vTip*.46);
      gl_FragColor = vec4(fogged(tint * light * occlusion, vPos), 1.);
    }
  `,
})

export function woodland(scene: T.Scene, terrain: Terrain, light: boolean) {
  const random = dice(4871), count = light ? 28 : 48, trunks = new Pile()
  const tree = new T.Object3D()
  for (let seed = 0; seed < 2; seed++) {
    const forest = new T.InstancedMesh(boughs(827 + seed, light), needles(), count)
    let i = 0
    for (let j = 0; j < count * 4 && i < count; j++) {
      const z = 13 + random() ** .79 * 38
      const x = (random() * 2 - 1) * 56
      // Keep a sightline to the cabin porches.
      if (z > 0 && x < -3 && x > -1.08 * z && x < -.33 * z) continue
      const y = terrain(x,z) - .19, h = 3.5 + random() * 5.6
      tree.position.set(x,y,z)
      tree.scale.set(h,h * (.87 + random() * .31),h)
      tree.rotation.set((random() - .5) * .074,random() * 6.28,(random() - .5) * .068)
      tree.updateMatrix()
      forest.setMatrixAt(i++,tree.matrix)
      trunks.add(new T.CylinderGeometry(.035,.102,h*.81,6),'#423933',{rough:.95},[x,y+.38*h,z])
    }
    forest.count = i
    forest.frustumCulled = false
    scene.add(forest)
  }
  scene.add(new T.Mesh(trunks.geometry(),solidMaterial()))
}

const CABINS = [
  [-37,58,.98,.04], [-27,66,.77,-.72], [-58,72,1.1,.11],
  [26,74,1,.4], [40,66,.9,.24], [37,-26,.97,-.42],
]

export function village(scene: T.Scene, terrain: Terrain) {
  const homes = new Pile()
  for (const [x,z,s,angle] of CABINS) {
    const y = terrain(x,z) - .09
    const transform = new T.Matrix4().makeRotationY(angle).setPosition(x,y,z).multiply(new T.Matrix4().makeScale(s,s,s))
    const put = (shape: T.BufferGeometry, colour: string, location: Point, glow = 0) =>
      homes.add(shape,colour,{ rough: .83, glow },transform.clone().multiply(new T.Matrix4().makeTranslation(...location)))
    const beam = (size: Point, at: Point, colour = '#52342a') => put(new T.BoxGeometry(...size),colour,at)
    beam([6,3.04,4.1],[0,1.17,0],'#754532')
    for (let n = 0; n < 12; n++) beam([6.06,.03,4.15],[0,.21+n*.205,0],'#392620')
    const gable = new T.Shape()
    gable.moveTo(-3,2.64)
    gable.lineTo(0,4.62)
    gable.lineTo(3,2.64)
    gable.closePath()
    put(new T.ExtrudeGeometry(gable,{ depth:4.1, bevelEnabled:false }),'#673d2c',[0,0,-2.05])
    for (const side of [-1,1]) {
      const roof = (h:number) => new T.BoxGeometry(4.27,h,5.44).rotateZ(-side * .584)
      put(roof(.2),'#493835',[side*1.72,3.54,0])
      put(roof(.136),'#76828c',[side*1.72,3.69,0])
      beam([.101,2.57,.1],[side*2.76,1.17,-2.457])
    }
    beam([6.28,.23,1.1],[0,.17,-2.39],'#6c523e')
    beam([.64,2.8,.76],[-1.37,3.8,.86],'#64463d')
    beam([.81,.15,.94],[-1.37,5.19,.86],'#807a7c')
    beam([.96,2.18,.13],[.35,1.21,-2.114])
    const windowAt = (x0: number, y0:number, w:number, h:number) => {
      beam([w+.16,h+.16,.129],[x0,y0,-2.095],'#241919')
      put(new T.PlaneGeometry(w,h).rotateY(Math.PI),'#ff963b',[x0,y0,-2.184],4.25)
      beam([w,.061,.04],[x0,y0,-2.209])
      beam([.052,h,.04],[x0,y0,-2.21])
      beam([w+.24,.071,.25],[x0,y0-h/2-.06,-2.114],'#c1cbcf')
    }
    windowAt(-1.65,1.49,x === -37 ? 1.49 : 1.03,1.12)
    if (x !== -58) windowAt(1.81,1.49,1.01,1.12)
    if (x !== -27) windowAt(0,3.39,.74,.74)
    for (const dz of [-1.11,1.11]) {
      put(new T.PlaneGeometry(.91,1.08).rotateY(Math.PI/2),'#ff8839',[3.05,1.37,dz],2.3)
      beam([.035,.06,1.01],[3.08,1.37,dz])
      beam([.035,1.07,.06],[3.08,1.37,dz])
    }
    put(new T.SphereGeometry(.087,8,5),'#ff9847',[.35,2.4,-2.26],8)
  }
  for (let k = -6; k <= 6; k++) {
    const x = k * 23 + 2, z = 42, y = terrain(x,z)
    homes.add(new T.CylinderGeometry(.062,.084,6,6),'#2a2624',{ rough:.91 },[x,y+2.91,z])
    homes.add(new T.BoxGeometry(.072,.087,1.4),'#2a2624',{ rough:.91 },[x,y+5.4,z])
    const next = terrain(x+22,z)
    const path = [0,.25,.5,.75,1].map((t):Point=>[x+22*t,y+5.54+(next-y)*t-.59*(1-(2*t-1)**2),z-.61])
    homes.add(tube(path,.013,10,3),'#1c1c20',{ rough:.92 })
  }
  scene.add(new T.Mesh(homes.geometry(),solidMaterial(`
    if (vNormal2.y > .35 && glow < .1) tint = mix(tint,vec3(.78,.84,.94),uSnow);
  `)))
}

/** Soft-edged light scattered by ice and fog. Each cone starts at its own LED module. */
export function mist(scene:T.Scene) {
  const material = new T.ShaderMaterial({
    uniforms: lightUniforms(),
    vertexShader: /* glsl */`
      varying vec3 vP;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.);
        vP = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: /* glsl */`${NOISE}${LIGHT}
      varying vec3 vP;
      void main() {
        vec3 ray = normalize(vP - uEye);
        float signZ = vP.z < 0. ? -1. : 1.;
        vec3 d = vP - vec3(2.2,.643,.696*signZ);
        float reach = max(.001,d.x);
        float m = length(vec2(d.y + .096 * reach,d.z*.61)) / (.058 + reach*.21);
        float haze = .67 + .33 * soft(d.xz * vec2(.85,4.1) + uTime*.09);
        float intensity = (1. - smoothstep(.1,1.05,m)) * exp(-reach * .51) * haze;
        intensity *= smoothstep(.0,.1,d.x) * (1.-smoothstep(4.,6.,reach)) * uBeam;
        intensity *= (.026 + .093*uSnow) * (.4 + .6*abs(ray.x));
        gl_FragColor = vec4(vec3(.78,.89,1.) * intensity,0.);
      }
    `,
    transparent:true, depthWrite:false, side:T.DoubleSide,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor,
  })
  for (const sign of [-1,1]) {
    const beam = new T.Mesh(new T.PlaneGeometry(6,3),material)
    beam.position.set(5.2,.359,sign*.696)
    beam.renderOrder = 8
    scene.add(beam)
  }
}
