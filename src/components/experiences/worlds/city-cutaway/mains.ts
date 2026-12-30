import * as T from 'three'
import type { DetailBands } from './detail'
import { build, group, PI, sign, texture } from './workshop'
import { mark, trace } from './flow'
import { mix, smooth } from './model'
import { ripples } from './ripples'
import { LIFT } from './levels'
import type { StepId } from './story'

/** From the top down in the order GB 50289 asks for: telecoms, power, gas,
 * drinking water, rain, sewage. Diameters are drawn about twice life size. */
export const depths = { fiber: 8.24, power: 7.52, gas: 6.82, water: 5.98 } as const
export const storm = { from: 2.62, to: 52.34, y1: 4.3, y2: 3.4, r: .89 } as const
export const sewer = { from: -41.4, to: 50, y1: 2.3, y2: 1.75, r: .58 } as const
const Z = 10, WESTERN = -41.6, EASTERN = 52.3

const flowing = `
  uniform float clock, still;
  uniform vec3 shallow, deep;
  ${ripples}
`
/** Water with its cut face flush with the knife, like set jelly. */
function jelly(shallow: number, deep: number) {
  const uniforms = {
    clock: { value: 0 }, still: { value: 0 }, size: { value: new T.Vector2(1, 1) },
    shallow: { value: new T.Color(shallow) }, deep: { value: new T.Color(deep) },
  }
  const front = new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, toneMapped: false,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec2 size;\nvarying vec2 st;\n' + flowing + `
      void main() {
        vec2 p = st * size;
        float run = p.x - clock * 3.4;
        float n = wetNoise(vec2(run * .8, p.y * 5.)) * .6 + wetNoise(vec2(run * 2.6, p.y * 13.)) * .4;
        float streak = smoothstep(.60, .86, n) * (1. - still);
        float up = st.y;
        vec3 c = mix(deep, shallow, .25 + .75 * up);
        c = mix(c, vec3(1.), .34 * streak);
        float brim = 1. - smoothstep(0., .07, (1. - st.y) * size.y);
        c = mix(c, vec3(.93, .985, 1.), brim * .85);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const top = new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, toneMapped: false,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec2 size;\nvarying vec2 st;\n' + flowing + `
      void main() {
        float run = st.x * size.x - clock * 3.4;
        float n = capillary(vec2(run * 1.2, st.y * 4.), clock * .6);
        vec3 c = mix(shallow, vec3(.95, .99, 1.), smoothstep(.42, .8, n) * .72);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }
    `,
  })
  return { uniforms, front, top }
}

/** A gravity pipe sliced along its axis: the far half of the barrel, the cut
 * edges of its wall, and whatever is running along the bottom. */
function openPipe(parent: T.Group, name: string, p: { from: number; to: number; y1: number; y2: number; r: number }, wall: number, lip: number, water: ReturnType<typeof jelly>) {
  const { from, to, y1, y2, r } = p
  const l = Math.hypot(to - from, y2 - y1)
  const tube = group(parent, name, [(from + to) / 2, (y1 + y2) / 2, Z])
  tube.rotation.z = Math.atan2(y2 - y1, to - from)
  const shell = new T.Mesh(new T.CylinderGeometry(r, r, l, 30, 1, true, PI / 2, PI),
    new T.MeshStandardMaterial({ color: wall, roughness: .9, side: T.DoubleSide, envMapIntensity: .5 }))
  shell.rotation.z = -PI / 2
  shell.receiveShadow = true
  tube.add(shell)
  build(tube, name + ' wall', c => {
    for (const s of [-1, 1]) c.box(0, s * (r + .055), .02, l, .15, .14, lip, 'wall')
    // One semicircular gasket, not ten pipes with an elbow at every join.
    const ring=new T.TorusGeometry(r-.012,.022,5,18,PI)
    ring.rotateZ(-PI/2)
    ring.rotateY(PI/2)
    const at=new T.Vector3(), facing=new T.Quaternion(), unit=new T.Vector3(1,1,1)
    for (let x = -l / 2 + 1.4; x < l / 2; x += 2.5) {
      c.put(ring,0x857d70,'wall',at.set(x,0,-.015),facing,unit)
      for (const s of [-1, 1]) c.box(x, s * (r + .055), .094, .035, .15, .012, 0x857d70, 'wall')
    }
  })
  const front = new T.Mesh(new T.PlaneGeometry(l, 1), water.front)
  const top = new T.Mesh(new T.PlaneGeometry(l, 1), water.top)
  top.rotation.x = -PI / 2
  tube.add(front, top)
  return (level: number) => {
    // level runs from 0 (dry) to 1 (full bore)
    const seen = level > .012
    front.visible = top.visible = seen
    if (!seen) return
    const h = mix(-r * .985, r * .985, level)
    front.scale.y = h + r
    front.position.set(0, (h - r) / 2, .004)
    const chord = Math.sqrt(Math.max(.0004, r * r - h * h))
    top.scale.y = chord
    top.position.set(0, h, -chord / 2)
    water.uniforms.size.value.set(l, h + r)
  }
}

/** One continuous elevation per bundle when the highlights on the
 * individual jackets are narrower than a pixel. The switch happens
 * before the three highlights and the gaps can beat against each other. */
function bundle(detail:DetailBands, parent:T.Group, y:number, power:boolean) {
  const span=EASTERN-WESTERN, pitch=power?.165:.13, r=power?.07:.082
  const map=texture(16,128,g=>{
    g.translate(0,64)
    g.scale(1,128/.65)
    for(const side of [-1,1,0]){
      const center=side*pitch
      const grad=g.createLinearGradient(0,center-r,0,center+r)
      const jacket=power?['#8e372a','#d75735','#c33720','#8b372b']:['#386745','#61a368','#427d4a','#314936']
      for(const [i,k] of [0,.32,.62,1].entries())grad.addColorStop(k,jacket[i])
      g.fillStyle=grad
      g.fillRect(0,center-r,16,r*2)
    }
  })
  map.wrapS=T.RepeatWrapping
  map.repeat.x=span*8/.65
  map.anisotropy=8
  detail.add(parent,'Cable jackets',r,{w:span,h:.65,at:[(WESTERN+EASTERN)/2,y,Z+(power?.147:.097)]},map,c=>{
    for(const i of [-1,0,1]){
      const z=Z+(power?.09:i?0:.07)
      const color=power?0xc93d28:[0x5cad6d,0x3c8a52,0x4f9f62][i+1]
      c.rod([WESTERN,y+i*pitch,z],[EASTERN,y+i*pitch,z],r,color,'paint',12)
    }
  })
}

export function buildMains(scene: T.Scene, surface: T.Group, detail: DetailBands) {
  const root = group(scene, 'Mains under the avenue')
  const mid = (WESTERN + EASTERN) / 2, span = EASTERN - WESTERN

  const fiber = group(root, 'Telecoms')
  build(fiber, 'Ducts and chamber', c => {
    for (let x = -39; x < 52; x += 6.1) c.box(x, depths.fiber, Z + .06, .16, .48, .26, 0xd9d4c9, 'wall')
    c.bend([[-26.81, depths.fiber, Z + .2], [-26.81, LIFT - .5, Z + .2], [-26.81, LIFT - .1, 8.4]], .07, 0x3c8a52)
  })

  const power = group(root, 'Power')
  build(power, 'Duct bank', c => {
    c.box(mid, depths.power, Z - .04, span, .66, .22, 0xcfcabd, 'wall')
    for (const s of [-1, 1]) c.box(mid, depths.power + s * .29, Z + .1, span, .09, .1, 0xdcd7cb, 'wall')
    for (const x of [-32.5, 7.5, 12.8, 27.5]) c.bend([[x, depths.power, Z + .22], [x, LIFT - .4, Z + .22], [x, LIFT - .05, x === 12.8 ? 9.2 : 7.2]], .075, 0xc93d28)
  })
  bundle(detail,fiber,depths.fiber,false)
  bundle(detail,power,depths.power,true)
  const cabinet = build(surface, 'Compact substation', c => {
    c.box(0, .1, 0, 3.6, .22, 1.7, 0xb9b4a8, 'wall')
    c.box(0, 1.2, 0, 3.4, 2, 1.45, 0x5d7f6d)
    c.box(0, 2.28, 0, 3.6, .14, 1.7, 0xdfddd4)
    for (const x of [-1.12, 0, 1.12]) {
      c.box(x, 1.18, .735, 1.02, 1.8, .03, 0x6d907d)
      for (let i = 0; i < 6; i++) c.box(x, .52 + i * .09, .757, .74, .03, .02, 0x3f5a4d)
      c.box(x + .36, 1.3, .765, .05, .22, .04, 0xd8dbd6, 'steel')
    }
  }, [12.825, .164, 8.1])
  sign(cabinet, [0, 1.9, .77], .86, .26, '变电 04', '#f0c63a', '#25281f')

  const gas = group(root, 'Gas')
  build(gas, 'Steel main', c => {
    c.rod([WESTERN, depths.gas, Z], [EASTERN, depths.gas, Z], .2, 0xe3ad1c, 'paint', 20)
    for (let x = -38; x < 52; x += 7.3) c.flange(x, depths.gas, Z, .2, 0xd4b768, false)
    c.valve(-20.4, depths.gas, Z, .2, 0xe3ad1c, 0xb2432b)
    c.valve(33.2, depths.gas, Z, .2, 0xe3ad1c, 0xb2432b)
  })

  const clean = group(root, 'Drinking water')
  build(clean, 'Ductile iron main', c => {
    c.rod([WESTERN, depths.water, Z], [EASTERN, depths.water, Z], .42, 0x2a78bd, 'paint', 28)
    for (let x = -37.4; x < 52; x += 5.6) c.flange(x, depths.water, Z, .42, 0x4b8ec6, Math.abs(x + 8) < 14)
    c.valve(-14.6, depths.water, Z, .4, 0x235f99, 0xc8452c)
    c.bend([[-8.05, depths.water, Z + .3], [-8.05, depths.water, Z + .62], [-8.05, LIFT - .52, Z + .62], [-8.05, LIFT - .52, 8.02], [-8.05, LIFT, 8.02]], .115, 0x3d8cce, 'paint', .24, 12)
    c.rod([-8.05, depths.water, Z + .36], [-8.05, depths.water, Z + .5], .2, 0x235f99)
  })
  const foul = group(root, 'Sanitary sewer')
  const brown = jelly(0xa37a4a, 0x6d4d2c)
  const grey = openPipe(foul, 'Sewer', sewer, 0xb59a7e, 0xd2bda2, brown)
  build(foul, 'Drain from the basin', c => {
    c.bend([[-7.3, LIFT, 8.02], [-7.3, LIFT - .72, 8.02], [-7.3, LIFT - .72, Z + .78], [-7.3, 2.78, Z + .78], [-7.3, 2.62, Z + .3]], .14, 0x8d6844, 'paint', .26, 12)
    for (const y of [3.6, 5, 7.9]) c.rod([-7.3, y, Z + .78], [-7.3, y + .1, Z + .78], .17, 0xc2ab8c)
  })

  const drain = group(root, 'Storm drain')
  const rainwater = jelly(0x5cc0de, 0x1f7fa9), column = jelly(0x5cc0de, 0x1f7fa9)
  const sewerLevel = openPipe(drain, 'Storm sewer', storm, 0xc3beb2, 0xe2ddd2, rainwater)
  const cx = storm.from, foot = storm.y1 - .62, head = LIFT - .99
  const back = new T.Mesh(new T.CylinderGeometry(.7, .7, head - foot, 26, 1, true, PI / 2, PI),
    new T.MeshStandardMaterial({ color: 0xc3beb2, roughness: .9, side: T.DoubleSide, envMapIntensity: .5 }))
  back.position.set(cx, (head + foot) / 2, Z)
  back.receiveShadow = true
  drain.add(back)
  build(drain, 'Catch basin and shaft', c => {
    for (const s of [-1, 1]) c.box(cx + s * .76, (head + storm.y1 + .95) / 2, Z + .02, .14, head - storm.y1 - .95, .14, 0xe2ddd2, 'wall')
    c.box(cx, 8.1, 9.33, 1.02, .8, .03, 0x3c3a36, 'black')
    for (let y = 5.4; y < 8.4; y += .5) c.bend([[cx - .18, y, 9.42], [cx - .18, y, 9.6], [cx + .18, y, 9.6], [cx + .18, y, 9.42]], .018, 0x6f7678, 'steel', .05, 6)
  })
  const pour = { clock: { value: 0 }, amount: { value: 0 }, tip: { value: foot } }
  const fall = new T.Mesh(new T.PlaneGeometry(1.1, 1, 1, 1), new T.ShaderMaterial({
    uniforms: pour, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide,
    vertexShader: 'varying vec2 st; void main(){ st = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 st;\nuniform float clock, amount;\n' + ripples + `
      void main() {
        float d = 1. - st.y;
        float x = (st.x - .5) * 2.;
        float w = mix(.86, .5, smoothstep(0., .3, d)) * (.35 + .65 * amount);
        float a = wetNoise(vec2(st.x * 9., st.y * 5. + clock * 4.6)), b = wetNoise(vec2(st.x * 23., st.y * 13. + clock * 8.4));
        float body = 1. - smoothstep(w - .22, w, abs(x) + .22 * (a - .5));
        float white = smoothstep(.45, .8, a * .6 + b * .5);
        gl_FragColor = vec4(mix(vec3(.10,.46,.62), vec3(.93,.985,1.), .22 + .78 * white), body * (.62 + .3 * white) * smoothstep(0., .12, amount));
        #include <colorspace_fragment>
      }
    `,
  }))
  drain.add(fall)
  const standing = new T.Mesh(new T.PlaneGeometry(1.36, 1), column.front)
  drain.add(standing)

  mark(clean, 'tap'); mark(foul, 'tap'); mark(drain, 'storm'); mark(power, 'lamp'); mark(cabinet, 'lamp'); mark(fiber, 'slice'); mark(gas, 'slice')
  const supply = trace(clean, 'Water to the spout', [[-41, depths.water, Z + .02], [-8.05, depths.water, Z + .02], [-8.05, depths.water, Z + .62], [-8.05, LIFT - .52, Z + .62], [-8.05, LIFT - .52, 8.02], [-8.05, LIFT + .1, 8.02]], .16, 0x7fd0ff, ['tap'], 3.2)
  const around = trace(clean, 'Mains pressure', [[-41, depths.water, Z + .03], [52, depths.water, Z + .03]], .43, 0x9fdcff, ['tap'], 3.2)
  const spent = trace(foul, 'Wastewater', [[-7.3, LIFT, 8.02], [-7.3, LIFT - .72, 8.02], [-7.3, LIFT - .72, Z + .78], [-7.3, 2.7, Z + .78]], .165, 0xe8b87c, ['tap'], 2.6)
  const current = [-1, 0, 1].map(i => trace(power, 'Current', [[52.2, depths.power + i * .165, Z + .09], [WESTERN, depths.power + i * .165, Z + .09]], .085, 0xffc23a, ['lamp', 'metro'], 11 + i))
  const lead = trace(power, 'Lamp lead', [[7.5, depths.power, Z + .22], [7.5, LIFT - .4, Z + .22], [7.5, LIFT - .05, 7.2]], .09, 0xffc23a, ['lamp'], 9)
  let last = 0, run = 0
  return {
    fiber, power, gas, clean, foul, drain, cabinet,
    update(t: number, stage: StepId, tap: number, flow: number, fill: number, backed: number, live: number, rush: number) {
      const dt = Math.max(0, Math.min(.2, t - last))
      last = t
      const pace = Math.min(1, Math.sqrt(Math.max(0, flow)) * 1.3)
      run += dt * pace
      rainwater.uniforms.clock.value = run
      rainwater.uniforms.still.value = 1 - smooth(0, .25, pace)
      brown.uniforms.clock.value = t * .5
      grey(.36 + .16 * tap)
      // The sewer drains into the wet well, so it cannot stand lower than it.
      sewerLevel(Math.max(.36 * pace, smooth(.42, .9, fill) * .985))
      pour.clock.value = t
      pour.amount.value = Math.min(1, flow * 1.5)
      const surfaceAt = mix(foot, head + .02, backed)
      fall.visible = flow > .004 && backed < .97
      const reach = Math.max(surfaceAt, storm.y1 - .5)
      fall.scale.y = Math.max(.01, head - .1 - reach)
      fall.position.set(cx, (head - .1 + reach) / 2, Z - .18)
      standing.visible = backed > .02
      standing.scale.y = Math.max(.01, surfaceAt - foot)
      standing.position.set(cx, (surfaceAt + foot) / 2, Z - .02)
      column.uniforms.size.value.set(1.36, surfaceAt - foot)
      column.uniforms.still.value = 1
      column.uniforms.clock.value = t * .1
      supply(t, stage, tap)
      around(t, stage, tap * .55)
      spent(t, stage, tap)
      for (const c of current) c(t * (stage === 'metro' ? 1 + rush : 1), stage, live * (stage === 'metro' ? .35 + .65 * rush : 1))
      lead(t, stage, live)
    },
  }
}
