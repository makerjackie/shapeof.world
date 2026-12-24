import * as T from 'three'

/** Numbers every shader shares. Time of day, wind, lamps and how far the ink has turned into a living place. */
export type Look = ReturnType<typeof look>
export const look = () => ({
  uTime: { value: 0 },
  /** 0 by day, 1 when the lamps are lit. */
  uNight: { value: 0 },
  uSun: { value: new T.Vector3(0.6, 0.5, 0.4) }, uSunColor: { value: new T.Color('#fff0d2') },
  uSilk: { value: new T.Color('#d6bd8a') }, uHigh: { value: new T.Color('#e4d2a8') }, uInk: { value: new T.Color('#2a2018') }, uWaterColor: { value: new T.Color('#9a8c5e') },
  /** Colour spreads from a point: x, z, radius, softness. Outside it the world is still the painting. */
  uSpread: { value: new T.Vector4(0, 0, 0, 30) },
  uMist: { value: 1 }, uFar: { value: 170 },
  uLamps: { value: null as T.Texture | null }, uSigns: { value: null as T.Texture | null }, uNoise: { value: null as T.Texture | null },
  uLampBox: { value: new T.Vector4(-330, -120, 440, 240) },
  /** Half a hand's width, measured on the shadow map. */
  uPenumbra: { value: 0.0016 },
})

export const COMMON = /* glsl */`
uniform float uTime, uNight, uMist, uFar; uniform vec3 uSun, uSunColor, uSilk, uHigh, uInk, uWaterColor; uniform vec4 uSpread, uLampBox;
uniform sampler2D uLamps, uSigns, uNoise;
float grain(vec2 p) { return texture2D(uNoise, p).r; }
float cloudy(vec2 p) { return texture2D(uNoise, p).g; }
/** 1 where the world is alive, 0 where it is still ink on silk. */
float alive(vec3 w) { float d = length(w.xz - uSpread.xy) + (cloudy(w.xz * .011) - .5) * uSpread.w * 1.3 + w.y * .25; return 1. - smoothstep(uSpread.z - uSpread.w, uSpread.z, d); }
vec3 skyAt(vec3 d) {
  float up = clamp(d.y, 0., 1.), s = max(0., dot(normalize(d), uSun));
  vec3 c = mix(uSilk, uHigh, smoothstep(0., .36, up));
  float cl = cloudy(d.xz / (abs(d.y) + .28) * .07 + uTime * .0006);
  c = mix(c, c * mix(1.07, 1.35, uNight * .4), smoothstep(.5, .78, cl) * .55 * (1. - uNight * .3));
  c += uSunColor * (pow(s, 7.) * .16 + pow(s, 60.) * .34) * (1. - uNight * .75);
  return c;
}`

