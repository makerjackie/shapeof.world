/** One cell taken out of the pack and cut open. The layers have their real thickness: about nineteen turns of a foil 79 cm long. */
import * as T from 'three'
import { Fill } from './stage'
import { dice, LIGHT, lightUniforms, NOISE, shared } from './light'
import { CELL, CORE_MM, TURN } from './model'

/** The two cut faces open round this direction, towards the viewer. */
export const FACE = -0.41
const R = CELL.canMm / 2, H = CELL.heightMm / 2, TOP = H - 3.4, num = (v: number) => v.toFixed(4)
const COMMON = /* glsl */`${NOISE}${LIGHT}
uniform float uOpen, uLift; varying vec3 vPos, vNormal2, vMm;
/** Colour of the winding at a radius (mm) and an angle: copper, graphite, separator, cathode, aluminium and back. Returns metal in w. */
vec4 winding(float r, float angle, float width) {
  float turn = (r - ${num(CORE_MM)}) / ${num(TURN / 1000)} - angle / 6.28318, um = fract(turn) * ${num(TURN)}, w = max(width * 1000., .6), k[8]; vec4 c = vec4(0.); float sum = 0.;
  vec4 cu = vec4(.95, .43, .2, .9), gr = vec4(.032, .034, .04, .25), se = vec4(.9, .9, .88, 0.), ca = vec4(.075, .085, .17, .1), al = vec4(.8, .82, .85, .9);
  k[0] = ${num(CELL.copper)}; k[1] = ${num(CELL.graphite)}; k[2] = ${num(CELL.separator)}; k[3] = ${num(CELL.cathode)}; k[4] = ${num(CELL.aluminium)}; k[5] = k[3]; k[6] = k[2]; k[7] = k[1]; float at = 0.;
  // Every layer counts for as much of the pixel as it covers, so that the thin ones never flicker.
  for (int j = 0; j < 8; j++) { vec4 t = j == 0 ? cu : j == 1 || j == 7 ? gr : j == 2 || j == 6 ? se : j == 4 ? al : ca; for (int s = -1; s <= 1; s++) { float o = float(s) * ${num(TURN)}, a = max(at + o, um - w * .5), b = min(at + k[j] + o, um + w * .5), part = max(b - a, 0.); c += t * part; sum += part; } at += k[j]; }
  return c / max(sum, 1e-4);
}
void cut(vec3 mm) { float a = atan(mm.z, mm.x) - ${num(FACE)}; a = mod(a + 3.14159, 6.28318) - 3.14159; if (abs(a) < uOpen * .5) discard; }
// A long strip reflection makes the profile and crimp of the casing legible during rotation.
vec3 strip(vec3 n, vec3 v) {
  vec3 r = reflect(-v,n);
  float s = .5 + .5*(r.x*.65+r.z*.76);
  float bands = .91*exp(-pow(abs(s-.25)*14.,2.)) + .84*exp(-pow(abs(s-.82)*27.,2.));
  return vec3(.92,1.,1.14)*bands + vec3(.61,.26,.107)*smoothstep(.91,1.,s);
}
vec3 warmth(vec3 mm) { return AMBER * (.03 + .7 * smoothstep(-18., -36., mm.y)) * (.6 + .4 * uCold); }`

