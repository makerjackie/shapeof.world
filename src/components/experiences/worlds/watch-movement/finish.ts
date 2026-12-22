/**
 * Watchmaking finishes, computed from each part's own millimetres so they stay
 * sharp at any distance: no textures. A ground surface is a set of fine grooves;
 * it mirrors the studio in a fan across the groove, which is what makes stripes,
 * circles and spirals light up and move with the eye.
 */
import * as T from 'three'

type Grain = 'none' | 'perlage' | 'stripes' | 'spiral' | 'circle' | 'line' | 'ray' | 'band'
type Cloth = 'skin' | 'leather' | 'wool'
type Look = { color: string; rough: number; grain?: Grain; spread?: number; scratch?: number; gem?: boolean; metal?: number; cloth?: Cloth; glass?: boolean }
/** Set per part: how far it has dissolved, how far it steps back, how strongly it is pointed out. */
export type Tone = { fade: { value: number }; dim: { value: number }; glow: { value: number } }

const LOOKS: Record<string, Look> = {
  plate: { color: '#7d818b', rough: .25, grain: 'perlage', spread: .18, scratch: .5 },
  under: { color: '#9b9da2', rough: .25, grain: 'perlage', spread: .2, scratch: .5 },
  bridge: { color: '#d3d1cd', rough: .17, grain: 'stripes', spread: .3, scratch: .5 },
  bevel: { color: '#e4e2de', rough: .075 },
  satin: { color: '#a9a8a6', rough: .36 },
  snail: { color: '#d6d5d3', rough: .15, grain: 'spiral', spread: .3, scratch: .45 },
  steel: { color: '#cfd1d4', rough: .17, grain: 'circle', spread: .16, scratch: .35 },
  steelLine: { color: '#cdcfd3', rough: .17, grain: 'line', spread: .34, scratch: .4 },
  steelPolish: { color: '#dadcdf', rough: .085 },
  crown: { color: '#d6d4d0', rough: .13 },
  brass: { color: '#e0ad5c', rough: .19, grain: 'circle', spread: .26, scratch: .45 },
  brassPolish: { color: '#edbb66', rough: .1 },
  gold: { color: '#f3bd62', rough: .09 },
  blue: { color: '#2a55f0', rough: .14, grain: 'circle', spread: .12, scratch: .1 },
  blueEdge: { color: '#3f6cff', rough: .08 },
  blueDark: { color: '#070c26', rough: .4 },
  spring: { color: '#4a7dff', rough: .3 },
  ruby: { color: '#3a0008', rough: .04, gem: true, metal: 0 },
  // The outside of the watch.
  dial: { color: '#274f8f', rough: .27, grain: 'ray', spread: .34, scratch: .3, metal: .92 },
  dialSub: { color: '#1b3a6e', rough: .28, grain: 'circle', spread: .2, scratch: .5, metal: .92 },
  print: { color: '#eef1f4', rough: .6, metal: 0 },
  hand: { color: '#f8f5ee', rough: .26, metal: .45 },
  handDark: { color: '#cfcdc9', rough: .3, metal: .45 },
  flange: { color: '#1c2c48', rough: .35, metal: .8 },
  caseBrush: { color: '#c6c8cb', rough: .2, grain: 'band', spread: .3, scratch: .5 },
  caseSide: { color: '#c6c8cb', rough: .2, grain: 'band', spread: .3, scratch: .5 },
  caseTop: { color: '#cdcfd2', rough: .19, grain: 'line', spread: .3, scratch: .5 },
  caseRing: { color: '#c9cbce', rough: .19, grain: 'circle', spread: .24, scratch: .4 },
  caseInner: { color: '#6f7277', rough: .2, grain: 'circle', spread: .24, scratch: .4 },
  ink: { color: '#14161a', rough: .5, metal: 0 },
  glass: { color: '#000000', rough: .03, metal: 0, glass: true },
  leather: { color: '#6d3c22', rough: .52, metal: 0, cloth: 'leather' },
  lining: { color: '#a98461', rough: .8, metal: 0, cloth: 'leather' },
  thread: { color: '#e2cfae', rough: .8, metal: 0 },
  skin: { color: '#c98f6e', rough: .5, metal: 0, cloth: 'skin' },
  wool: { color: '#3a4250', rough: .95, metal: 0, cloth: 'wool' },
}