const PATTERN = /* glsl */`
${COMMON}
varying vec4 vKind; varying vec3 vAt; varying vec3 vFacing;
#ifdef FOLK
varying vec3 vTrim; uniform sampler2D uFaces, uCloth;
#endif
float rule(float x, float w) { float f = fwidth(x); float d = abs(fract(x - .5) - .5); return (1. - smoothstep(w, w + f * 1.3, d)) * (1. - smoothstep(.12, .36, f)); }
/** One brush habit per material. Returns the wash; glow is light given off after dark. */
vec3 brushwork(vec3 base, vec4 k, vec3 w, inout vec3 glow, inout float cut) {
  int kind = int(k.z + .5); vec2 p = k.xy; float id = k.w;
  float mott = cloudy(w.xz * .035 + w.y * .05 + id), fine = grain(p * .21 + id);
  vec3 c = base * (.84 + .3 * mott);
  if (kind == 1) {
    float row = p.y / .34, col = p.x / .36 + .5 * mod(floor(row), 2.);
    float arc = fract(row) - .22 * pow(abs(fract(col) - .5) * 2., 2.);
    float edge = fwidth(row); float lip = (1. - smoothstep(.0, .1 + edge, abs(arc - .06))) * (1. - smoothstep(.2, .55, edge));
    c *= .9 + .22 * grain(vec2(floor(col), floor(row)) * .117 + id); c *= 1. - .5 * lip - .28 * rule(col, .05); c *= .92 + .16 * smoothstep(.0, 1., fract(row));
  } else if (kind == 2) {
    // Boards: each its own tone and grain, a dark seam, now and then a knot.
    float row = floor(p.y / .27), own = fract(sin(row * 12.9898 + id * 78.233) * 43758.5453), near_ = 1. - smoothstep(.006, .03, fwidth(p.y)); float g = grain(vec2(p.x * .05 + own * 7., p.y * 1.3) + id), f = grain(vec2(p.x * .19 + own * 3., p.y * 5.1));
    c *= (.78 + .4 * g) * mix(1., .84 + .3 * own, 1. - smoothstep(.08, .3, fwidth(p.y))) * (1. - .22 * smoothstep(.52, .8, f) * near_); c *= 1. - .4 * rule(p.y / .27, .035);
    if (near_ > .01) { float at = p.x / 1.9 + own * 5., cell = floor(at), k = fract(sin(cell * 41.3 + row * 17.7 + id * 9.1) * 9631.7); if (k > .66) { vec2 q = vec2((fract(at) - .3 - .4 * fract(k * 7.)) * 1.9 / .075, (fract(p.y / .27) - .3 - .4 * fract(k * 13.)) * .27 / .032); float d = length(q); c *= 1. - near_ * (.5 * (1. - smoothstep(.35, .8, d)) + .22 * (1. - smoothstep(1., 2.1, d)) * (.5 + .5 * sin(d * 11.))); } }
  }
  else if (kind == 3) { c *= .9 + .2 * cloudy(p * .09 + id); c = mix(c, c * vec3(.8, .74, .62), smoothstep(.55, .85, cloudy(vec2(p.x * .06, p.y * .02) + id)) * .7); }
  else if (kind == 4) { vec2 q = mat2(.707, .707, -.707, .707) * p / .16; float a = rule(q.x, .09), b = rule(q.y, .09), s = step(.5, fract((floor(q.x) + floor(q.y)) * .5)); c *= .86 + .2 * s * (1. - smoothstep(.2, .7, fwidth(q.x))); c *= 1. - .34 * max(a, b); c *= .85 + .3 * fine; }
  else if (kind == 5) {
    float bar = max(rule(p.x / .19, .13), rule(p.y / .19, .13)); float lit = step(.28, id);
    vec3 paper = base * (.92 + .16 * mott); c = mix(paper, vec3(.16, .09, .05), bar * .85);
    glow += (1. - bar * .85) * lit * vec3(1.5, .72, .24) * (.55 + .45 * cloudy(p * .13 + id)) * uNight;
  } else if (kind == 6) { float row = p.y / .32; float col = p.x / .74 + .5 * mod(floor(row), 2.); c *= .88 + .24 * grain(vec2(floor(col), floor(row)) * .137 + id); c *= 1. - .42 * max(rule(row, .035), rule(col, .018)); }
  else if (kind == 7) { vec4 s = texture2D(uSigns, p); if (s.a < .5) cut = 1.; c = s.rgb * s.rgb; glow += c * vec3(1.1, .55, .2) * uNight * .75; }
  else if (kind == 8) { c *= .86 + .2 * sin(p.x * 9. + id * 30. + p.y * 1.4) * .5 + .1 * fine; }
  else if (kind == 9) { float in_ = .5 + .5 * cloudy(p * .16 + id); c = base * (.7 + .4 * in_); glow += mix(vec3(1.1, .46, .13), base * vec3(5., 3.4, 2.4), .45) * in_ * uNight * step(.12, id); }
  else if (kind == 10) { float r = grain(vec2(p.x * 1.1, p.y * .16) + id); c *= .5 + .9 * smoothstep(.25, .75, r); }
  else if (kind == 11) { c *= 1. - .4 * rule(p.x, .05); c *= .8 + .28 * p.y; }
  else if (kind == 12) {
    float n = cloudy(w.xz * .022), m = cloudy(w.xz * .11 + 3.1); c = base * (.82 + .24 * n + .16 * m);
    float dab = grain(w.xz * vec2(.09, .4)); float near_ = 1. - smoothstep(24., 110., length(w - cameraPosition)); c *= 1. - .16 * smoothstep(.63, .72, dab) * near_;
    // Cart ruts and scuffed earth down the middle of the road.
    float off = p.x + (cloudy(vec2(p.y * .009, .3)) - .5) * 3.2, rut = 0.; for (int i = 0; i < 3; i++) { float at = float(i) * 1.9 - 2.4, d = min(abs(off - at), abs(off - at - 1.84)); rut = max(rut, (1. - smoothstep(.05, .2, d)) * smoothstep(.38, .6, cloudy(vec2(p.y * .013 + float(i) * .31, .7)))); }
    c *= 1. - .3 * rut * near_; c *= 1. + .1 * (1. - smoothstep(1., 4.5, abs(p.x))) * smoothstep(.4, .7, grain(w.xz * .05));
    // The town wall: grass holds on where it can, and rain has cut down to the beaten layers between.
    float bank = smoothstep(.12, .3, 1. - normalize(vFacing).y) * (1. - smoothstep(13., 15., abs(w.x + 186.)));
    if (bank > 0.) {
      vec3 n = abs(normalize(vFacing)); float run = n.z > n.x ? w.x : w.z, turn = smoothstep(0., .35, abs(n.z - n.x)), gully = mix(.5, grain(vec2(run * .085, w.y * .009 + .37)), turn), bare = smoothstep(.50, .61, .62 * cloudy(vec2((w.x + w.z) * .021, w.y * .034 + .2)) + .38 * gully);
      vec3 soil = vec3(.47, .365, .235) * (.74 + .34 * grain(vec2(run * .31, w.y * .55)) + .22 * gully); soil *= 1. - .16 * rule(w.y / .42 + 1.3 * cloudy(vec2(run * .045, .1)), .05) * smoothstep(.45, .6, cloudy(vec2(run * .09, w.y * .2)));
      c = mix(c * (.80 + .34 * grain(vec2(run * .19, w.y * .16))), soil, bare * .85 * bank); c *= 1. - .3 * bank * turn * smoothstep(.60, .70, grain(vec2(run * .043 + .5, w.y * .006)));
    }
  } else if (kind == 13) {
    // Thin bricks laid on the slant, drawn by hand: the courses waver, no two bricks match, and patches have worn back to the earth behind.
    float l = (p.x * .62 + p.y + .34 * (cloudy(p * .045 + id) - .5) + .05 * (cloudy(p * .31 + id) - .5)) / .172, row = floor(l), a = (p.x - .62 * p.y) / 1.18 / .43 + .5 * mod(row, 2.) + .5 * grain(vec2(row * .173, id));
    float worn = smoothstep(.57, .68, .72 * cloudy(p * .052 + id * 3.7) + .28 * grain(p * .11 + id)), near_ = 1. - smoothstep(.12, .5, fwidth(l)), press = .45 + 1.1 * grain(vec2(p.x * .07, row * .19 + id));
    c *= mix(1., .80 + .40 * grain(vec2(floor(a) * .137 + id, row * .231)), near_ * (1. - worn)); c = mix(c, vec3(.60, .475, .315) * (.8 + .36 * fine), worn * .55);
    c *= 1. - .46 * rule(l, .075) * press * (1. - .75 * worn); c *= 1. - .30 * rule(a, .035) * near_ * (1. - worn) * press;
    c *= (.90 + .2 * fine) * (1. - .22 * smoothstep(1.6, .1, p.y + cloudy(p * .1) * .8)) * (1. - .20 * smoothstep(.56, .74, grain(vec2(p.x * .13 + id, p.y * .006))) * smoothstep(2., 8., p.y));
  }
  else if (kind == 21) { float near_ = 1. - smoothstep(.006, .03, fwidth(p.y)); c *= .76 + .42 * grain(vec2(p.x * .045 + id * 3., p.y * .9 + id * 5.)); c *= 1. - .16 * smoothstep(.5, .8, grain(vec2(p.x * .15, p.y * 4.3 + id))) * near_; c *= 1. - .5 * smoothstep(.70, .76, grain(vec2(p.x * .017 + id, p.y * 1.9 + id * 9.))) * near_; }
  else if (kind == 22) {
    float row = p.y / .118, i = floor(row), t = fract(row), w_ = fwidth(row), show = 1. - smoothstep(.22, .6, w_), own = fract(sin(i * 12.9898 + floor(p.x / 2.62) * 4.1 + id * 78.233) * 43758.5453);
    c *= .8 + .34 * grain(vec2(p.x * .05 + own * 7., p.y * 1.7) + id); c *= mix(.72, (.84 + .26 * own) * (.80 + .34 * smoothstep(.12, .95, t)) * (1. - .78 * (1. - smoothstep(.09, .15 + w_, t))), show);
  }
  #ifdef FOLK
  else if (kind == 14) c = base * (.97 + .06 * fine);
  else if (kind == 15) { vec3 s = texture2D(uCloth, p).rgb; c = mix(mix(base, vTrim, s.g), vec3(.70, .60, .42), s.b) * (.93 + .14 * cloudy(p * 1.7 + id)); c *= s.r * s.r * 1.17; }
  else if (kind == 16) { vec3 s = texture2D(uFaces, p).rgb; c = s * s; }
  else if (kind == 17) { float g = grain(vec2(p.x * 2.1, p.y * .12) + id); c = base * (.62 + .9 * g); }
  else if (kind == 18) { vec2 q = p / vec2(.115, .15); q.x += .5 * mod(floor(q.y), 2.); c = base * (.82 + .3 * grain(floor(q) * .137 + id)); c *= 1. - .55 * max(rule(q.x, .03), rule(q.y, .03)); }
  else if (kind == 19) { c = base * (.86 + .3 * fine); }
  else if (kind == 20) {
    // Thin silk: pale, light comes through it, and it gathers darker where a fold turns away. A narrow hem.
    float turned = 1. - abs(dot(normalize(vFacing), normalize(cameraPosition - w))); c = mix(base, vec3(.90, .84, .70), .62) * (1.12 - .34 * turned * turned) * (.95 + .07 * fine); c *= 1. - .3 * rule((p.y - .282) / 4., .0004);
  }
  #endif
  return c;
}`
const LAMPLIGHT = /* glsl */`
vec3 lamplight(vec3 w, vec3 n) { vec3 l = texture2D(uLamps, (w.xz - uLampBox.xy) / uLampBox.zw).rgb; float lamp = l.r * l.r * 4.2; l = vec3(1., .5, .19) * lamp / (1. + .8 * lamp); return l * uNight * (exp(-pow(max(0., w.y - 4.4) * .3, 2.)) * (.72 + .28 * (1. - abs(n.y)))); }`