export class Roll {
  readonly group = new T.Group()
  /** A broad out-of-focus pool of light behind the lifted cell. Keep the roll sharp in a second pass. */
  private studio = new T.Scene()
  private softbox = new Fill(/* glsl */`
    uniform float uOut;
    uniform vec2 uFocus, uAspect;
    varying vec2 vUv;
    void main() {
      vec2 p = (vUv * 2. - 1. - uFocus) * uAspect;
      vec3 c = vec3(.004, .008, .018);
      c += vec3(.04,.098,.139) * exp(-dot(p+vec2(.14,-.37),p+vec2(.14,-.37))*1.38);
      c += vec3(.16,.051,.019) * exp(-dot(p-vec2(.84,-.56),p-vec2(.84,-.56))*2.3);
      c += vec3(.053,.085,.115) * exp(-pow(abs(p.x + .61 + .055*p.y)*4.2,2.)) *
        exp(-abs(p.y - .21)*1.33);
      gl_FragColor = vec4(c,uOut);
    }
  `, { uFocus:{ value:new T.Vector2() }, uAspect:{ value:new T.Vector2() }, uOut:{ value:0 } },
    { transparent:true, blending:T.NormalBlending })
  show(gl:T.WebGLRenderer, camera:T.PerspectiveCamera, out:number, x:number, y:number) {
    const u = this.softbox.material.uniforms
    u.uFocus.value.set(x,y)
    u.uAspect.value.set(camera.aspect,1)
    u.uOut.value = out
    if (this.group.parent !== this.studio) this.studio.add(this.group)
    gl.clearDepth()
    this.softbox.draw(gl)
    gl.render(this.studio,camera)
  }
  readonly uniforms = { uOpen: { value: 0 }, uLift: { value: 0 } }
  constructor(light: boolean) {
    const turns = light ? 64 : 120, vertex = (body: string) => `uniform float uOpen, uLift; varying vec3 vPos, vNormal2, vMm; void main() { vec3 q = position, n = normal; ${body} vMm = q; vec4 p = modelMatrix * vec4(q, 1.); vPos = p.xyz; vNormal2 = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * p; }`
    const add = (g: T.BufferGeometry, v: string, f: string) => { const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...lightUniforms(), uHeat: { value: 0.1 }, ...this.uniforms }, vertexShader: vertex(v), fragmentShader: `${COMMON}void main() { vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); if (!gl_FrontFacing) n = -n; ${f} }`, side: T.DoubleSide })); m.frustumCulled = false; this.group.add(m) }
    // The can, a little of it cut away at the top as the lid comes off.
    const can = new T.CylinderGeometry(R, R, CELL.heightMm - 1.5, turns, 40, true), inner = new T.CylinderGeometry(R - CELL.wallMm, R - CELL.wallMm, CELL.heightMm - 1.5, turns, 1, true), steel = 'cut(vMm); if (vMm.y > mix(40., 15., uLift)) discard; float brush = soft(vec2(vMm.y * 9., atan(vMm.z, vMm.x) * 3.)); gl_FragColor = vec4(lit(vPos, n, v, vec3(.72, .76, .8) * (.9 + .15 * brush), .3, .95, 1.) * 1.7 + strip(n,v) * (.62+.16*brush) + warmth(vMm) * .32, 1.);'
    add(can, '', steel); add(inner, '', steel); add(new T.CircleGeometry(R, turns).rotateX(Math.PI / 2).translate(0, -H + 0.75, 0), '', 'cut(vMm); gl_FragColor = vec4(lit(vPos, n, v, vec3(.6), .35, .95, 1.) + warmth(vMm), 1.);')
    const lid = new T.LatheGeometry([[0, 1.9], [3.6, 1.9], [4, 1.6], [4.2, 0.5], [7.6, 0.35], [8.6, 0.6], [9.6, 0.65], [10.3, 0.2], [10.5, -0.6], [10.5, -2.6], [9.7, -3.1], [9.6, -2.2], [9.2, -0.6], [0, -0.6]].map(([x, y]) => new T.Vector2(x, y)), turns); add(lid, `q.y += ${num(H - 0.4)} + uLift * 11.;`, 'gl_FragColor = vec4(lit(vPos, n, v, vMm.y > 0. && length(vMm.xz) < 9. ? vec3(.7, .73, .77) : vec3(.62, .66, .7), .28, .95, 1.) + strip(n,v)*.83 + vec3(.08,.085,.096), 1.);')
    // The outer wrap remains in place when the metal shell pulls away. Without its side wall
    // the top of the winding is a floating ring and the far side can be seen through the cell.
    const rollHeight = TOP + H - 2
    const wall = new T.CylinderGeometry(CELL.rollMm/2,CELL.rollMm/2,rollHeight,turns,1,true)
      .translate(0,(TOP-H+2)/2,0)
    add(wall,'',`
      cut(vMm);
      float h = vMm.y;
      float a = atan(vMm.z,vMm.x);
      float seam = 1. - smoothstep(.012,.043,abs(a-1.28));
      float brush = soft(vec2(h*17.,a*36.));
      vec3 coat = mix(vec3(.29,.19,.081),vec3(.61,.34,.097),.16 + .16*brush + .37*seam);
      vec3 c = lit(vPos,n,v,coat,.42,.32,1.) + strip(n,v) * vec3(.56,.25,.073);
      gl_FragColor = vec4(c + coat*.26 + warmth(vMm)*.22,1.);
    `)
    // Ring caps close both ends between the inner bore and the outer wrapper.
    add(new T.RingGeometry(CORE_MM,CELL.rollMm/2,turns).rotateX(Math.PI/2).translate(0,-H+2,0),'',
      'cut(vMm); gl_FragColor = vec4(vec3(.14,.073,.04) + warmth(vMm)*.15,1.);')
    // The metal jacket is 0.34 mm thick. Its moving lip and two exposed edges follow the cut angle.
    const canTop = 'q.y = min(q.y,mix(40.,15.,uLift));'
    add(new T.RingGeometry(R-CELL.wallMm,R,turns).rotateX(-Math.PI/2).translate(0,H-.75,0),canTop,
      'cut(vMm); gl_FragColor = vec4((vec3(.46,.5,.55) + strip(n,v)*.5),1.);')
    for (const side of [-1,1]) {
      const cut = new T.PlaneGeometry(CELL.wallMm,2*H-1.5).translate(R-CELL.wallMm/2,0,0)
      add(cut,`
        float a = ${num(FACE)} + uOpen*.5*${side}.;
        q = vec3(cos(a)*position.x, position.y, sin(a)*position.x);
        n = vec3(sin(a),0.,-cos(a))*${side}.;
        ${canTop}
      `,'if(uOpen < .001)discard; gl_FragColor = vec4(vec3(.41,.48,.53) + strip(n,v)*.36,1.);')
    }
    // Thin annular insulation around the positive button and a turned groove on the steel cap.
    for (const [radius,tube,dy] of [[8.72,.39,.66],[4.76,.195,.6],[9.87,.125,.47]]) {
      const ring = new T.TorusGeometry(radius,tube,10,turns).rotateX(Math.PI/2)
      add(ring, `q.y += ${num(H-.4+dy)} + uLift*11.;`, radius===8.72
        ? 'gl_FragColor = vec4(vec3(.44,.106,.018)*(.85+.9*max(n.y,0.))+strip(n,v)*.14,1.);'
        : 'gl_FragColor = vec4(vec3(.032,.039,.045)+strip(n,v)*.22,1.);')
    }
    // The top of the winding: a spiral. The separator stands a little higher than the rest, which the light picks up.
    const width = 'float r = length(vMm.xz), px = length(vec2(dFdx(r), dFdy(r))), a = atan(vMm.z, vMm.x);', show = 'vec3 m = normalize(n + vec3(cos(a), 0., sin(a)) * (winding(r + .02, a, .03).x - winding(r - .02, a, .03).x) * .5 * smoothstep(.08, .02, px)); vec3 c = lit(vPos, m, v, t.rgb, .45, t.w, 1.) + t.rgb * (.32 + t.w*.74) + strip(m,v)*t.w*.65;'
    add(new T.RingGeometry(CORE_MM, CELL.rollMm / 2, turns, 1).rotateX(-Math.PI / 2).translate(0, TOP, 0), '', `cut(vMm); ${width} vec4 t = winding(r, a, px); ${show} gl_FragColor = vec4(c * 1.4 + warmth(vMm) * t.rgb + t.rgb * vec3(.5, .52, .6) * .4, 1.);`)
    // The two cut faces: the same turns, seen from the side.
    for (const side of [-1, 1]) {
      const g = new T.PlaneGeometry(CELL.rollMm / 2 - CORE_MM, TOP + H - 2).translate((CELL.rollMm / 2 + CORE_MM) / 2, (TOP - H + 2) / 2, 0)
      add(g, `float g = ${num(FACE)} + uOpen * .5 * ${side}.; q = vec3(cos(g) * position.x, position.y, sin(g) * position.x); n = vec3(sin(g), 0., -cos(g)) * ${side}.;`, `float r = length(vMm.xz), px = length(vec2(dFdx(r), dFdy(r))), a = ${num(FACE)} + uOpen * .5 * ${side}.; vec4 t = winding(r, a, px); vec3 along = normalize(vec3(cos(a), 0., sin(a))), m = normalize(n + along * (soft(vec2(r * 90., vMm.y * 60.)) - .5) * .5 * smoothstep(.02, .004, px)); vec3 c = lit(vPos, m, v, t.rgb * (.86 + .28 * soft(vec2(r * 120., vMm.y * 80.))), .5, t.w, 1.); float edge = smoothstep(${num(TOP)}, ${num(TOP - 6)}, vMm.y); gl_FragColor = vec4(c * mix(1.95, 1.35, edge) + warmth(vMm) * t.rgb + t.rgb * (vec3(.62,.52,.4) + .86*t.w) + strip(m,v)*t.w*.43, 1.);`)
    }
    add(new T.CylinderGeometry(CORE_MM, CORE_MM, TOP + H - 2, 32, 1, true).translate(0, (TOP - H + 2) / 2, 0), '', 'cut(vMm); gl_FragColor = vec4(lit(vPos, n, v, vec3(.75), .8, 0., 1.) * .35 + warmth(vMm) * .4, 1.);')
  }
  dispose() { this.softbox.dispose(); this.group.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}