const GRAIN: Record<Grain, string> = {
  none: '',
  circle: 'float r = length(p); across = p / max(r, 1e-4); groove = r;',
  line: 'across = vec2(1., 0.); groove = p.x;',
  // Brushed outwards from the centre: a bright fan opens where the lamp stands and turns with the watch.
  ray: 'float r = length(p); across = vec2(-p.y, p.x) / max(r, 1e-4); groove = atan(p.y, p.x) * 7.;',
  // Brushed round the outside of the case.
  band: 'axial = 1.; groove = vPart.z;',
  // Double-snailed winding wheels: the grooves sweep out in arcs.
  spiral: `float r = length(p); vec2 o = p / max(r, 1e-4);
    float lean = r > uBand ? 1.02 : -.92, q = lean + (r > uBand ? .28 : -.4) * sin(r * .9);
    across = vec2(o.x * sin(q) - o.y * cos(q), o.y * sin(q) + o.x * cos(q));
    groove = atan(p.y, p.x) * 9. + r * lean * 1.6;`,
  // Geneva stripes: each pass of the wheel leaves arcs across its band.
  stripes: `float c = cos(.62), s = sin(.62); vec2 q = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
    float band = q.y / 1.34, f = fract(band) - .5, bend = f * 1.25;
    vec2 a = vec2(cos(bend), sin(bend)); across = vec2(c * a.x - s * a.y, s * a.x + c * a.y);
    groove = q.x + f * f * .84;
    shade = mix(.8, 1., smoothstep(0., .05, .5 - abs(f))); tilt = vec2(-s, c) * f * .035;`,
  // Perlage: overlapping spots, each later one covering the last.
  perlage: `vec2 cell = vec2(.5, .42), hub = p; float row0 = floor(p.y / cell.y);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      float row = row0 + float(j), odd = .5 * mod(row, 2.);
      vec2 h = vec2((floor(p.x / cell.x - odd) + float(i) + odd + .5) * cell.x, (row + .5) * cell.y);
      if (length(p - h) < .38) hub = h; }
  vec2 v = p - hub; float r = length(v); across = v / max(r, 1e-4); groove = r;
    shade = mix(.82, 1., smoothstep(.38, .34, r)) * mix(.86, 1., smoothstep(0., .06, r));`,
}

export const studio = { shadow: { value: 1 } }

/** Cells with soft walls, for skin lines and leather grain: distance to the nearest wall. */
const CELLS = `
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float walls(vec3 x) {
  vec3 i = floor(x), f = fract(x); float a = 9., b = 9.;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int n = -1; n <= 1; n++) {
    vec3 g = vec3(float(n), float(j), float(k)), d = g + hash3(i + g) - f; float r = dot(d, d);
    if (r < a) { b = a; a = r; } else if (r < b) b = r; }
  return sqrt(b) - sqrt(a);
}
float cloud(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); float v = 0.;
  for (int k = 0; k <= 1; k++) for (int j = 0; j <= 1; j++) for (int n = 0; n <= 1; n++) {
    vec3 g = vec3(float(n), float(j), float(k)); vec3 w = mix(1. - f, f, g); v += hash3(i + g).x * w.x * w.y * w.z; }
  return v;
}
vec3 bumped(vec3 n, float h) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px); float d = dot(px, a);
  vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g);
}`
/** Colour and relief of the soft materials, in millimetres. */
const CLOTHS: Record<Cloth, string> = {
  skin: `float px = length(fwidth(vPart)), near1 = smoothstep(.55, .12, px), near2 = smoothstep(1.1, .3, px);
    float mesh = walls(vPart * vec3(1.5, 1.8, 1.8)), folds = walls(vPart * vec3(.42, .17, .17) + cloud(vPart * .25) * .8);
    float blot = cloud(vPart * .11) - .5, spot = cloud(vPart * .5 + 7.) - .5;
    float vein = 1. - abs(cloud(vec3(vPart.x * .022, vPart.yz * .062) + 3.7) - .5) * 14.; vein = smoothstep(0., 1., vein) * smoothstep(.2, 1.2, vPart.x * -.01 + .9);
    float relief = min(mesh, .28) * .045 * near1 + min(folds, .16) * .1 * near2 + vein * .16;
    diffuseColor.rgb *= mix(vec3(1.), vec3(1.07, .86, .8), clamp(vTint.y * .8 + blot * .9, 0., 1.)) * (1. + spot * .12);
    diffuseColor.rgb *= mix(vec3(.62, .46, .42), vec3(1.04), smoothstep(.1, .62, vTint.x));
    diffuseColor.rgb *= mix(vec3(1.), vec3(.84, .93, 1.), vein * .55) * mix(.94, 1., smoothstep(0., .2, mesh) * near1 + 1. - near1);
    normal = bumped(normal, relief); roughnessFactor = .47 + spot * .12;`,
  leather: `float px = length(fwidth(vPart)), near1 = smoothstep(.4, .1, px); float g1 = walls(vPart * vec3(1.9, 1.9, 1.1)), g2 = cloud(vPart * .35);
    float edge = smoothstep(.0, .22, g1); diffuseColor.rgb *= mix(.72, 1.06, mix(1., edge, near1)) * (.86 + g2 * .28);
    normal = bumped(normal, min(g1, .3) * .1 * near1 + g2 * .1); roughnessFactor -= edge * .1 * near1;`,
  wool: `float turn = atan(vPart.z - 24., vPart.y) * 84. / 6.2831853, col = fract(turn) - .5, row = vPart.x / 1.5 + abs(col) * 1.1; float px = length(fwidth(vPart)), near1 = smoothstep(.8, .2, px);
    float loops = abs(fract(row) - .5) * 2., fuzz = cloud(vPart * vec3(5., 9., 9.)) - .5;
    diffuseColor.rgb *= mix(1., .5 + .65 * smoothstep(.05, .7, loops) * smoothstep(.5, .3, abs(col)), near1) * (1. + fuzz * .5);
    normal = bumped(normal, (smoothstep(0., .8, loops) * .22 + fuzz * .12) * near1);`,
}