/** Skeletons, sizes and places of the people: one row of numbers per moment of each act, one row of colours per person. */
const FOLK_VERTEX = /* glsl */`
attribute vec4 aTone, aJoint, aWeight, iA, iB, iC, iD; uniform highp sampler2D uBones, uLooks; varying vec3 vTrim;
mat4 qmBones() {
  int n = int(iB.w + .5), base = int(iB.z + .5); float f = iB.y * float(n); int a = int(f); float t = f - float(a); a = a % n; int b = base + (a + 1) % n; a += base; vec4 r0 = vec4(0.), r1 = vec4(0.), r2 = vec4(0.);
  for (int i = 0; i < 4; i++) { float w = aWeight[i]; if (w < .004) continue; int j = int(aJoint[i] + .5) * 3; r0 += w * mix(texelFetch(uBones, ivec2(j, a), 0), texelFetch(uBones, ivec2(j, b), 0), t); r1 += w * mix(texelFetch(uBones, ivec2(j + 1, a), 0), texelFetch(uBones, ivec2(j + 1, b), 0), t); r2 += w * mix(texelFetch(uBones, ivec2(j + 2, a), 0), texelFetch(uBones, ivec2(j + 2, b), 0), t); }
  return transpose(mat4(r0, r1, r2, vec4(0., 0., 0., 1.)));
}
vec3 qmPlace(vec3 p) { p *= iB.x; float low = 1. - smoothstep(.3, 1.1, p.y / iB.x); p.y += (iC.y * p.z + iC.z * p.x) * low; float c = cos(iA.w), s = sin(iA.w); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + iA.xyz; }
vec3 qmTurn(vec3 n) { float c = cos(iA.w), s = sin(iA.w); return vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s); }`

