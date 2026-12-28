import * as T from 'three'
import type { Street } from './architecture-batch'

/** Shared by everything that has a lamp behind it: 1 with power, 0 without. */
export const mainsPower = { value: 1 }
const cloudy = { value: 0 }
export function weatherOnGlass(cloud: number) { cloudy.value = cloud }

const cityVertex = `
  varying vec3 vN;
  varying vec3 vPos;
  varying vec3 vEye;
  varying vec3 vTint;
  varying vec2 vCell;
  void main() {
    vN = mat3(modelMatrix) * normal;
    vTint = color;
    vCell = uv;
    vPos = position;
    vEye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

const common = `
  varying vec3 vN;
  varying vec3 vPos;
  varying vec3 vEye;
  varying vec3 vTint;
  varying vec2 vCell;
  uniform float uPower, uCloud;
  float opacity = 1.;
  float hash(vec2 p){
    vec3 q = fract(p.xyx * vec3(.1031, .1099, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p){
    vec2 f = fract(p), i = floor(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
               mix(hash(i+vec2(0.,1.)), hash(i+1.), f.x), f.y);
  }
  vec3 morning(vec3 r) {
    vec3 c = mix(vec3(.70,.81,.87), vec3(.26,.48,.70), smoothstep(-.05,.75,r.y));
    float puff = smoothstep(.52,.78,noise(vec2(r.x*3.1+r.z*2., r.y*5.2)));
    c = mix(c, vec3(.96,.96,.94), .55*puff*smoothstep(.02,.3,r.y));
    return mix(c, vec3(.44,.48,.50), uCloud*.8);
  }
  float sunlit(vec3 n) { return max(0., dot(n, vec3(-.40,.66,.63))) * (1.-.65*uCloud); }
`

const output = `
    gl_FragColor = vec4(max(rgb, vec3(0.)), opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function material(fragment: string) {
  return new T.ShaderMaterial({
    uniforms: { uPower: mainsPower, uCloud: cloudy },
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: cityVertex,
    fragmentShader: common + fragment + output,
  })
}

// A shallow room behind each pane. Intersecting its walls in cell space gives the
// ceilings and the blinds a different parallax from the mullions out in front.
export function curtainWall() {
  return material(`
    void main() {
      vec2 f = fract(vCell), id = floor(vCell);
      vec2 cellWidth = clamp(fwidth(vCell), .001, .47);
      vec2 b = min(f, 1. - f);
      vec2 margin = vec2(.03, .105);
      vec2 glass = smoothstep(margin - .53 * cellWidth, margin + .53 * cellWidth, b);
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
      vec3 eye = normalize(vEye);
      vec3 ray = reflect(-eye, n);
      float facing = clamp(dot(n, eye), .025, 1.);
      float seed = hash(id), row = hash(vec2(17.,id.y));
      float unlit = hash(floor(id * vec2(.43, 1.)));
      float detail = 1. - smoothstep(.20,.88, max(cellWidth.x,cellWidth.y));
      // Seen from above, a real pane shows the road. Tip it back towards the sky.
      vec3 tilt = ray + vec3(.05,.05,.03) * (seed-.5) + vec3(0., .42 * (1. - smoothstep(-.55, .25, ray.y)), 0.);
      tilt.y = max(tilt.y, .5 * tilt.y + .10);
      vec3 mirrored = morning(tilt);
      // The houses across the avenue, low in the glass.
      float around = ray.x * 5.7 + ray.z * 4.1;
      float roof = .02 + .16 * hash(vec2(floor(around*2.), 3.));
      mirrored = mix(mix(vec3(.45,.45,.43), mirrored, .55), mirrored, smoothstep(roof-.03, roof+.03, tilt.y));

      vec3 room = vec3(.13,.135,.13) * (.6+.8*seed);
      if (detail > .12) {
        vec3 right = cross(vec3(0.,1.,0.),n);
        vec2 slope = -vec2(dot(right,eye) * 1.38, eye.y) / facing;
        vec2 edge = mix(f, 1. - f, step(vec2(0.), slope)) / (abs(slope)+.0001);
        float hit = min(.87, min(edge.x,edge.y));
        vec2 back = f + hit*slope;
        float ceiling = smoothstep(.97, 1., back.y);
        float strip = (1. - smoothstep(.045,.072, abs(hit-.49))) * ceiling;
        float curtain = step(.94 - .6*unlit, f.y) * step(.70,seed);
        float shelf = (1.-smoothstep(.01,.021,abs(back.y-.43))) * step(.31,unlit);
        vec3 inside = vec3(.24,.225,.195) * (.5+.6*back.y) * (.55+.7*seed) + .10*ceiling;
        inside *= 1.-.5*shelf;
        inside += vec3(.95,.84,.62) * strip * uPower;
        inside *= .34 + .66*uPower;
        inside = mix(inside, vec3(.66,.63,.56)*(.86+.12*sin(f.y*82.)*(1.-smoothstep(.02,.09,cellWidth.y))), curtain);
        room = mix(room, inside, detail);
      }
      float gloss = .40 + .50 * pow(1.-facing, 3.);
      vec3 pane = mix(room, mirrored * (.72+.55*vTint), gloss + .16);
      vec3 frame = mix(vTint, vec3(.62,.63,.61), .55) * (.42 + .62*sunlit(n) + .12*n.y);
      float coverage = mix(.72, glass.x * glass.y, detail);
      vec3 rgb = mix(frame, pane, coverage);
      rgb *= .82 + .18 * smoothstep(.5,8.,vPos.y);
  `)
}

/** Light granite in staggered courses with a tactile path. Standard lighting,
 * so the trees and awnings throw real shadows across it. */
export function pavement(site: Street) {
  const sheet = document.createElement('canvas')
  sheet.width = 1024
  sheet.height = 128
  const ctx = sheet.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  ctx.globalCompositeOperation = 'lighter'
  for (const [x, z, rx, rz, weight, channel] of site.pavementMarks) {
    if (channel) continue
    ctx.save()
    ctx.translate((x / 120 + .5) * sheet.width, (-z - 6.5) * 12.8)
    ctx.scale(rx * sheet.width / 120, rz * 12.8)
    const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    for (const t of [0, .25, .5, .75, 1]) ramp.addColorStop(t, 'rgba(255,0,0,' + Math.min(1, weight * (1 - t) ** 1.41) + ')')
    ctx.fillStyle = ramp
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const field = new T.CanvasTexture(sheet)
  field.flipY = false
  const stone = new T.MeshStandardMaterial({ roughness: .86, metalness: 0, envMapIntensity: .7, side: T.DoubleSide })
  const feet = { value: site.footfalls }
  stone.customProgramCacheKey = () => 'granite-' + site.footfalls.length
  stone.onBeforeCompile = p => {
    p.uniforms.uField = { value: field }
    p.uniforms.uFeet = feet
    p.uniforms.uCloud = cloudy
    p.vertexShader = 'varying vec3 vPos;\n' + p.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPos = position;')
    p.fragmentShader = `
      varying vec3 vPos;
      uniform sampler2D uField;
      uniform vec3 uFeet[${Math.max(1, site.footfalls.length)}];
      uniform float uCloud;
      float hash(vec2 p){
        vec3 q = fract(p.xyx * vec3(.1031, .1099, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float tactile(vec2 p) {
        vec2 aa = clamp(fwidth(p), .004, .074);
        float branch = min(abs(p.x), abs(p.x + 17.27));
        float turn = abs(p.y + 9.62);
        float along = max(turn - .154, .29 - branch);
        float across = max(branch - .154, abs(p.y + 8.693) - .68);
        float warning = max(branch - .309, min(turn,abs(p.y + 7.759)) - .31);
        float run = min(along, across);
        float grooved = along < across ? p.y + 9.62 : branch;
        float ridge = 1.-smoothstep(.193,.324,abs(fract(grooved * 13.) - .5));
        float bump = 1.-smoothstep(.13,.24,length(fract(p * 15.) - .5));
        float base = 1.-smoothstep(-aa.y,aa.y,min(run,warning));
        return base * (.72 + .28 * (warning < 0. ? bump : ridge));
      }
    ` + p.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 uv = vPos.xz * vec2(1.32, 2.12);
      uv.x += mod(floor(uv.y), 2.)*.5;
      vec2 joint = min(fract(uv), 1.-fract(uv));
      vec2 fw = min(vec2(.45), fwidth(vPos.xz) * 1.7);
      vec2 line = smoothstep(.012 - fw, .012 + fw, joint);
      float near = 1. - smoothstep(.1,.5,max(fw.x,fw.y));
      vec3 stone = mix(vec3(.55,.52,.46), vec3(.68,.65,.585), hash(floor(uv)));
      stone *= .93 + .12*mix(.5,hash(floor(vPos.xz * 90.)),near);
      stone = mix(stone, vec3(.78,.60,.27), tactile(vPos.xz));
      stone *= mix(.93, .76 + .24 * line.x * line.y, near);
      stone *= 1.-.34*texture2D(uField, vec2(.5 + vPos.x / 120., (-vPos.z - 6.5) * .1)).r;
      for(int i=0; i<${site.footfalls.length}; i++) {
        vec2 foot = (vPos.xz-uFeet[i].xy) * vec2(2.73,4.45);
        stone *= 1. - .34 * (1.-smoothstep(.02,1.4,dot(foot,foot))) * uFeet[i].z;
      }
      diffuseColor.rgb = stone * (1.-.36*uCloud);
    `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.88,.42,uCloud);')
  }
  return stone
}

/** A separate clear skin in front of the recessed shelves, bus stop and furniture. */
export function plateGlass() {
  const glazing = material(`
    void main(){
      vec3 eye = normalize(vEye);
      vec3 n = normalize(vN);
      vec3 ray = reflect(-eye, n);
      float facing = min(1.,abs(dot(n,eye)));
      float streak = noise(vec2(vPos.x*2.1+vPos.y*.9,vPos.y*.22));
      vec3 rgb = mix(vec3(.50,.51,.49), morning(ray), smoothstep(-.02,.12,ray.y));
      opacity = .10 + .55 * pow(1. - facing, 2.2) + .10 * smoothstep(.55,.75,streak);
  `)
  glazing.depthWrite = false
  glazing.transparent = true
  glazing.forceSinglePass = true
  return glazing
}

/** Lamps, signs and lit shelves. In daylight they are only a little brighter
 * than their surroundings, and they go dull when the street loses power. */
export function lampLight(m: T.MeshBasicMaterial, painted = false) {
  m.toneMapped = false
  m.customProgramCacheKey = () => 'mains-lit-' + painted
  m.onBeforeCompile = p => {
    p.uniforms.uPower = mainsPower
    p.fragmentShader = 'uniform float uPower;\n' + p.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight = min(outgoingLight, vec3(1.04,1.02,.98));
      float grey = dot(outgoingLight, vec3(.3,.59,.11));
      outgoingLight = mix(${painted ? 'outgoingLight*.22' : 'vec3(grey)*.13'}, outgoingLight*${painted ? '.90' : '1.'}, uPower);
      #include <opaque_fragment>
    `)
  }
  return m
}