function finish(name: string, look: Look): T.Material {
  const metal = look.metal ?? 1, tone: Tone = { fade: { value: 0 }, dim: { value: 0 }, glow: { value: 0 } }
  const material = new T.MeshPhysicalMaterial({ color: look.color, metalness: metal, roughness: look.rough, name })
  material.userData.tone = tone
  if (look.gem) { material.ior = 1.76; material.clearcoat = 0 }
  // Clear glass only adds what it mirrors.
  if (look.glass) { material.blending = T.AdditiveBlending; material.transparent = true; material.depthWrite = false; material.ior = 1.6 }
  if (look.cloth === 'skin') material.vertexColors = true
  if (look.cloth === 'wool') { material.sheen = .6; material.sheenRoughness = .6; material.sheenColor.set('#8fa0b8') }
  const grain = look.grain ?? 'none', cloth = look.cloth
  material.customProgramCacheKey = () => `watch-${grain}-${look.gem ? 'gem' : look.glass ? 'glass' : cloth ?? 'metal'}`
  material.onBeforeCompile = shader => {
    shader.uniforms.uSpread = { value: look.spread ?? 0 }
    shader.uniforms.uScratch = { value: look.scratch ?? 0 }
    shader.uniforms.uBand = { value: 2.55 }
    shader.uniforms.uShade = studio.shadow
    shader.uniforms.uFade = tone.fade; shader.uniforms.uDim = tone.dim; shader.uniforms.uGlow = tone.glow
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPart; varying vec3 vAxisX; varying vec3 vAxisY; varying vec3 vAxisZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position; vAxisX = normalize(normalMatrix * vec3(1., 0., 0.)); vAxisY = normalize(normalMatrix * vec3(0., 1., 0.)); vAxisZ = normalize(normalMatrix * vec3(0., 0., 1.));')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPart; varying vec3 vAxisX; varying vec3 vAxisY; varying vec3 vAxisZ;
uniform float uSpread, uScratch, uBand, uShade, uFade, uDim, uGlow;
float hash1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float line1(float x) { float i = floor(x), f = fract(x); return mix(hash1(i), hash1(i + 1.), f * f * (3. - 2. * f)); }
/** Scratches of three widths; each fades out before it can shimmer. */
float scratches(float g) {
  float w = fwidth(g), v = 0.;
  v += (line1(g * 16.) - .5) * smoothstep(.055, .02, w);
  v += (line1(g * 47. + 9.) - .5) * smoothstep(.019, .007, w);
  v += (line1(g * 140. + 31.) - .5) * smoothstep(.0065, .0024, w);
  return v;
}
${cloth ? CELLS : ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (uFade > .002 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uFade) discard;`)
      .replace('#include <color_fragment>', cloth === 'skin' ? 'vec3 vTint = vColor.rgb;' : '#include <color_fragment>')
      .replace('#include <normal_fragment_maps>', cloth ? `#include <normal_fragment_maps>\n${CLOTHS[cloth]}` : `#include <normal_fragment_maps>
vec2 p = vPart.xy, across = vec2(0.), tilt = vec2(0.); float groove = 0., shade = 1., axial = 0.;
${GRAIN[grain]}
vec3 fanDir = normalize(vAxisX * across.x + vAxisY * across.y + vAxisZ * axial + 1e-5);
float mark = scratches(groove) * uScratch;
${grain === 'none' ? '' : 'normal = normalize(normal + vAxisX * tilt.x + vAxisY * tilt.y + fanDir * mark * .11);'}
diffuseColor.rgb *= shade * (1. + mark * .3);`)
      .replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps
        .replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', look.gem
          ? `radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
             // Light that entered the stone, bounced inside and came back out red.
             vec3 inA = refract(-geometryViewDir, geometryNormal, 1. / 1.76);
             vec3 side = normalize(vec3(inA.y, -inA.x, .35) + sin(vPart * 5.1 + vPart.yzx * 2.3) * .55), back = reflect(inA, side), far = reflect(back, normalize(side.zxy + .2));
             vec3 glow = getIBLRadiance(-back, -back, .1) * .5 + getIBLRadiance(-far, -far, .16) * .4 + getIBLRadiance(-inA, -inA, .3) * .35;
             float g = dot(glow, vec3(.34)); g = g / (1. + g * .55);
             float rim = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 2.);
             totalEmissiveRadiance += (vec3(.95, .006, .05) * (.13 + g * .8) + vec3(1., .12, .18) * g * g * .5) * (1. - .5 * rim);`
          : grain === 'none'
            ? 'radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);'
            : `for (int k = -3; k <= 3; k++) { float t = float(k) / 3.;
              radiance += getIBLRadiance(geometryViewDir, normalize(geometryNormal + fanDir * t * uSpread), material.roughness + .03) * (.25 - .13 * abs(t)) * .807; }`))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  // Whatever hides the lamp also hides it from the mirror finish.
  DirectionalLightShadow lamp = directionalLightShadows[0];
  float lit = getShadow(directionalShadowMap[0], lamp.shadowMapSize, lamp.shadowIntensity, lamp.shadowBias, lamp.shadowRadius, vDirectionalShadowCoord[0]);
  reflectedLight.indirectSpecular *= mix(1., mix(.42, 1., lit), uShade);
  ${cloth ? 'reflectedLight.indirectDiffuse *= mix(.55, 1., lit);' : ''}
#endif
${cloth === 'skin' ? `// Light travels a little way under the skin and comes out red, most of all where it turns dark.
  float soft = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.333)), edge = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 2.);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.95, .2, .09) * (.035 + .16 * sqrt(max(soft, 0.)) * (1. - smoothstep(0., .5, soft)) + edge * .03);` : ''}`)
      .replace('#include <opaque_fragment>', `${look.glass ? '' : `outgoingLight *= 1. - uDim;
float facing = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.);
outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.32, 1.12, .78), uGlow) + vec3(1., .56, .17) * uGlow * (.035 + facing * .5);`}
#include <opaque_fragment>`)
  }
  return material
}