/** Shadows on people. Sunlight through a tree has no hard spots, and a face or a fold is too small a thing for the noise that softens the edge of a roof. */
const FOLK_SHADOW = (taps: 5 | 9) => /* glsl */`
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
uniform float uPenumbra;
float qmShadow(sampler2DShadow map, vec2 size, float share, float bias, float radius, vec4 at) {
  vec3 p = at.xyz / at.w; p.z += bias; if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1.) return 1.; float s = 0.;
  ${taps === 9 ? 'for (int i = 0; i < 9; i++) s += texture(map, vec3(p.xy + vec2(float(i % 3 - 1), float(i / 3 - 1)) * uPenumbra, p.z)) * (i == 4 ? .2 : .1);' : 'for (int i = 0; i < 4; i++) s += texture(map, vec3(p.xy + vec2(float(i & 1) * 2. - 1., float(i >> 1) * 2. - 1.) * uPenumbra * .8, p.z)) * .2; s += texture(map, p) * .2;'}
  return mix(1., s, share);
}
#define getShadow qmShadow
#endif`
export type PaintOptions = { /** Wider, finer shadows on people. */ fine?: boolean; figure?: boolean; twigs?: T.Texture; double?: boolean; sway?: number; /** Signs and thin silk: painted edges cut out, at some cost. */ holes?: boolean }
/** Lit by one sun, one sky and the lamps, then handed to the ink pass with its outline number. */
export function paint(shared: Look, { figure, fine, twigs, double, holes, sway = 0 }: PaintOptions = {}): T.MeshLambertMaterial {
  const m = new T.MeshLambertMaterial({ side: double ? T.DoubleSide : T.FrontSide })
  if (twigs) { m.map = twigs; m.alphaTest = 0.36; m.alphaToCoverage = true }
  const folk = { uBones: { value: null as T.Texture | null }, uLooks: { value: null as T.Texture | null }, uFaces: { value: null as T.Texture | null }, uCloth: { value: null as T.Texture | null } }
  if (figure) {
    m.defines = { ...m.defines, FOLK: 1 }; m.userData.folk = folk; const d = new T.MeshDepthMaterial({ side: T.DoubleSide }); m.userData.depth = d; m.addEventListener('dispose', () => d.dispose())
    d.onBeforeCompile = s => { Object.assign(s.uniforms, folk); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FOLK_VERTEX}`).replace('#include <begin_vertex>', // The plain figure that throws the shadow is kept inside the finer one that is seen, or it would spot it.
      'vec3 transformed = qmPlace((qmBones() * vec4(position + iD.xyz - normal * (iD.w > .5 ? .024 : .01), 1.)).xyz); vTrim = vec3(0.);') }
  }
  m.customProgramCacheKey = () => `qm-${!!figure}-${!!fine}-${!!twigs}-${!!holes}-${sway}`
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, figure ? folk : {})
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aKind; varying vec4 vKind; varying vec3 vAt, vFacing, vTone; uniform float uTime;
      ${figure ? FOLK_VERTEX : 'attribute vec3 color;'}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      ${figure ? 'mat4 qmB = qmBones(); objectNormal = qmTurn(mat3(qmB) * objectNormal); if (dot(objectNormal, objectNormal) < 1e-4) objectNormal = vec3(0., 1., 0.);' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${figure ? `transformed = qmPlace((qmB * vec4(position + iD.xyz, 1.)).xyz); vTone = aTone.rgb / 255.; vTone *= vTone; int who = int(iC.x + .5); if (aTone.w < 8.) vTone *= texelFetch(uLooks, ivec2(int(aTone.w + .5), who), 0).rgb; vTrim = texelFetch(uLooks, ivec2(3, who), 0).rgb;` : 'vTone = color * color;'}
      vKind = aKind;${figure ? ' vKind.w = fract(aKind.w + iC.w);' : ''}
      #ifdef USE_INSTANCING
        vec4 qmAt = modelMatrix * instanceMatrix * vec4(transformed, 1.); vKind.w = fract(vKind.w + float(gl_InstanceID) * .381966);
      #else
        vec4 qmAt = modelMatrix * vec4(transformed, 1.);
      #endif
      ${figure ? '' : `if (aKind.z > 7.5 && aKind.z < 8.5) transformed += objectNormal * sin(uTime * 2.1 + qmAt.x * .7 + aKind.y * 2.4) * .05 * aKind.y;`}
      ${sway ? `transformed.xz += vec2(sin(uTime * .9 + qmAt.x * .21 + qmAt.y * .3), cos(uTime * .7 + qmAt.z * .23)) * ${sway.toFixed(3)} * color.g * smoothstep(1.5, 9., transformed.y);` : ''}
      vAt = qmAt.xyz;`)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n vFacing = inverseTransformDirection(transformedNormal, viewMatrix);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n layout(location = 1) out highp vec4 gInfo;\n varying vec3 vTone;\n ${PATTERN} ${LAMPLIGHT}`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>${figure ? FOLK_SHADOW(fine ? 9 : 5) : ''}`)
      .replace('#include <color_fragment>', `
      vec3 glow = vec3(0.); float cut = 0.;
      ${twigs ? 'diffuseColor.rgb *= vTone * vec3(1.62, 1.6, 1.36) * (.8 + .4 * cloudy(vAt.xz * .05));' : 'diffuseColor.rgb = brushwork(vTone, vKind, vAt, glow, cut);'}${holes ? ' if (cut > .5) discard;' : ''}`)
      .replace('#include <opaque_fragment>', `
      vec3 facing = normalize(vFacing) * (gl_FrontFacing ? 1. : -1.);
      ${twigs ? 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * (ambientLightColor * RECIPROCAL_PI + uSunColor * .42 * (1. - uNight)), .6);' : ''}
      outgoingLight += diffuseColor.rgb * lamplight(vAt, facing);
      outgoingLight += glow;
      float live = alive(vAt);
      // The painter knew no cast shadows: outside the living part only the wash remains.
      outgoingLight = mix(diffuseColor.rgb * mix(vec3(1.02), uSilk * 1.1, uNight * .8) + glow * .35, outgoingLight, live);
      #include <opaque_fragment>
      gInfo = vec4(facing * .5 + .5, ${twigs ? '1.' : '.02 + .94 * fract(vKind.w)'});`)
  }
  return m
}

