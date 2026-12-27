import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, DoubleSide,
  Mesh, RepeatWrapping, ShaderMaterial, Vector3, type Texture,
} from 'three'

import type { Vec } from './lens'

/** The same transverse sections drive the dissectible wall and the swallowed bolus. */
export type Section = {
  c: Vector3
  across: Vector3
  deep: Vector3
  wall: number
  t: number
  arc: number
  before?: Section
  after?: Section
}

export function randomFrom(seed: number) {
  let x = seed
  return () => ((x = Math.imul(1664525, x) + 1013904223 >>> 0) / 4294967296)
}

export function tubeSections(points: Vec[], n: number, radius: (t: number) => number, wall: number): Section[] {
  // Two passes of corner cutting remove sharp interpolation knots. A slight
  // flattening at the innermost bend keeps the folded wall from doubling back.
  let knots = points.map(p => new Vector3(...p))
  for (let pass = 0; pass < 2; pass++) {
    const smooth = [knots[0]]
    for (let i = 1; i < knots.length; i++) {
      smooth.push(knots[i-1].clone().lerp(knots[i], .21), knots[i-1].clone().lerp(knots[i], .79))
    }
    smooth.push(knots[knots.length - 1])
    knots = smooth
  }
  const path = new CatmullRomCurve3(knots)
  path.arcLengthDivisions = n * 3
  const rows: Section[] = []
  let arc = 0
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const c = path.getPointAt(t)
    const axis = path.getTangentAt(t)
    const across = new Vector3(-axis.y, axis.x, 0).normalize().multiplyScalar(radius(t))
    const deep = new Vector3().crossVectors(axis, across)
    if (i) arc += c.distanceTo(rows[i - 1].c)
    rows.push({ c, across, deep, wall, t, arc })
  }
  for (let i = 5; i < n - 5; i++) {
    const a = rows[i - 5], b = rows[i + 5]
    const bend = a.deep.clone().normalize().distanceTo(b.deep.clone().normalize())
    const turning = a.across.clone().normalize().distanceTo(b.across.clone().normalize())
    const curvature = Math.hypot(turning, bend) / (b.arc - a.arc)
    rows[i].across.multiplyScalar(Math.max(.65, (1 + (curvature * radius(i/n) / .713) ** 4) ** (-.25)))
  }
  return rows
}

/** Two independent contours. A circular sweep pinches shut at the angular notch. */
export function gastricSections(): Section[] {
  // lesser curvature, greater curvature, front/back radius and anteroposterior offset
  const controls = [
    [-.48, .06, .17, .34, .319, 0],
    [-.40, -.51, .38, .415, .51, .04],
    [-.29, -.91, .63, .79, .73, .08],
    [-.22, -1.21, 1.13, 1.05, .99, .1],
    [-.21, -1.44, 1.73, 1.09, 1.19, .11],
    [-.24, -1.62, 2.32, .85, 1.32, .13],
    [-.29, -1.74, 2.76, .37, 1.41, .15],
    [-.38, -1.84, 2.98, -.36, 1.45, .16],
    [-.51, -1.92, 2.99, -1.23, 1.42, .16],
    [-.68, -1.98, 2.76, -2.13, 1.36, .14],
    [-.84, -2, 2.33, -2.97, 1.23, .12],
    [-1.01, -1.99, 1.59, -3.6, 1.11, .1],
    [-1.20, -1.94, .64, -3.89, .96, .08],
    [-1.36, -1.89, -.21, -3.8, .79, .04],
    [-1.49, -1.87, -.93, -3.46, .63, .03],
    [-1.62, -1.89, -1.39, -2.99, .49, 0],
    [-1.73, -1.9, -1.66, -2.71, .35, 0],
    [-1.83, -1.93, -1.82, -2.57, .298, 0],
    [-1.92, -1.91, -1.92, -2.57, .33, 0],
    [-2.01, -1.96, -2.01, -2.52, .28, 0],
    [-2.12, -1.93, -2.12, -2.55, .31, 0],
  ]
  const interpolate = (a: number, b: number) =>
    new CatmullRomCurve3(controls.map(row => new Vector3(row[a], row[b], 0)), false, 'catmullrom', .43)
  const lesser = interpolate(0, 1)
  const greater = interpolate(2, 3)
  const profile = interpolate(4, 5)
  const rows: Section[] = []
  let arc = 0
  const n = 140
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const left = lesser.getPoint(t)
    const right = greater.getPoint(t)
    const { x: depth, y: z } = profile.getPoint(t)
    const c = left.clone().lerp(right, .5).setZ(z)
    const across = right.sub(left).multiplyScalar(.5)
    const deep = new Vector3(0, 0, depth)
    const wall = .066 + .13 * Math.pow(.33 / depth, 1.25)
    if (i) arc += c.distanceTo(rows[i - 1].c)
    rows.push({ c, across, deep, wall, t, arc })
  }
  return rows
}