/** Every part gets its own copies, so it can dissolve, step back or light up on its own; the programs are shared. */
export function makeFinish(name: string): T.Material { return finish(name, LOOKS[name] ?? LOOKS.satin) }
export const toneOf = (material: T.Material) => material.userData.tone as Tone

/** A dark room with soft lamps, drawn once and reflected by every surface. */
export function makeStudio(renderer: T.WebGLRenderer): T.WebGLRenderTarget {
  const room = new T.Scene(); room.background = new T.Color(.048, .054, .066)
  const lamp = (w: number, h: number, at: T.Vector3Tuple, power: number, tint = '#ffffff', soft = .35) => {
    const material = new T.ShaderMaterial({
      side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { tint: { value: new T.Color(tint).multiplyScalar(power) }, soft: { value: soft } },
      vertexShader: 'varying vec2 u; void main() { u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; uniform vec3 tint; uniform float soft; void main() { vec2 e = smoothstep(1., 1. - soft, abs(u)); gl_FragColor = vec4(tint * e.x * e.y, 1.); }',
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material); mesh.position.set(...at); mesh.lookAt(0, 0, 0); room.add(mesh)
  }
  lamp(13, 7, [-2.6, 8.6, -7.6], 5.2, '#fff8ee', .75)  // key: big box behind, what the flat tops mirror
  lamp(5, 5, [-8.5, 7, 1.5], 3.4, '#ffeeda', .8)       // warm box, left
  lamp(2, 11, [9.5, 5, -1.5], 6, '#dbe8ff', .6)        // cool strip, right
  lamp(13, 1.1, [0, 2.6, -10.5], 7, '#ffffff', .7)     // horizon strip: the bright line along bevels
  lamp(9, 2, [1, 5, 9.5], 1.9, '#ffe9cf', .8)          // fill, front
  lamp(7, 6, [1, 11.5, -3], 1.7, '#ffffff', .95)       // overhead, keeps mirror tops from going black
  lamp(16, 4, [-2, .6, 10], 1.1, '#e9efff', .9)        // low and wide in front, so the sides of the case are not black
  lamp(16, 16, [0, -9, .5], .55, '#dfe8f6', .9)         // soft floor, for whoever looks from below
  const pmrem = new T.PMREMGenerator(renderer), target = pmrem.fromScene(room, 0, .1, 60, { size: 512 })
  pmrem.dispose()
  room.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  return target
}