/** Soft blots and grain, one small tile used everywhere. */
export function noise(random: () => number): T.DataTexture {
  const n = 256, out = new Uint8Array(n * n * 4), grid = (cells: number) => { const g = Float32Array.from({ length: cells * cells }, random); return (x: number, y: number) => { const fx = x * cells, fy = y * cells, i = Math.floor(fx), j = Math.floor(fy), s = (t: number) => t * t * (3 - 2 * t), u = s(fx - i), w = s(fy - j), at = (a: number, b: number) => g[((b % cells) + cells) % cells * cells + ((a % cells) + cells) % cells]!; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w } }
  const a = grid(4), b = grid(8), c = grid(16), d = grid(32), e = grid(64), f = grid(128)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, w = y / n, k = (y * n + x) * 4, soft = a(u, w) * 0.42 + b(u, w) * 0.27 + c(u, w) * 0.16 + d(u, w) * 0.1 + e(u, w) * 0.05, rough = d(u, w) * 0.3 + e(u, w) * 0.4 + f(u, w) * 0.3
    out[k] = Math.max(0, Math.min(255, (rough - 0.5) * 380 + 128)); out[k + 1] = Math.max(0, Math.min(255, (soft - 0.5) * 420 + 128)); out[k + 2] = random() * 255; out[k + 3] = 255
  }
  const t = new T.DataTexture(out, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}