/** Draw two branching vascular beds and a fine, irregular fascicle mask once per visit. */
export function weave(): CanvasTexture {
  const canvas = document.createElement('canvas')
  const size = canvas.width = canvas.height = 768
  const ctx = canvas.getContext('2d')!
  const rand = randomFrom(92)
  // One packed texture. R/B contain vessel networks, G combines six scales
  // of noise with short muscle fibres. Match both boundaries of each octave.
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  ctx.lineCap = 'round'
  ctx.globalCompositeOperation = 'lighter'
  const tile = document.createElement('canvas')
  const oct = tile.getContext('2d')!
  for (const [resolution, amplitude] of [[9, 103], [23, 68], [55, 41], [123, 34], [231, 28], [512, 19]]) {
    tile.width = tile.height = resolution + 1
    const grid = oct.createImageData(tile.width, tile.height)
    for (let j = 0; j <= resolution; j++) {
      for (let i = 0; i <= resolution; i++) {
        const k = (j * tile.width + i) * 4
        const first = ((j % resolution) * tile.width + (i % resolution)) * 4
        grid.data[k + 1] = first === k ? rand() * amplitude : grid.data[first + 1]
        grid.data[k + 3] = 255
      }
    }
    oct.putImageData(grid, 0, 0)
    const spacing = size / resolution
    ctx.drawImage(tile, -spacing * .5, -spacing * .5, size + spacing, size + spacing)
  }
  ctx.strokeStyle = 'rgba(0,170,0,.14)'
  for (let i = 0; i < 2400; i++) {
    const x = size * rand(), y = size * rand(), len = rand() * 72 + 11
    ctx.lineWidth = .39 + 1.07 * rand()
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x + 3, y + .3 * len, x - 1, y + .5 * len, x + (rand() - .5) * 9, y + len)
    ctx.stroke()
  }
  // Tangent-continuous branching, with a soft blush under the vessel proper.
  const sprout = (x: number, y: number, a: number, length: number, width: number, depth: number, blue: boolean) => {
    if (depth === 0) return
    const b = a + 1.32 * (rand() - .5)
    const ex = x + length * Math.cos(b), ey = y + length * Math.sin(b)
    const exit = b + .9 * (rand() - .5)
    const ox = (x + ex) * .5, oy = (y + ey) * .5
    const shiftX = ox < length ? size : ox > size - length ? -size : 0
    const shiftY = oy < length ? size : oy > size - length ? -size : 0
    const segment = (dx: number, dy: number) => {
      ctx.beginPath()
      ctx.moveTo(x + dx, y + dy)
      ctx.bezierCurveTo(
        x + dx + Math.cos(a) * length * .38, y + dy + Math.sin(a) * length * .38,
        ex + dx - Math.cos(exit) * length * .35, ey + dy - Math.sin(exit) * length * .35, ex + dx, ey + dy,
      )
      if (width > 1.1) {
        ctx.lineWidth = width * 3.4
        ctx.strokeStyle = blue ? '#000021' : '#240000'
        ctx.stroke()
      }
      ctx.lineWidth = width
      ctx.strokeStyle = blue ? '#0000a1' : '#af0000'
      ctx.stroke()
    }
    segment(0, 0)
    if (shiftX) segment(shiftX, 0)
    if (shiftY) segment(0, shiftY)
    if (shiftX && shiftY) segment(shiftX, shiftY)
    const side = rand() > .5 ? 1 : -1
    const xx = (ex + size) % size, yy = (ey + size) % size
    sprout(xx, yy, exit, length * .84, width * .79, depth - 1, blue)
    sprout(xx, yy, exit + .94 * side, length * (.45 + rand() * .24), width * .58, depth - 1, blue)
  }
  for (let i = 0; i < 21; i++) {
    sprout(rand() * size, rand() * size, rand() * 6.28, 29 + 74 * rand(), 2.5 + 3.8 * rand(), 7, i % 3 === 0)
  }
  const t = new CanvasTexture(canvas)
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}