/** Where each layer of the block starts and ends, in micrometres from the middle of the separator. Graphite is on the left. */
export const STACK = (() => { const s = CELL.separator / 2, c = s + CELL.cathode, a = c + CELL.aluminium, g = s + CELL.graphite, u = g + CELL.copper; return { graphite: [-g, -s], copper: [-u, -g], next: [-u - CELL.graphite, -u], separator: [-s, s], cathode: [s, c], aluminium: [c, a], far: [a, a + CELL.cathode] } as const })()
/** A corner of the winding at a hundred times the size: grains of graphite and of the cathode, real sizes, stuck on their foils. */
export class Layers {
  readonly scene = new T.Scene()
  constructor(light: boolean) {
    const roll = dice(77), vertex = 'attribute vec4 aAt; attribute vec4 aHow; attribute vec3 aHue; varying vec3 vPos, vNormal2, vHue; varying float vMetal; void main() { float c = cos(aHow.y), s = sin(aHow.y), d = cos(aHow.z), e = sin(aHow.z); mat3 m = mat3(c, s, 0., -s, c, 0., 0., 0., 1.) * mat3(d, 0., -e, 0., 1., 0., e, 0., d); vec3 z = vec3(aHow.x, 1., 1.); vec3 p = m * (position * z) * aAt.w + aAt.xyz; vPos = p; vNormal2 = m * (normal / z); vHue = aHue; vMetal = aHow.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }'
    const light2 = /* glsl */`${NOISE}${LIGHT} varying vec3 vPos, vNormal2, vHue; varying float vMetal;
vec3 look(vec3 p, vec3 n, vec3 v, vec3 hue, float metal, float rough) { vec3 key = normalize(vec3(.35, .8, .5)), back = normalize(vec3(-.75, .35, -.5)); vec3 warm = mix(vec3(1., .62, .34), vec3(.75, .72, .8), uCold), cool = mix(vec3(.5, .36, .4), vec3(.2, .42, .85), uCold); float s = pow(clamp(dot(n, normalize(key + v)), 0., 1.), mix(60., 12., rough)), f = pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  vec3 c = hue * (warm * max(dot(n, key), 0.) * 2.1 + cool * (max(dot(n, back), 0.) * 1.5 + .5 + .3 * n.y)) + (mix(vec3(.05), hue, metal) * s * 2.6 + f * .4 * cool) * (warm * .6 + .4); float deep = smoothstep(-10., -210., p.z) * .8 + smoothstep(20., -150., p.y) * .7; return mix(c, mix(vec3(.16, .06, .025), vec3(.012, .035, .085), uCold), clamp(deep, 0., 1.)); }`
    const u = lightUniforms(), grain = new T.ShaderMaterial({ uniforms: u, vertexShader: vertex, fragmentShader: `${light2}void main() { vec3 n = normalize(vNormal2 + (vec3(soft3(vPos * .9), soft3(vPos * .9 + 9.), soft3(vPos * .9 + 17.)) - .5) * .8), v = normalize(uEye - vPos); gl_FragColor = vec4(look(vPos, n, v, vHue * (.8 + .4 * soft3(vPos * 1.7)), vMetal, .5), 1.); }` })
    const grains = (shape: T.BufferGeometry, list: number[][]) => { const g = new T.InstancedBufferGeometry(); g.index = shape.index; g.setAttribute('position', shape.getAttribute('position')); g.setAttribute('normal', shape.getAttribute('normal')); g.setAttribute('aAt', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(l => l.slice(0, 4))), 4)); g.setAttribute('aHow', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(l => l.slice(4, 8))), 4)); g.setAttribute('aHue', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(l => l.slice(8, 11))), 3)); g.instanceCount = list.length; const m = new T.Mesh(g, grain); m.frustumCulled = false; this.scene.add(m) }
    // Only the grains that can be seen: on the front, on the top edge, and one layer behind.
    const fill = ([a, b]: readonly [number, number], size: number, top: number, make: (x: number, y: number, z: number, s: number) => number[]) => { const out: number[][] = [], step = size * 0.92; for (let x = a + size * 0.42; x < b - size * 0.3; x += step) for (let y = top - size * 0.5; y > -150; y -= step * 0.9) for (let z = -size * 0.5; z > -230; z -= step) { if (y < top - size * 2.2 && z < -size * 2.4) break; const j = () => (roll() - 0.5) * size * 0.42; out.push(make(Math.min(b - size * 0.36, Math.max(a + size * 0.36, x + j())), y + j(), z + j(), size * (0.42 + 0.24 * roll()))) } return out }
    const back = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv2; void main() { vUv2 = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `${NOISE} uniform float uCold; varying vec2 vUv2; void main() { float r = length(vUv2 - vec2(.25, .5)); gl_FragColor = vec4(mix(mix(vec3(.5, .2, .07), vec3(.05, .018, .012), smoothstep(0., 1.3, r)), mix(vec3(.07, .19, .34), vec3(.006, .016, .045), smoothstep(0., 1.3, r)), uCold) * (.7 + .5 * cloud(vUv2 * 2.)), 1.); }` })); back.frustumCulled = false; back.renderOrder = -5; this.scene.add(back)
    const ball = new T.IcosahedronGeometry(1, light ? 2 : 3), flake = new T.IcosahedronGeometry(1, 2), S = STACK
    const cathode = (x: number, y: number, z: number, s: number) => { const t = 0.8 + 0.5 * roll(); return [x, y, z, s, 1, 0, 0, 0.12, 0.1 * t, 0.15 * t, 0.33 * t] }, graphite = (x: number, y: number, z: number, s: number) => { const t = 0.7 + 0.6 * roll(); return [x, y, z, s * 1.25, 0.2 + 0.14 * roll(), (roll() - 0.5) * 1.5, (roll() - 0.5) * 1.5, 0.75, 0.13 * t, 0.135 * t, 0.155 * t] }
    grains(ball, [...fill(S.cathode, 10.4, 0, cathode), ...fill(S.far, 10.4, 0, cathode)]); grains(flake, [...fill(S.graphite, 13, 26, graphite), ...fill(S.next, 13, 26, graphite)])
    const sheet = ([a, b]: readonly [number, number], top: number, body: string) => { const m = new T.Mesh(new T.BoxGeometry(b - a, top + 190, 260, 1, 1, 1).translate((a + b) / 2, (top - 190) / 2, -130.5), new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vPos, vNormal2; void main() { vPos = position; vNormal2 = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `${light2.replace('vHue; varying float vMetal;', 'vHue2; ').replace('varying vec3 vPos, vNormal2, vHue2;', 'varying vec3 vPos, vNormal2;')}void main() { vec3 n = normalize(vNormal2), v = normalize(uEye - vPos); ${body} }` })); this.scene.add(m) }
    sheet(S.copper, 40, 'gl_FragColor = vec4(look(vPos, normalize(n + (soft(vPos.yz * vec2(.4, 3.)) - .5) * .2), v, vec3(.98, .42, .19), .9, .3), 1.);'); sheet(S.aluminium, 16, 'gl_FragColor = vec4(look(vPos, normalize(n + (soft(vPos.yz * vec2(.4, 3.)) - .5) * .2), v, vec3(.78, .8, .84), .9, .3), 1.);')
    sheet(S.separator, 62, 'vec2 q = abs(n.x) > .5 ? vPos.yz : vPos.xy; float web = soft(q * vec2(.55, 1.6)) * .6 + soft(q * vec2(1.7, 3.6)) * .4, pore = smoothstep(.42, .3, web); gl_FragColor = vec4(look(vPos, normalize(n + (web - .5) * .7), v, mix(vec3(.93, .92, .9), vec3(.3, .32, .38), pore * .8), 0., .9) * 1.05, 1.);')
    void shared
  }
  dispose() { this.scene.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }) }
}
