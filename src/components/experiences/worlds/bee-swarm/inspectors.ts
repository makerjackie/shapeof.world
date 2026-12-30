import * as T from 'three'
import { type Bee, spriteBase, sprites } from './cluster'
import { entrance, type Frame } from './layout'
import { PI, random, smooth, type Point } from './model'

function perches() {
  const bees: Bee[] = [],
    rng = random(409)
  for (let i = 0; i < 35; i++) {
    const a = i * PI * (3 - Math.sqrt(5))
    const ring = i % 5 === 1 ? 0.55 : 1.004 + 0.358 * (i / 35) + 0.087 * Math.sin(a * 2.73)
    bees.push({
      x: Math.sin(a) * 0.081 * ring,
      y: Math.cos(a) * 0.099 * ring,
      z: rng() - 0.5,
      turn: Math.atan2(Math.sin(a), -Math.cos(a)) + (rng() - 0.5) * 2.14,
      size: 0.82 + 0.28 * rng(),
      tile: Math.floor(rng() * 2) + 4 * (i % 3),
      seed: rng(),
      shade: ring < 0.8 ? 0.74 : 1.14,
      rim: 0,
      layer: i,
    })
  }
  return sprites(bees)
}
const vertex =
  spriteBase +
  /* glsl */ `
uniform vec3 centre;
uniform float occupied;
varying vec2 model;
varying float mark;
void main(){
  float phase=look.y*23.44;
  float land=clamp(occupied-slot.y,0.,1.);
  float motion=time*(.94+look.y)+phase;
  vec2 foot=seat.xy;
  float angle=seat.w+.38*sin(motion*.79);
  foot+=.0064*vec2(cos(motion),sin(motion*.8));
  foot+=vec2(.028*seat.z,-.073)*(1.-land)*(1.-land);
  float size=.032*look.x*(1.+.71*(1.-land));
  vec2 d=foot+rotate2(angle)*position.xy*size;
  mark = look.y;
  tint=vec4(vec3(look.z),opacity*smoothstep(0.,.61,land));
  lift=land;
  model=position.xy;
  place(centre.xy+d*centre.z,land<.73?floor(slot.x*.25)*4.+3.:slot.x);
}
`

const fragment = /* glsl */ `
uniform sampler2D workers;
uniform vec3 paint;
varying vec2 model,coords;
varying vec4 tint;
varying float mark, lift;
void main(){
  vec4 tex=texture2D(workers,coords);
  vec3 rgb=tex.rgb*tint.rgb*vec3(1.13,1.025,.94);
  vec2 q=model+vec2(.032*(mark-.5),-.225);
  rgb=mix(rgb,paint,smoothstep(.056,.107,.177-length(q)));
  float opacity=smoothstep(.045,.896,tex.a);
  vec2 d=(model-vec2(.056,-.027))*vec2(2.55,1.34);
  float shade=(1.-smoothstep(.57,1.19,length(d)))*.75*lift;
  gl_FragColor=vec4(rgb*opacity,max(shade,opacity)*tint.a);
}
`
export class Inspectors {
  private u = {
    workers: { value: null as T.Texture | null },
    viewSize: { value: new T.Vector2() },
    centre: { value: new T.Vector3() },
    opacity: { value: 1 },
    time: { value: 0 },
    occupied: { value: 0 },
    paint: { value: new T.Vector3() },
  }
  readonly mesh = new T.Mesh(
    perches(),
    new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  constructor(workers: T.Texture) {
    this.u.workers.value = workers
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
  }
  set(
    f: Frame,
    pan: Point,
    time: number,
    opacity: number,
    blue: boolean,
    visits: { count: number; at: number }[],
    clock: number,
  ) {
    const { x, y, breadth } = entrance(f, pan)
    const u = this.u
    this.mesh.visible = opacity > 0.001
    u.centre.value.set(x - f.width / 2, f.height / 2 - y, breadth)
    u.viewSize.value.set(f.width, f.height)
    u.opacity.value = opacity
    u.time.value = time
    if (blue) u.paint.value.set(0.19, 0.799, 0.996)
    else u.paint.value.set(1, 0.215, 0.084)
    const next = visits.findIndex((item) => item.at > clock)
    if (next === -1) u.occupied.value = visits[visits.length - 1].count
    else {
      const previous = visits[next - 1]?.count ?? 0
      const { at, count } = visits[next]
      u.occupied.value = previous + (count - previous) * smooth(1 + (clock - at) / 0.117)
    }
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