type Part = 'esophagus' | 'stomach' | 'pylorus' | 'intestine' | 'colon'

/**
 * One indexed draw per organ. A row is a ring with outward serosa, inward mucosa
 * and two independently shaded cut edges. Opening the wedge moves its edges
 * around the circumference instead of making the front tissue transparent.
 */
function layerGeometry(rows: Section[], sides: number) {
  const n = rows.length
  const stride = 2 * (sides + 1) + 4
  const attributes = { position: 3, axis: 4, span: 4, depthAxis: 3, profile: 4, pathD: 3, spanD: 3, depthD: 3 }
  const g = new BufferGeometry()
  for (const [name, size] of Object.entries(attributes)) {
    g.setAttribute(name, new BufferAttribute(new Float32Array(n * stride * size), size))
  }
  const indices: number[] = []
  let k = 0
  const pos = new Vector3()
  const triStrip = (a: number, b: number) => {
    indices.push(a, a + stride, b, b, a + stride, b + stride)
  }
  for (let j = 0; j < n; j++) {
    const { c, across, deep, wall, arc, t } = rows[j]
    const lo = rows[j - 1] ?? rows[j].before ?? rows[j]
    const hi = rows[j + 1] ?? rows[j].after ?? rows[j]
    const dc = hi.c.clone().sub(lo.c)
    const da = hi.across.clone().sub(lo.across)
    const db = hi.deep.clone().sub(lo.deep)
    const vertex = (u: number, inner: number, edge: number) => {
      // Approximate undeformed surface remains available for CPU picking and bounds.
      const angle = 2 * Math.PI * u
      pos.copy(c).addScaledVector(across, Math.sin(angle) * (1 - inner * wall)).addScaledVector(deep, Math.cos(angle) * (1 - inner * wall))
      g.getAttribute('position').setXYZ(k, pos.x, pos.y, pos.z)
      g.getAttribute('axis').setXYZW(k, c.x, c.y, c.z, t)
      g.getAttribute('span').setXYZW(k, across.x, across.y, across.z, wall)
      g.getAttribute('depthAxis').setXYZ(k, deep.x, deep.y, deep.z)
      g.getAttribute('profile').setXYZW(k, u, inner, edge, arc)
      g.getAttribute('pathD').setXYZ(k, dc.x, dc.y, dc.z)
      g.getAttribute('spanD').setXYZ(k, da.x, da.y, da.z)
      g.getAttribute('depthD').setXYZ(k, db.x, db.y, db.z)
      k++
    }
    for (let layer = 0; layer <= 1; layer++) {
      for (let i = 0; i <= sides; i++) {
        if (i < sides && j + 1 < n) {
          if (layer) triStrip(k + 1, k)
          else triStrip(k, k + 1)
        }
        vertex(i / sides, layer, 0)
      }
    }
    if (j + 1 < n) {
      triStrip(k + 1, k)
      triStrip(k + 2, k + 3)
    }
    vertex(0, 0, 1)
    vertex(0, 1, 1)
    vertex(1, 0, -1)
    vertex(1, 1, -1)
  }
  g.setIndex(indices)
  g.computeBoundingSphere()
  g.boundingSphere!.radius += .4
  return g
}

