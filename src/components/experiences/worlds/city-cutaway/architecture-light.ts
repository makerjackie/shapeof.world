import * as T from 'three'
import type { Street } from './architecture-batch'

const cityVertex = `
  varying vec3 vN;
  varying vec3 vPos;
  varying vec3 vEye;
  varying vec3 vTint;
  varying vec2 vCell;
  #include <fog_pars_vertex>
  void main() {
    vN = mat3(modelMatrix) * normal;
    vTint = color;
    vCell = uv;
    vPos = position;
    vEye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const common = `
  varying vec3 vN;
  varying vec3 vPos;
  varying vec3 vEye;
  varying vec3 vTint;
  varying vec2 vCell;
  #include <fog_pars_fragment>
  uniform float uFade;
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
`

const output = `
    gl_FragColor = vec4(max(rgb, vec3(0.)), uFade * opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

function material(fragment: string) {
  return new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), uFade: { value: 1 } },
    fog: true,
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
      vec2 margin = vec2(.028, .115);
      vec2 glass = smoothstep(margin - .53 * cellWidth, margin + .53 * cellWidth, b);
      vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
      vec3 eye = normalize(vEye);
      vec3 ray = reflect(-eye, n);
      float facing = clamp(dot(n, eye), .025, 1.);
      float unlit = hash(floor(id * vec2(.43, 1.)));
      float row = hash(vec2(17.,id.y));
      float seed = hash(id);
      float occupied = smoothstep(.435,.536,.46 * unlit + .16 * row + .38 * seed);
      float detail = 1. - smoothstep(.20,.88, max(cellWidth.x,cellWidth.y));
      vec3 reflection = vTint * (.19 + .41 * smoothstep(-.15,.64, ray.y));
      reflection += vec3(.008,.028,.047) * pow(1.-facing, 2.);
      reflection += vec3(.1,.082,.058) * pow(max(0.,dot(ray,vec3(-.74,.22,.63))),12.);
      float around = ray.x * 5.7 + ray.z * 4.1;
      float silhouette = hash(vec2(floor(around*2.), 3.));
      reflection *= .55 + .45 * smoothstep(.22 * silhouette - .04, .22 * silhouette + .04,ray.y);
      // Opposite façades and a few lights catch in rain on the pane.
      vec2 opposite = vec2(around * 3., ray.y * 8.);
      vec2 reflected = abs(fract(opposite) - .5);
      float glint = (1.-smoothstep(.23,.35,reflected.x)) * (1.-smoothstep(.16,.29,reflected.y));
      glint *= step(.79,hash(floor(opposite))) * detail * (1.-smoothstep(.17,.42,ray.y));
      reflection += vec3(.053,.047,.029) * glint;
      reflection *= .51 + .56 * seed;

      // Warm task lights and the occasional cooler office in the next bay.
      vec3 lamp = mix(vec3(1.,.39,.092), vec3(.37,.74,1.), smoothstep(.68,.85,row*.54+unlit*.46));
      vec3 interior = lamp * (.14 + .65*seed);
      if (detail > .12) {
        vec3 right = cross(vec3(0.,1.,0.),n);
        vec2 slope = -vec2(dot(right,eye) * 1.38, eye.y) / facing;
        vec2 edge = mix(f, 1. - f, step(vec2(0.), slope)) / (abs(slope)+.0001);
        float hit = min(.87, min(edge.x,edge.y));
        vec2 back = f + hit*slope;
        float ceiling = smoothstep(.97, 1., back.y);
        float upright = step(.985,abs(back.x - .5)*2.);
        float farWall = .46 + .43*back.y;
        float luminaire = (1. - smoothstep(.045,.072, abs(hit-.49))) * ceiling;
        float shade = mix(.84, .20, smoothstep(.8, .95, seed)) * smoothstep(.21,.235, back.y);
        float curtain = step(.94 - .55*unlit, f.y) * step(.36,seed);
        float venetian = .55 + .19 * sin(f.y*82.) * (1.-smoothstep(.02,.09,cellWidth.y));
        float room = mix((farWall * shade) * (1.-.52*upright) + .4*ceiling, venetian, curtain);
        float shelf = (1.-smoothstep(.01,.021,abs(back.y-.43))) * step(.31,unlit);
        float screen = step(.175,back.x) * step(back.x,.46) * step(.445,back.y) * step(back.y,.629);
        room *= 1. - max(.88 * shelf,.75 * screen * step(.53, seed)) * (1.-curtain);
        interior *= mix(1.,room*1.9,detail);
        interior += lamp * luminaire * detail * 1.1;
      }
      float rim = 1.-smoothstep(.007, .019 + .4*cellWidth.x, b.x);
      vec3 frame = vTint * (.14 + .55 * rim * detail + .26 * smoothstep(.48,.85,f.y));
      vec3 pane = reflection + interior * occupied * (.67 + .33 * facing);
      float coverage = mix(.70, glass.x * glass.y, detail);
      vec3 rgb = mix(frame, pane, coverage);
      rgb *= (.48 + .52 * smoothstep(.5,10.,vPos.y));
      rgb = mix(rgb, vTint * .85, .32 * smoothstep(75., 235., length(vEye)));
  `)
}

/** Rain-darkened granite paving, staggered slab joints and the spill from the shop lights. */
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
    const base = ['255,0,0', '0,255,0', '0,0,255'][channel]
    for (const t of [0, .25, .5, .75, 1]) {
      const strength = Math.min(1, weight * (1 - t) ** 1.41)
      ramp.addColorStop(t, 'rgba(' + base + ',' + strength + ')')
    }
    ctx.fillStyle = ramp
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const field = new T.CanvasTexture(sheet)
  field.flipY = false
  const stone = material(`
    uniform sampler2D uField;
    uniform vec3 uFeet[${site.footfalls.length}];
    vec3 lightAt(vec2 p) {
      return texture2D(uField, vec2(.5 + p.x / 120., (-p.y - 6.5) * .1)).rgb;
    }
    float tactile(vec2 p) {
      // Raised bars turn at the kerb ramp. Studs mark changes of direction.
      vec2 aa = clamp(fwidth(p), .004, .074);
      float branch = min(abs(p.x), abs(p.x + 17.27));
      float turn = abs(p.y + 9.62);
      float along = max(turn - .154, .29 - branch);
      float across = max(branch - .154, abs(p.y + 8.693) - .68);
      float warning = max(branch - .309, min(turn,abs(p.y + 7.759)) - .31);
      float run = min(along, across);
      float grooved = along < across ? p.y + 9.62 : branch;
      float bar = abs(fract(grooved * 13.) - .5);
      float ridge = 1.-smoothstep(.193,.324,bar);
      vec2 f = fract(p * 15.) - .5;
      float bump = 1.-smoothstep(.13,.24,length(f));
      float base = 1.-smoothstep(-aa.y,aa.y,min(run,warning));
      return base * (.62 + .38 * (warning < 0. ? bump : ridge));
    }
    void main() {
      vec2 uv = vPos.xz * vec2(1.32, 2.12);
      uv.x += mod(floor(uv.y), 2.)*.5;
      vec2 edge = min(fract(uv), 1.-fract(uv));
      vec2 fw = min(vec2(.45), fwidth(vPos.xz) * 1.7);
      vec2 line = smoothstep(.007 - fw, .007 + fw, edge);
      float grain = hash(floor(vPos.xz * 90.));
      float tile = hash(floor(uv));
      float wet = noise(vPos.xz * vec2(.66, 1.7));
      vec3 rgb = vec3(.039,.068,.083) * (.53 + .25*tile + .18*grain);
      rgb = mix(rgb,vec3(.44,.246,.047), tactile(vPos.xz));
      rgb *= (.58 + .42 * line.x * line.y);
      vec3 eye = normalize(vEye);
      float sheen = .3 + .7 * pow(1. - abs(eye.y), 3.);
      vec3 field = lightAt(vPos.xz);
      float ripple = noise(vPos.xz * vec2(13.,3.)) * .69 + .31 * grain;
      float x = vPos.x - (vPos.z + 11.4) * eye.x / max(.4,eye.z) + .62 * (ripple-.5);
      float warm = lightAt(vec2(x,-11.42)).g * smoothstep(-12.9,-11.7,vPos.z);
      float streak = smoothstep(.19,.76,wet*ripple) * sheen;
      rgb += vec3(.61,.246,.057) * (field.g*.52 + warm * 1.57 * streak);
      rgb += vec3(.084,.26,.41) * field.b * (.5 + wet + streak);
      rgb += vec3(.044,.089,.159) * wet * sheen;
      rgb *= 1.-.83*field.r;
      for(int i=0; i<${site.footfalls.length}; i++) {
        vec2 foot = (vPos.xz-uFeet[i].xy) * vec2(2.73,4.45);
        float dist2 = dot(foot,foot);
        float shade = .43 * (1.-smoothstep(.03,.41,dist2)) + .41 * (1.-smoothstep(.02,1.87,dist2));
        rgb *= 1. - shade * uFeet[i].z;
      }
      rgb *= .58 + .42 * smoothstep(-12.6,-11.6,vPos.z);
  `)
  stone.uniforms.uField = { value: field }
  stone.uniforms.uFeet = { value: site.footfalls }
  return stone
}

export function windowSpill() {
  const glow = material(`
    void main(){
      float d = length((vCell - .5) * 2.);
      float halo = max(0.,1.-d);
      opacity = halo * halo * .7;
      vec3 rgb = vTint;
  `)
  glow.transparent = true
  glow.depthWrite = false
  glow.forceSinglePass = true
  glow.blending = T.AdditiveBlending
  return glow
}

/** A separate clear skin in front of the recessed shelves, bus stop and furniture. */
export function plateGlass() {
  const glazing = material(`
    void main(){
      vec3 eye = normalize(vEye);
      vec3 ray = reflect(-eye, normalize(vN));
      float facing = min(1.,abs(dot(normalize(vN),eye)));
      float local = vPos.x + ray.x * 14.;
      vec2 p = vec2(local*.58, (vPos.y+ray.y*11.)*.32);
      vec2 cell = abs(fract(p)-.5);
      float lights = step(.66,hash(floor(p))) * (1.-smoothstep(.25,.4,cell.x))
        * (1.-smoothstep(.2,.39,cell.y));
      float cloud = smoothstep(.04,.58,ray.y);
      float streak = noise(vec2(vPos.x*39.,vPos.y*.9));
      vec3 rgb = mix(vec3(.022,.066,.12), vec3(.35,.59,.76), cloud);
      rgb += vec3(.54,.38,.28) * lights * (1.-cloud);
      rgb += .035*streak;
      opacity = .19 + .47 * pow(1. - facing, 2.) + .12 * lights + .1 * streak;
  `)
  glazing.depthWrite = false
  glazing.transparent = true
  glazing.forceSinglePass = true
  return glazing
}