export type Lamp = { x: number; z: number; r: number; k: number }
/** Where lamplight falls on the town, seen from above. */
export function lampMap(lamps: readonly Lamp[], box: T.Vector4): T.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 1408; canvas.height = 768; const c = canvas.getContext('2d')!, sx = canvas.width / box.z, sz = canvas.height / box.w
  c.fillStyle = '#000'; c.fillRect(0, 0, canvas.width, canvas.height); c.globalCompositeOperation = 'lighter'
  for (const l of lamps) { const x = (l.x - box.x) * sx, y = (l.z - box.y) * sz, r = l.r * sx, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,178,92,${l.k})`); g.addColorStop(0.25, `rgba(255,150,66,${l.k * 0.6})`); g.addColorStop(0.6, `rgba(230,104,36,${l.k * 0.2})`); g.addColorStop(1, 'rgba(180,60,10,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }
  const t = new T.CanvasTexture(canvas); t.flipY = false; t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; return t
}

/** A fan of shoots, drawn with a dry brush: the pollarded willows of the painting. */
export function twigTexture(random: () => number, leafy: number): T.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512; const c = canvas.getContext('2d')!
  c.lineCap = 'round'
  const shoot = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const n = 10; let px = x, py = y, t = a; const curl = (random() - 0.5) * 0.09
    for (let i = 0; i < n; i++) {
      const nx = px + Math.cos(t) * len / n, ny = py + Math.sin(t) * len / n; c.lineWidth = Math.max(1.1, w * (1 - i / n)); c.strokeStyle = `rgba(${58 + random() * 16 | 0},${48 + random() * 12 | 0},${36},1)`; c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke()
      if (depth > 0 && i > 1 && random() < 0.42) shoot(nx, ny, t + (random() < 0.5 ? -1 : 1) * (0.16 + random() * 0.4), len * (0.3 + random() * 0.32), w * 0.6, depth - 1)
      if (i > 2 && random() < leafy) { c.fillStyle = random() < 0.55 ? `rgba(${126 + random() * 40 | 0},${146 + random() * 34 | 0},${72 + random() * 26 | 0},1)` : `rgba(${92 + random() * 26 | 0},${120 + random() * 28 | 0},${74 + random() * 20 | 0},1)`; for (let k = 0; k < 2; k++) { c.save(); c.translate(nx + (random() - 0.5) * 7, ny + (random() - 0.5) * 7); c.rotate(t + (random() - 0.5) * 1.5); c.beginPath(); c.ellipse(0, 0, 5.4 + random() * 4, 1.7, 0, 0, 7); c.fill(); c.restore() } }
      px = nx; py = ny; t += curl
    }
  }
  for (let i = 0; i < 17; i++) { const f = i / 16 - 0.5; shoot(256 + f * 26, 508, -Math.PI / 2 + f * 1.55 + (random() - 0.5) * 0.1, 400 * (1 - Math.abs(f) * 0.3) * (0.8 + random() * 0.24), 4.6, 2) }
  // Spread the colour under the transparent pixels so the edges do not turn black.
  const image = c.getImageData(0, 0, 512, 512); for (let i = 0; i < image.data.length; i += 4) if (image.data[i + 3]! < 8) { image.data[i] = 78; image.data[i + 1] = 80; image.data[i + 2] = 50 }
  const t = new T.DataTexture(new Uint8Array(image.data.buffer), 512, 512); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.anisotropy = 4
  return t as unknown as T.CanvasTexture
}

/** The river: painted lines on silk that turn to moving water where the world is alive. */
export function waterMaterial(shared: Look, mirror: { uMirror: T.IUniform; uMirrorOn: T.IUniform; uMirrorAt: T.IUniform }): T.ShaderMaterial {
  return new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...shared, ...mirror },
    vertexShader: `varying vec3 vAt; varying vec4 vSeen; varying vec2 vFlow; attribute vec2 aFlow; uniform mat4 uMirrorAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; vFlow = aFlow; vSeen = uMirrorAt * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `layout(location = 1) out highp vec4 gInfo; ${COMMON} ${LAMPLIGHT}
      varying vec3 vAt; varying vec4 vSeen; varying vec2 vFlow; uniform sampler2D uMirror; uniform float uMirrorOn;
      vec2 ripple(vec2 p, float t) {
        // Each blot of the noise tile is read as a tilt, not as a height, so eight bits are enough.
        vec2 a = vec2(cloudy(p * vec2(.021, .06) + vec2(-t * .009, t * .002)), cloudy(p * vec2(.024, .052) + vec2(-t * .011, .37))), b = vec2(cloudy(p * vec2(.07, .17) + vec2(-t * .022, -t * .006)), cloudy(p * vec2(.061, .19) + vec2(-t * .026, .61)));
        return (a - .5) * .75 + (b - .5) * .55;
      }
      void main() {
        vec2 f = vFlow; float t = uTime, dist = length(vAt - cameraPosition);
        vec2 slope = ripple(f, t) / (1. + dist * .006);
        vec3 n = normalize(vec3(-slope.x * .3, 1., -slope.y * .3)), eye = normalize(cameraPosition - vAt);
        float fres = .05 + .95 * pow(1. - max(0., dot(eye, n)), 4.2);
        vec3 r = reflect(-eye, n); r.y = abs(r.y); vec3 sky = skyAt(r);
        vec2 uv = vSeen.xy / vSeen.w * .5 + .5 + slope * vec2(.02, .055); vec4 m = texture2D(uMirror, clamp(uv, .002, .998));
        vec3 back = mix(sky, m.rgb, m.a * uMirrorOn);
        vec3 body = uWaterColor * (.8 + .35 * cloudy(vAt.xz * .03)) * mix(1., .34, uNight);
        vec3 c = mix(body, back, clamp(fres * 1.15 + .12, 0., .92));
        vec3 hv = normalize(eye + uSun); c += uSunColor * pow(max(0., dot(n, hv)), 240.) * 1.6 * (1. - uNight * .7);
        c += lamplight(vAt + vec3(0., 1.5, 0.), n) * .16;
        // Net-like water lines, one brush stroke each, broken where the brush lifts.
        float q = f.y * .92 + (cloudy(f * vec2(.028, .05) + vec2(-t * .005, 0.)) - .5) * 9. + sin(f.x * .5 - t * .5) * .16, w = fwidth(q);
        float line = 1. - smoothstep(.05, .05 + w * 1.4, abs(fract(q) - .5) - .012); float lift = smoothstep(.44, .56, grain(vec2(f.x * .021 - t * .003, floor(q) * .137)));
        line *= lift * (1. - smoothstep(.18, .55, w));
        float live = alive(vAt);
        vec3 drawn = mix(uSilk, uHigh, .25) * (.86 + .1 * cloudy(vAt.xz * .02));
        c = mix(drawn, c, live); c = mix(c, uInk * 1.6 + c * .2, line * mix(.42, .2 * (1. - uNight * .7), live));
        gl_FragColor = vec4(c, 1.); gInfo = vec4(.5, 1., .5, 0.);
      }`,
  })
}
