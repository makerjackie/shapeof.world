/**
 * Watchmaking finishes, computed from each part's own millimetres so they stay
 * sharp at any distance: no textures. A ground surface is a set of fine grooves;
 * it mirrors the studio in a fan across the groove, which is what makes stripes,
 * circles and spirals light up and move with the eye.
 */
import * as T from 'three'

type Grain = 'none' | 'perlage' | 'stripes' | 'spiral' | 'circle' | 'line'
type Look = { color: string; rough: number; grain?: Grain; spread?: number; scratch?: number; gem?: boolean; metal?: number }

const LOOKS: Record<string, Look> = {
  plate: { color: '#565962', rough: .25, grain: 'perlage', spread: .18, scratch: .5 },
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
}

const GRAIN: Record<Grain, string> = {
  none: '',
  circle: 'float r = length(p); across = p / max(r, 1e-4); groove = r;',
  line: 'across = vec2(1., 0.); groove = p.x;',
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

function finish(name: string, look: Look): T.Material {
  const metal = look.metal ?? 1
  const material = new T.MeshPhysicalMaterial({ color: look.color, metalness: metal, roughness: look.rough, name })
  if (look.gem) { material.ior = 1.76; material.clearcoat = 0 }
  const grain = look.grain ?? 'none'
  material.customProgramCacheKey = () => `watch-${grain}-${look.gem ? 'gem' : 'metal'}`
  material.onBeforeCompile = shader => {
    shader.uniforms.uSpread = { value: look.spread ?? 0 }
    shader.uniforms.uScratch = { value: look.scratch ?? 0 }
    shader.uniforms.uBand = { value: 2.55 }
    shader.uniforms.uShade = studio.shadow
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPart; varying vec3 vAxisX; varying vec3 vAxisY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position; vAxisX = normalize(normalMatrix * vec3(1., 0., 0.)); vAxisY = normalize(normalMatrix * vec3(0., 1., 0.));')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPart; varying vec3 vAxisX; varying vec3 vAxisY;
uniform float uSpread, uScratch, uBand, uShade;
float hash1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float line1(float x) { float i = floor(x), f = fract(x); return mix(hash1(i), hash1(i + 1.), f * f * (3. - 2. * f)); }
/** Scratches of three widths; each fades out before it can shimmer. */
float scratches(float g) {
  float w = fwidth(g), v = 0.;
  v += (line1(g * 16.) - .5) * smoothstep(.055, .02, w);
  v += (line1(g * 47. + 9.) - .5) * smoothstep(.019, .007, w);
  v += (line1(g * 140. + 31.) - .5) * smoothstep(.0065, .0024, w);
  return v;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec2 p = vPart.xy, across = vec2(0.), tilt = vec2(0.); float groove = 0., shade = 1.;
${GRAIN[grain]}
vec3 fanDir = normalize(vAxisX * across.x + vAxisY * across.y + 1e-5);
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
#endif`)
  }
  return material
}

export function makeFinishes(): Map<string, T.Material> {
  return new Map(Object.entries(LOOKS).map(([name, look]) => [name, finish(name, look)]))
}

/** A dark room with soft lamps, drawn once and reflected by every surface. */
export function makeStudio(renderer: T.WebGLRenderer): T.WebGLRenderTarget {
  const room = new T.Scene(); room.background = new T.Color(.012, .014, .018)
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
  const pmrem = new T.PMREMGenerator(renderer), target = pmrem.fromScene(room, 0, .1, 60, { size: 512 })
  pmrem.dispose()
  room.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } })
  return target
}
