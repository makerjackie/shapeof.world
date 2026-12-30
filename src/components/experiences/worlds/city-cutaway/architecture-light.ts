import * as T from 'three'
import type { Street } from './architecture-batch'

import { mainsPower, overcast as cloudy, supply, twilight } from './light-cycle'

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
  ${supply}
  uniform float uCloud, uDusk;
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
    vec3 wet = mix(vec3(.57,.666,.743),vec3(.205,.32,.467),smoothstep(-.2,.59,r.y));
    vec3 dusk = mix(vec3(.58,.255,.176),vec3(.139,.143,.37),smoothstep(-.09,.29,r.y));
    return mix(mix(c,wet,uCloud),dusk,uDusk);
  }
  float sunlit(vec3 n) { return max(0., dot(n, vec3(-.40,.66,.63))) * (1.-.65*uCloud-.78*uDusk); }
`

const output = `
    gl_FragColor = vec4(max(rgb, vec3(0.)), opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function material(fragment: string) {
  return new T.ShaderMaterial({
    uniforms: { uPower: mainsPower, uCloud: cloudy, uDusk: twilight },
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
      vec2 cellWidth = max(fwidth(vCell)*1.16, vec2(.001));
      vec2 b = min(f, 1. - f);
      // Box-filter each rectangular pane analytically, including a footprint
      // straddling the seam between adjacent floors.
      vec2 w = vec2(.942, .807);
      vec2 lo = vCell - .5*cellWidth - .5*(1.-w), hi = lo + cellWidth;
      vec2 glass = ((floor(hi)-floor(lo))*w + min(fract(hi),w) - min(fract(lo),w))/cellWidth;
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
      vec3 eye = normalize(vEye);
      vec3 ray = reflect(-eye, n);
      float facing = clamp(dot(n, eye), .025, 1.);
      float seed = hash(id), row = hash(vec2(17.,id.y));
      float unlit = hash(floor(id * vec2(.43, 1.)));
      float detail = 1. - smoothstep(.046,.247, max(cellWidth.x,cellWidth.y));
      // Seen from above, a real pane shows the road. Tip it back towards the sky.
      vec3 tilt = ray + vec3(.022,.031,.018)*(seed-.5)*detail;
      // A broken reflection of the opposite skyline. It follows the eye
      // and continues over adjoining panes, with a small bow near each seal.
      float around = (ray.x*4.3 + ray.z*2.7) + (vPos.x - vPos.z)*.087;
      float high = smoothstep(2.,33.,vPos.y);
      tilt.y += .045 + .49*high + .012*row + .022*detail*(exp(-21.*b.x)-exp(-17.*b.y));
      float sector = around*2.7;
      float sweep = max(.019,fwidth(sector));
      float over = smoothstep(.88-sweep,1.+sweep,fract(sector));
      float roof = .092 + .247*mix(hash(vec2(floor(sector),7.)),hash(vec2(floor(sector)+1.,7.)),over);
      vec3 sky = morning(tilt)*vec3(.675,.864,1.025);
      float glint = smoothstep(.76,.98,dot(normalize(tilt),normalize(vec3(-.8,.27,.45))));
      sky += vec3(.37,.26,.13)*glint*(1.-uCloud);
      // Sun-facing returns pick up a warm stone reflection between the
      // cool panes. Keep the reflected mass larger than the window grid.
      float returnWall = smoothstep(.51-sweep,.68+sweep,fract(sector))*(1.-over);
      float light = noise(vec2(around*2.4,1.));
      vec3 across = mix(vec3(.109,.177,.214),vec3(.273,.349,.389),light);
      across += vec3(.101,.083,.059)*returnWall*(.45+.55*detail);
      float fringe = max(.022,.49*fwidth(tilt.y));
      float skyline = smoothstep(roof-fringe,roof+fringe,tilt.y+.004*vPos.y);
      across *= vec3(1.) - vec3(.736,.68,.394)*uDusk - vec3(.11,.06,.02)*uCloud;
      vec3 mirrored = mix(across,sky,skyline);
      // Use the middle of a pane to choose a circuit, so a bank never
      // switches in the middle of an illuminated window.
      float cell = dot(cross(vec3(0.,1.,0.),n), vec3(1.,0.,0.));
      float powered = feed(vPos.x + (.5-f.x)*cell*1.68);
      float furniture = 1.;
      // A suite shares its light across adjoining panes. Some adjoining
      // offices have shut for the day, others still have people in them.
      float roomOn = powered*smoothstep(.297,.433,unlit);
      vec3 bulb = mix(vec3(1.,.52,.179),vec3(.92,.82,.596),step(.74,unlit));

      float edgeFade = smoothstep(0.,.78,min(b.x/cellWidth.x,b.y/cellWidth.y));
      float rooms = detail*(.56+.44*edgeFade);
      vec3 room = vec3(.161,.175,.174) * (1.+.62*(seed-.5)*rooms);
      if (detail > .001) {
        vec3 right = cross(vec3(0.,1.,0.),n);
        vec2 slope = -vec2(dot(right,eye) * 1.38, eye.y) / facing;
        vec2 edge = mix(f, 1. - f, step(vec2(0.), slope)) / (abs(slope)+.0001);
        float hit = min(.87, min(edge.x,edge.y));
        vec2 back = f + hit*slope;
        float ceiling = smoothstep(.97, 1., back.y);
        float px = cellWidth.y;
        float strip = (1. - smoothstep(.03-px,.052+px,abs(hit-.49))) * ceiling * (1.-smoothstep(.018,.058,px));
        float curtain = smoothstep(.94-.6*unlit-px, .94-.6*unlit+px, f.y) * step(.73,seed);
        float shelf = (1.-smoothstep(.006-px,.018+px,abs(back.y-.43))) * step(.31,unlit) * (1.-smoothstep(.01,.04,px));
        vec3 inside = vec3(.24,.225,.195) * (.5+.6*back.y) * (.55+.7*seed) + .10*ceiling;
        inside *= 1.-.5*shelf;
        float bay = step(.6,seed);
        float screen = smoothstep(.095+px,.15+px,back.x)*(1.-smoothstep(.38+px,.42+px,back.x));
        float desk = .28 + bay*screen*.23;
        furniture = 1.-.61*(1.-smoothstep(desk-px,desk+px,back.y))-.27*shelf;
        furniture += .27*strip-.36*curtain;
        inside += vec3(.95,.84,.62) * strip * powered;
        inside *= .34 + .66*powered;
        inside = mix(inside, vec3(.66,.63,.56)*(.86+.12*sin(f.y*82.)*(1.-smoothstep(.02,.09,cellWidth.y))), curtain);
        room = mix(room, inside, rooms);
      }
      float lamp = uDusk*roomOn;
      vec3 dayRoom = room;
      room = mix(dayRoom, vec3(.013,.022,.065) + dayRoom*.148 + bulb*roomOn*mix(1.,max(.12,furniture),detail)*(.386+.575*seed+.57*detail*smoothstep(.48,.821,f.y)),uDusk);
      float gloss = .54 + .32 * pow(1.-facing, 3.) - .19*lamp;
      vec3 pane = mix(room*vec3(.75,.82,.86), mirrored*(.72+.58*vTint), gloss);
      pane *= .98 + .06 * detail * (seed-.5);
      float lip = smoothstep(.882-cellWidth.y,.9+cellWidth.y,f.y)*(1.-smoothstep(.91-cellWidth.y,.92+cellWidth.y,f.y));
      vec3 frame = mix(vTint,vec3(.262,.305,.324),.74)*(.58+.38*sunlit(n))+.087*lip*detail;
      frame *= mix(vec3(1.),vec3(.284,.365,.578),uDusk);
      float top = (1.-smoothstep(.096,.169,b.y))*smoothstep(.72,.96,f.y);
      pane *= 1.-.195*detail*top;
      float sill = (1.-smoothstep(.004,.029,abs(f.y-.104)))*detail;
      pane += vec3(.089,.083,.07)*sill*sunlit(n);
      float coverage = clamp(glass.x * glass.y,0.,1.);
      vec3 rgb = mix(frame, pane, coverage);
      // Far across the street the reveals and the reflected stripe share
      // a pixel. Approach the area-weighted colour of glass and spandrel.
      vec3 field = mix(frame, mix(mix(vec3(.12,.14,.15),room,uDusk),mirrored*(.72+.58*vTint),gloss),w.x*w.y);
      rgb = mix(field,rgb,.71+.29*detail);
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
    ctx.save()
    ctx.translate((x / 120 + .5) * sheet.width, (-z - 6.5) * 12.8)
    ctx.scale(rx * sheet.width / 120, rz * 12.8)
    const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    const rgb=channel===1?'0,255,0':channel===2?'0,0,255':'255,0,0'
    for (const t of [0, .25, .5, .75, 1]) ramp.addColorStop(t, 'rgba(' + rgb + ',' + Math.min(1, weight * (1 - t) ** (channel ? .91 : 1.41)) + ')')
    ctx.fillStyle = ramp
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const field = new T.CanvasTexture(sheet)
  field.flipY = false
  field.anisotropy = 4
  const stone = new T.MeshStandardMaterial({ roughness: .86, metalness: 0, envMapIntensity: .7, side: T.DoubleSide })
  stone.addEventListener('dispose', () => field.dispose())
  const feet = { value: site.footfalls }
  stone.customProgramCacheKey = () => 'granite-' + site.footfalls.length
  stone.onBeforeCompile = p => {
    p.uniforms.uField = { value: field }
    p.uniforms.uFeet = feet
    p.uniforms.uCloud = cloudy
    p.uniforms.uPower = mainsPower
    p.uniforms.uDusk = twilight
    p.vertexShader = 'varying vec3 vPos;\n' + p.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPos = position;')
    p.fragmentShader = `
      varying vec3 vPos;
      uniform sampler2D uField;
      uniform vec3 uFeet[${Math.max(1, site.footfalls.length)}];
      ${supply}
      uniform float uCloud, uDusk;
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
        return base * (.72 + .28 * mix(.36,warning < 0. ? bump : ridge,1.-smoothstep(.012,.053,max(aa.x,aa.y))));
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
      stone *= .93 + .12*mix(.5,hash(floor(vPos.xz * 90.)),1.-smoothstep(.006,.023,max(fw.x,fw.y)));
      stone = mix(stone, vec3(.78,.60,.27), tactile(vPos.xz));
      stone *= mix(.93, .76 + .24 * line.x * line.y, near);
      vec3 footprints=texture2D(uField, vec2(.5 + vPos.x / 120., (-vPos.z - 6.5) * .1)).rgb;
      stone *= 1.-.34*footprints.r;
      for(int i=0; i<${site.footfalls.length}; i++) {
        vec2 foot = (vPos.xz-uFeet[i].xy) * vec2(2.73,4.45);
        stone *= 1. - .34 * (1.-smoothstep(.02,1.4,dot(foot,foot))) * uFeet[i].z;
      }
      diffuseColor.rgb = stone * (1.-.22*uCloud);
    `).replace('#include <opaque_fragment>', `
      float stopZone = step(-17.,vPos.x)*step(vPos.x,-8.)*step(-9.7,vPos.z);
      float light = feed(mix(vPos.x,-12.5,stopZone)) * (.12*uCloud+uDusk);
      vec3 cone = footprints.g*vec3(1.94,.844,.224) + footprints.b*vec3(.81,.835,.83);
      outgoingLight += cone*light*stone;
      #include <opaque_fragment>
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
      vec3 rgb = mix(mix(vec3(.50,.51,.49),vec3(.052,.099,.196),uDusk), morning(ray), smoothstep(-.02,.12,ray.y));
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
    p.uniforms.uDusk = twilight
    p.vertexShader = 'varying float vLampX;\n' + p.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      #ifdef USE_INSTANCING
        vec3 fixture = instanceMatrix[3].xyz;
      #else
        vec3 fixture = position;
      #endif
      bool shelter=fixture.x>-17. && fixture.x< -8. && fixture.z>-9.7 && fixture.z< -6.5;
      vLampX=shelter ? -12.5 : fixture.x;
    `)
    p.fragmentShader = supply+'uniform float uDusk; varying float vLampX;\n' + p.fragmentShader.replace('#include <opaque_fragment>', `
      float lit = feed(vLampX);
      vec3 panel = min(outgoingLight, vec3(1.04,1.02,.98));
      vec3 bright = mix(panel*${painted ? '.90' : '1.'},min(vec3(1.), outgoingLight*vec3(1.8,1.46,1.19)),uDusk);
      vec3 dim = ${painted ? 'panel*.135 + vec3(.01,.014,.037)' : 'panel*.062 + vec3(.009,.017,.039)'};
      outgoingLight = mix(dim,bright,lit);
      #include <opaque_fragment>
    `)
  }
  return m
}