const vertexShader = /* glsl */ `
attribute vec4 axis;
attribute vec4 span;
attribute vec3 depthAxis;
attribute vec4 profile;
attribute vec3 pathD;
attribute vec3 spanD;
attribute vec3 depthD;
uniform float part;
uniform float opening;
uniform float clock;
uniform float progress;
varying vec3 vN;
varying vec3 vView;
varying vec4 vUv;
varying vec4 vRelief;

float bell(float x) { return exp(-x*x); }

void main() {
  float t = axis.w, arc = profile.w, inner = profile.y;
  float seam = smoothstep(.0, .016, t) * (1. - smoothstep(.984, 1., t));
  float halfGap = opening * (.99 + .07 * sin(1.47 * arc) * seam);
  float wrap = mix(halfGap, 6.2831853 - halfGap, profile.x);
  float theta = wrap + .07 * sin(1.2 * arc) * opening * seam;
  float s = sin(theta), c = cos(theta);
  float radius = 1. - span.w * inner;
  float rib = 0.;
  float band = 0.;
  float dr = 0.;
  float activity = 0.;
  float phase = 0.;
  float dPhase = 0.;
  float height = 0.;
  if (part < .5) {
    // Circular muscle tightens behind the bolus. The wall ahead relaxes.
    float ahead = bell((t - progress - .035) * 10.);
    float behind = bell((t - progress + .1) * 15.);
    float valve = bell((t - .946) * 20.);
    float shift = smoothstep(.0, .045, t) * (1. - smoothstep(.92, 1., t));
    radius += shift * ((.28 + inner * .07) * ahead - (.21 + inner * .39) * behind);
    radius -= (.1 + .39 * inner) * valve * (1. - bell((progress - .94) * 8.));
    activity = ahead;
    phase = 11. * theta + 1.21 * sin(3. * theta + arc) + .6 * sin(3.08 * arc);
    dPhase = 11. + 3.63 * cos(3. * theta + arc);
    height = .125 * inner * (1. - ahead * .66);
  } else if (part < 1.5) {
    // A weak fundic wave gathers force towards the pylorus.
    float p = mod(clock, 5.) / 5.;
    float wave = bell((t - .055 - 1.035 * p) * 12.);
    float envelope = smoothstep(.02, .76, t) * (1. - smoothstep(.86, .98, t));
    float gate = bell((t - .942) * 31.);
    radius -= (.135 + .194 * inner) * envelope * wave;
    radius -= (.08 + .52 * inner) * gate * (1. - bell((p - .81) * 16.));
    radius += .015 * sin(1.65 * clock + t * 4.3) * sin(t * 3.14159);
    activity = wave * envelope;
    float a = 4. * theta + 2.93 * arc, b = 7. * theta - 4.11 * arc;
    float crinkle = 9. * theta + 10.81 * arc + .29 * sin(.5 * clock);
    phase = 21. * theta + 2.04 * sin(a) + 1.26 * sin(b) + .54 * sin(crinkle) + .86 * sin(7.2 * arc);
    dPhase = 21. + 8.16 * cos(a) + 8.82 * cos(b) + 4.86 * cos(crinkle);
    height = inner * (.104 + .038 * sin(2. * theta + arc) + .026 * sin(7. * arc));
    height *= (.6 + .4 * smoothstep(.02, .3, t)) * (1. - .65 * smoothstep(.77, .96, t));
  } else if (part < 2.5) {
    // Alternating segmental contractions, distinct from the traveller's forward path.
    float segment = .5 + .5 * cos(3.9 * arc) * sin(1.04719755 * clock);
    float pulse = bell((t - progress + .023) * 77.);
    radius -= (.077 + inner * .13) * segment + pulse * (.115 + .16 * inner);
    radius += .095 * bell((t - progress) * 75.);
    float fold = 19. * arc + .9 * sin(2. * theta + 4. * arc) + .4 * sin(5. * theta);
    rib = .5 + .5 * cos(fold);
    radius -= .088 * inner * rib * rib;
    activity = pulse;
    band = smoothstep(.76, .98, segment);
  } else {
    // Uneven haustra between the three long ribbons of the taeniae coli.
    float ribbons = 3. * theta + .28 * sin(arc * 1.8);
    float sag = 8.2 * arc + .82 * sin(ribbons) + .52 * sin(3.2 * arc);
    float pocket = .5 + .5 * cos(sag);
    rib = pocket * pocket * pocket * pocket;
    band = smoothstep(.912, .984, cos(ribbons));
    float pulse = bell((t - progress + .035) * 42.);
    radius += .032 * cos(ribbons) - (.165 + .054 * inner) * rib;
    radius -= (.11 + .195 * inner) * pulse;
    radius += .05 * bell((t - progress) * 39.);
    activity = pulse;
  }
  if (part < 1.5) {
    float crest = .5 + .5 * sin(phase);
    rib = crest * crest;
    radius -= height * rib;
    dr = -height * dPhase * crest * cos(phase);
  }
  radius += .008 * sin(7. * theta + 3. * arc) + .007 * sin(4. * theta - 1.73 * arc);
  radius = mix(1. - span.w * inner, radius, seam);
  vec3 radial = s * span.xyz + c * depthAxis;
  vec3 local = axis.xyz + radius * radial;
  vec3 dt = pathD + (s * spanD + c * depthD) * radius;
  vec3 da = (c * span.xyz - s * depthAxis) * radius + radial * (dr * seam);
  vec3 n = normalize(cross(dt, da)) * (1. - 2. * inner);
  if (abs(profile.z) > .5) n = normalize(cross(dt, radial)) * -profile.z;
  vN = normalMatrix * n;
  vec4 v = modelViewMatrix * vec4(local, 1.);
  vView = -v.xyz;
  vUv = vec4(theta, arc, inner, abs(profile.z));
  vRelief = vec4(mix(.4,rib,seam), band, activity, t);
  gl_Position = projectionMatrix * v;
}
`

const fragmentShader = /* glsl */ `
uniform float part;
uniform float opening;
uniform float attention;
uniform float nextLight;
uniform float chosen;
uniform sampler2D cloth;
varying vec3 vN;
varying vec3 vView;
varying vec4 vUv;
varying vec4 vRelief;

void main() {
  float u = vUv.x * .15915494, l = vUv.y;
  float inner = vUv.z, rim = vUv.w;
  float rib = vRelief.x, band = vRelief.y, wave = vRelief.z;
  float t = vRelief.w;
  float stomach = step(.5,part) * (1. - step(1.5,part));
  float gastric = stomach * smoothstep(.015,.28,t) * (1. - smoothstep(.7,.96,t));
  float esophageal = (1. - step(.5,part)) * (1. - smoothstep(.76,1.,t));
  vec2 tissue = vec2(u, l * .19 + .024 * sin(6.2831853 * u));
  // Distort the fine striations with a lower-frequency tissue field. The two
  // branched networks are seen at different depths with different contrasts.
  float clouds = texture2D(cloth, tissue * vec2(2.,1.3)).g;
  vec2 st = tissue + vec2(.041,-.033) * (clouds - .58);
  vec3 serosal = texture2D(cloth, st).rgb;
  vec3 gastricBed = texture2D(cloth, st * vec2(3.,1.54)).rgb;
  vec3 threads = mix(serosal, gastricBed, gastric);
  vec3 weave = texture2D(cloth, vec2(st.y,st.x) * vec2(3.1,4.) + vec2(.1,.25)).rgb;
  vec3 grain = texture2D(cloth, st * vec2(13.,7.8)).rgb;
  float fibre = .52 * (threads.g-.57) + .33 * (weave.g-.57) + .15 * (grain.g-.57);
  vec3 n = normalize(vN);
  vec3 eye = normalize(vView);
  vec3 dx = dFdx(-vView), dy = dFdy(-vView);
  vec3 face = normalize(cross(dx,dy));
  face *= dot(face, n) < 0. ? -1. : 1.;
  n = normalize(mix(n, face, part > 1.5 ? .23 : .19));
  if (dot(n, eye) < 0.) n = -n;
  // Surface-gradient bump mapping in view space. These ridges follow the
  // swollen wall rather than moving over it when the camera or cut changes.
  float ridges = sin(128. * st.x + 2.2 * sin(16. * st.y) + 7. * fibre);
  float height = (.037 * fibre + .008 * (grain.g-.5) + .008 * threads.r +
                  .004 * threads.b + .0015 * ridges) * (1. - .7 * rim);
  vec3 r1 = cross(dy,n), r2 = cross(n,dx);
  float det = dot(dx,r1);
  vec3 slope = (r1*dFdx(height) + r2*dFdy(height)) * sign(det) / max(abs(det), 1.e-9);
  n = normalize(n - slope * inversesqrt(1. + 9. * dot(slope,slope)));

  vec3 outside = mix(vec3(.48, .099, .081), vec3(.40, .073, .081), esophageal);
  vec3 lining = mix(vec3(.454, .103, .063), vec3(.475, .103, .087), esophageal);
  float intestinal = smoothstep(.879,.995,t) * stomach + step(1.5,part);
  outside = mix(outside,vec3(.52, .144, .095),intestinal);
  lining = mix(lining,vec3(.53, .16, .073),intestinal);
  if (part > 2.5) {
    outside = mix(vec3(.384, .13, .126), vec3(.74, .41, .215), band * .58);
    lining = vec3(.411, .124, .083);
  }
  vec3 tissueColor = mix(outside, lining, inner);
  float vascular = (1. - inner * .33) * (1. - rim);
  tissueColor = mix(tissueColor, vec3(.154, .009, .023), min(1.,threads.r + .6 * weave.r) * vascular * .81);
  tissueColor = mix(tissueColor, vec3(.071, .052, .11), min(1.,threads.b + .32 * weave.b) * vascular * .68);
  tissueColor *= vec3(1.) + vec3(.72,1.37,1.66) * fibre + .24 * (clouds - .52) - .08 * grain.r;
  float relief = part > 2.5 ? 1. - .37 * rib : mix(1., .57 + .52 * sqrt(max(0.,rib)), inner);
  float cavity = mix(1., .68 + .23 * opening + .086 * cos(vUv.x), inner);
  tissueColor *= relief * cavity;
  if (rim > .5) {
    if (opening < .001) discard;
    // Serosa, smooth muscle, submucosa and the folded luminal surface.
    float h = inner + .017 * sin(l * 20.);
    tissueColor = mix(vec3(.89, .51, .303), vec3(.53, .127, .075), smoothstep(.07, .15, h));
    tissueColor = mix(tissueColor, vec3(.93, .616, .367), smoothstep(.46, .53, h));
    tissueColor = mix(tissueColor, vec3(.67, .222, .16), smoothstep(.71, .82, h));
    tissueColor *= .81 + .12 * sin(61. * h + 1.6 * sin(l * 16.)) + .27 * fibre;
    tissueColor = mix(tissueColor, vec3(.19,.028,.014), .68 * weave.r);
  }
  vec3 key = normalize(mat3(viewMatrix) * vec3(-4., 7., 5.));
  vec3 edge = normalize(mat3(viewMatrix) * vec3(4., 3., -4.));
  float k = clamp((dot(n, key) + .46) / 1.46, 0., 1.);
  float rimLight = max(0., dot(n, edge));
  float fresnel = pow(max(1. - abs(dot(n, eye)), 0.), 2.65);
  float glint = max(dot(n, normalize(key + eye)), 0.);
  float second = max(dot(n, normalize(edge + eye)), 0.);
  float damp = mix(.36, .48, inner) * (1. - .81 * rim);
  float q = 1. + .63 * (threads.g - .57);
  vec3 color = tissueColor * (vec3(.36, .355, .43) + vec3(1.13, .962, .85) * k
                              + vec3(.42, .51, .71) * rimLight);
  color += vec3(.128, .017, .008) * (1. - k) * (1. - k) * (.39 + fresnel);
  vec3 reflection = reflect(-eye,n);
  float strip = exp(-170. * pow(abs(reflection.y - .33),2.)) * smoothstep(.56,.92,reflection.z);
  color += damp * (vec3(1., .925, .818) * (.27 * pow(glint, 16.) + 1.52 * pow(glint, 184. * q) + .3 * strip)
                 + vec3(.78, .875, 1.) * (.89 * pow(second, 78.) + .29 * fresnel));
  color += vec3(.19, .083, .016) * (wave * .35 + chosen * (.33 + fresnel));
  float ramp = part < .5 ? smoothstep(.77,1.,t) : stomach * smoothstep(.74,.982,t);
  color *= mix(attention,nextLight,ramp);
  gl_FragColor = vec4(color, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export function tissueWall(name: Part, rows: Section[], sides: number, texture: Texture) {
  const kind = { esophagus: 0, stomach: 1, pylorus: 1, intestine: 2, colon: 3 }[name]
  const uniforms = {
    cloth: { value: texture }, part: { value: kind }, opening: { value: 0 },
    clock: { value: 0 }, progress: { value: 0 }, attention: { value: 1 }, nextLight: { value: 1 }, chosen: { value: 0 },
  }
  const material = new ShaderMaterial({ uniforms, side: DoubleSide, vertexShader, fragmentShader })
  const mesh = new Mesh(layerGeometry(rows, sides), material)
  mesh.name = 'digestion-' + name
  mesh.userData.inspect = name
  // The shader moves the section lips. Ignore CPU hits on the removed wedge
  // so the food, instead of a missing front surface, receives the tap.
  const cast = mesh.raycast
  mesh.raycast = function (ray, hits) {
    const start = hits.length
    cast.call(this, ray, hits)
    const opening = uniforms.opening.value
    const profile = this.geometry.attributes.profile
    for (let i = hits.length - 1; i >= start; i--) {
      const face = hits[i].face
      if (!face) continue
      const angle = profile.getX(face.a)
      if (profile.getZ(face.a) || Math.min(angle, 1 - angle) * Math.PI * 2 < opening * .96) hits.splice(i, 1)
    }
  }
  const set = (time: number, progress: number, cut: number, attention: number, focus: string | null, next = attention) => {
    uniforms.clock.value = time
    uniforms.progress.value = progress
    uniforms.opening.value = cut
    uniforms.attention.value = attention
    uniforms.nextLight.value = next
    uniforms.chosen.value = focus === name ? 1 : 0
  }
  return { mesh, set }
}
