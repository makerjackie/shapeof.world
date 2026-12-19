import {
  BufferAttribute, BufferGeometry, Color, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat,
  ShaderMaterial, Texture, UnsignedByteType, Vector2, Vector3, Vector4, type IUniform,
} from 'three'
import dieInfo from './data/die/die.json'
import { STACK, SURFACE } from './sky130'
import m5Hi from './data/die/m5-hi.webp?url'
import m4Hi from './data/die/m4-hi.webp?url'
import m3Hi from './data/die/m3-hi.webp?url'
import m2Hi from './data/die/m2-hi.webp?url'
import m1Hi from './data/die/m1-hi.webp?url'
import feHi from './data/die/fe-hi.webp?url'
import m5Lo from './data/die/m5-lo.webp?url'
import m4Lo from './data/die/m4-lo.webp?url'
import m3Lo from './data/die/m3-lo.webp?url'
import m2Lo from './data/die/m2-lo.webp?url'
import m1Lo from './data/die/m1-lo.webp?url'
import feLo from './data/die/fe-lo.webp?url'

/** The whole Caravel die (3588 × 5188 µm) seen from above, as six greyscale images written
 * offline by `tools/build-die.py`: per texel, the exact area fraction where each class is the
 * top-most conductor (met5; met4 not under met5; … ; the front end under no metal). */
export const DIE_CLASSES = ['m5', 'm4', 'm3', 'm2', 'm1', 'fe'] as const
type DieClass = typeof DIE_CLASSES[number]
const URLS: Record<'hi' | 'lo', Record<DieClass, string>> = {
  hi: { m5: m5Hi, m4: m4Hi, m3: m3Hi, m2: m2Hi, m1: m1Hi, fe: feHi },
  lo: { m5: m5Lo, m4: m4Lo, m3: m3Lo, m2: m2Lo, m1: m1Lo, fe: feLo },
}

/** The opening scene's frame is the corner window: its origin is Caravel x = 2948 µm, y = 0. */
export const CORNER_ORIGIN = 2948
/** Die outline in that frame (x0, y0, x1, y1, µm). */
export const DIE_RECT: [number, number, number, number] = [
  dieInfo.dieUm[0] - CORNER_ORIGIN, dieInfo.dieUm[1], dieInfo.dieUm[2] - CORNER_ORIGIN, dieInfo.dieUm[3],
]
export const DIE_CENTER: [number, number] = [(DIE_RECT[0] + DIE_RECT[2]) / 2, (DIE_RECT[1] + DIE_RECT[3]) / 2]
/** Pad openings (glass cut, GDS 76/20), merged, in the corner frame. */
export const DIE_PADS = dieInfo.padsUm.map(([x0, y0, x1, y1]) => [x0 - CORNER_ORIGIN, y0, x1 - CORNER_ORIGIN, y1] as [number, number, number, number])
/** Top of the passivation, drawn about 1 µm above metal 5 (illustrative; see SOURCES.md). */
export const GLASS_TOP = STACK.met5.z1 + 1.0
/** Thickness of the silicon under the wiring as drawn (µm). Illustrative: the die's real
 * thickness is not published with the layout. */
export const DIE_BODY = 150

export type DieTextures = { level: 'hi' | 'lo'; maps: Record<DieClass, Texture>; texel: number; size: [number, number]; origin: [number, number] }

let pending: Partial<Record<'hi' | 'lo', Promise<DieTextures>>> = {}

/** Fetch and decode (off the main thread) the six images; each becomes a one-channel texture. */
export function loadDieTextures(level: 'hi' | 'lo', anisotropy = 8): Promise<DieTextures> {
  const existing = pending[level]
  if (existing) return existing
  const info = dieInfo.images[level]
  const promise = Promise.all(DIE_CLASSES.map(async (key) => {
    const response = await fetch(URLS[level][key])
    if (!response.ok) throw new Error(`Die image HTTP ${response.status}`)
    const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    const texture = new Texture(bitmap as unknown as HTMLImageElement)
    texture.format = RedFormat
    texture.type = UnsignedByteType
    texture.colorSpace = NoColorSpace
    texture.flipY = false
    texture.generateMipmaps = true
    texture.minFilter = LinearMipmapLinearFilter
    texture.magFilter = LinearFilter
    texture.anisotropy = anisotropy
    texture.needsUpdate = true
    return [key, texture] as const
  })).then((entries) => ({
    level,
    maps: Object.fromEntries(entries) as Record<DieClass, Texture>,
    texel: info.texelUm,
    size: info.size as [number, number],
    origin: [info.originUm[0] - CORNER_ORIGIN, info.originUm[1]] as [number, number],
  }))
  promise.catch(() => { delete pending[level] })
  pending[level] = promise
  return promise
}
export function resetDieTextures() { pending = {} }

/** A studio of a few soft boxes, evaluated analytically in the shaders so the die and its
 * reflections stay crisp at any distance. Directions are world space, filled in per frame. */
export type Studio = {
  boxDir: Vector3[]; boxU: Vector3[]; boxV: Vector3[]; boxSize: Vector2[]; boxColor: Color[]
  sky: Color; keyDir: Vector3; keyColor: Color; rimDir: Vector3; rimColor: Color
}
export function createStudio(): Studio {
  return {
    boxDir: [new Vector3(), new Vector3(), new Vector3()], boxU: [new Vector3(), new Vector3(), new Vector3()],
    boxV: [new Vector3(), new Vector3(), new Vector3()], boxSize: [new Vector2(), new Vector2(), new Vector2()],
    boxColor: [new Color(), new Color(), new Color()], sky: new Color('#06080b'),
    keyDir: new Vector3(0, 1, 0), keyColor: new Color('#ffe3bf'), rimDir: new Vector3(0, 1, 0), rimColor: new Color('#afc6ff'),
  }
}
/** Place soft box i: centre at (azimuth, elevation) in degrees, world frame (azimuth 0 = −z,
 * i.e. layout north; 90 = +x), half sizes in degrees. */
export function placeBox(studio: Studio, i: number, azimuth: number, elevation: number, halfW: number, halfH: number, color: string, intensity: number) {
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180
  const dir = studio.boxDir[i].set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize()
  const u = studio.boxU[i].set(Math.cos(a), 0, Math.sin(a)).normalize()
  studio.boxV[i].crossVectors(u, dir).normalize().negate()
  if (studio.boxV[i].y < 0) studio.boxV[i].negate()
  studio.boxSize[i].set(Math.tan((halfW * Math.PI) / 180), Math.tan((halfH * Math.PI) / 180))
  studio.boxColor[i].set(color).multiplyScalar(intensity)
}

const ENV_GLSL = /* glsl */`
uniform vec3 uBoxDir[3], uBoxU[3], uBoxV[3], uBoxColor[3];
uniform vec2 uBoxSize[3];
uniform vec3 uSky;
vec3 czEnv(vec3 r, float rough) {
  vec3 c = uSky * (0.35 + 0.65 * smoothstep(-0.25, 0.7, r.y));
  for (int i = 0; i < 3; i++) {
    float w = dot(r, uBoxDir[i]);
    if (w <= 0.05) continue;
    vec2 p = vec2(dot(r, uBoxU[i]), dot(r, uBoxV[i])) / w / uBoxSize[i];
    float soft = 0.06 + rough * 1.8;
    float m = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, abs(p.x))) * (1.0 - smoothstep(1.0 - soft, 1.0 + soft, abs(p.y)));
    // A strip box: brightest along its lower edge, like light pooling at the horizon.
    float grad = mix(1.45, 0.55, clamp(p.y * 0.5 + 0.5, 0.0, 1.0));
    c += uBoxColor[i] * m * grad / (1.0 + rough * 3.0);
  }
  return c;
}
`

export type DieUniforms = Record<string, IUniform>

/** The top of the die: the passivation glass with the wiring under it. Each class is a reflector
 * at its own depth under the glass, so each gets its own thin-film tint (illustrative thicknesses),
 * shifting with the viewing angle; met5 lifts the conformal top glass into ridges that catch the light. */
export function dieTopMaterial(textures: DieTextures, studio: Studio, shared: { uExag: IUniform<number> }) {
  const pads = DIE_PADS.slice(0, 64).map(([x0, y0, x1, y1]) => new Vector4(x0, y0, x1, y1))
  while (pads.length < 64) pads.push(new Vector4(1e9, 1e9, 1e9, 1e9))
  const [w, h] = [textures.size[0] * textures.texel, textures.size[1] * textures.texel]
  const uniforms: DieUniforms = {
    tM5: { value: textures.maps.m5 }, tM4: { value: textures.maps.m4 }, tM3: { value: textures.maps.m3 },
    tM2: { value: textures.maps.m2 }, tM1: { value: textures.maps.m1 }, tFE: { value: textures.maps.fe },
    uTex: { value: new Vector4(textures.origin[0], textures.origin[1], w, h) },
    uDie: { value: new Vector4(...DIE_RECT) },
    uPads: { value: pads }, uPadCount: { value: Math.min(64, DIE_PADS.length) },
    uWindow: { value: new Vector4(0, 0, 640, 640) }, uWindowOpen: { value: 0 },
    uExag: shared.uExag, uTop: { value: GLASS_TOP },
    uBoxDir: { value: studio.boxDir }, uBoxU: { value: studio.boxU }, uBoxV: { value: studio.boxV },
    uBoxSize: { value: studio.boxSize }, uBoxColor: { value: studio.boxColor }, uSky: { value: studio.sky },
    uKeyDir: { value: studio.keyDir }, uKeyColor: { value: studio.keyColor }, uRimDir: { value: studio.rimDir }, uRimColor: { value: studio.rimColor },
    uBump: { value: 1 }, uFilm: { value: 1 }, uBright: { value: 1 }, uFogColor: { value: new Color('#0b1116') }, uFog: { value: new Vector2(1e9, 2e9) },
    uSheen: { value: 1 }, uAmbient: { value: new Color(0.035, 0.05, 0.06) }, uDiffuse: { value: 1 }, uGlint: { value: 1 }, uLodBias: { value: 0.9 },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      uniform float uExag, uTop;
      varying vec2 vXY; varying vec3 vWorld;
      void main() {
        vec3 p = vec3(position.x, uTop * uExag, position.z);
        vXY = vec2(p.x, -p.z);
        vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: ENV_GLSL + /* glsl */`
      uniform sampler2D tM5, tM4, tM3, tM2, tM1, tFE;
      uniform vec4 uTex, uDie, uWindow;
      uniform vec4 uPads[64];
      uniform int uPadCount;
      uniform float uWindowOpen, uBump, uFilm, uBright, uSheen, uDiffuse, uGlint, uLodBias;
      uniform vec3 uKeyDir, uKeyColor, uRimDir, uRimColor, uFogColor, uAmbient;
      uniform vec2 uFog;
      varying vec2 vXY; varying vec3 vWorld;
      const float PI = 3.14159265;
      vec2 czUv(vec2 xy) { return vec2((xy.x - uTex.x) / uTex.z, 1.0 - (xy.y - uTex.y) / uTex.w); }
      // Thin-film tint around 1: 1 + s cos(4 pi n d cos(theta_t) / lambda), n = 1.6.
      vec3 czFilm(float d, float cosT, float s) {
        vec3 delta = 20.106 * d * cosT / vec3(650.0, 540.0, 455.0);
        return 1.0 + s * cos(delta);
      }
      float czGgx(float NoH, float a) { float a2 = a * a; float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
      // A little blur on every lookup: the power grid is periodic and would beat against the pixels.
      #define CZ_T(t, p) texture(t, p, uLodBias).r
      void main() {
        vec2 uv = czUv(vXY);
        float c5 = CZ_T(tM5, uv), c4 = CZ_T(tM4, uv), c3 = CZ_T(tM3, uv);
        float c2 = CZ_T(tM2, uv), c1 = CZ_T(tM1, uv), cfe = CZ_T(tFE, uv);
        float sum = c5 + c4 + c3 + c2 + c1 + cfe;
        if (sum > 1.0) { float k = 1.0 / sum; c5 *= k; c4 *= k; c3 *= k; c2 *= k; c1 *= k; cfe *= k; sum = 1.0; }
        float cf = 1.0 - sum;
        // The window into the real geometry (corner shots): the top dissolves there.
        if (uWindowOpen > 0.0 && vXY.x > uWindow.x && vXY.x < uWindow.z && vXY.y > uWindow.y && vXY.y < uWindow.w) {
          float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (uWindowOpen > n) discard;
        }
        float pad = 0.0, padEdge = 1e9;
        vec2 de = min(vXY - uDie.xy, uDie.zw - vXY);
        // Pads sit in the outer 110 µm; skip the search everywhere else.
        if (min(de.x, de.y) < 130.0) for (int i = 0; i < 64; i++) {
          if (i >= uPadCount) break;
          vec4 r = uPads[i];
          vec2 d = min(vXY - r.xy, r.zw - vXY);
          float inside = step(0.0, min(d.x, d.y));
          pad = max(pad, inside);
          if (inside > 0.5) padEdge = min(padEdge, min(d.x, d.y));
        }
        // Ridges: the top glass follows met5 (the levels below are polished flat).
        vec3 N = vec3(0.0, 1.0, 0.0);
        {
          vec2 dx = dFdx(uv), dy = dFdy(uv);
          float h0 = c5;
          float hx = CZ_T(tM5, uv + dx) - h0, hy = CZ_T(tM5, uv + dy) - h0;
          vec3 sx = dFdx(vWorld), sy = dFdy(vWorld);
          vec3 r1 = cross(sy, N), r2 = cross(N, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2) * uBump;
          N = normalize(abs(det) * N - grad);
        }
        vec3 V = normalize(cameraPosition - vWorld);
        float NoV = clamp(dot(N, V), 0.02, 1.0);
        vec3 R = reflect(-V, N);
        float cosT = sqrt(max(0.0, 1.0 - (1.0 - NoV * NoV) / 2.56));
        // Polishing leaves the glass thinner over densely wired areas and thicker over empty
        // ones, so the film colour follows the layout's density (sampled ~100 µm wide).
        float lod = 5.0;
        float dens = textureLod(tM5, uv, lod).r * 0.5 + textureLod(tM4, uv, lod).r + (textureLod(tM3, uv, lod).r + textureLod(tM2, uv, lod).r + textureLod(tM1, uv, lod).r) * 0.8 + textureLod(tFE, uv, lod).r * 0.5;
        // Plus a slow thickness change across the die (illustrative), so the colours sweep.
        vec2 q = (vXY - uDie.xy) / (uDie.zw - uDie.xy);
        float dd = (0.45 - dens) * 260.0 + 90.0 * sin(q.x * 2.2 + q.y * 3.1 + 0.6) + 40.0 * sin(q.y * 7.0 - q.x * 1.3);
        // Each class: base reflectance and its thin-film tint (illustrative thickness in nm, strength).
        vec3 al = vec3(0.92, 0.91, 0.88);
        vec3 k5 = al * czFilm(300.0 + dd * 0.2, cosT, 0.08 * uFilm);
        vec3 k4 = al * 0.88 * czFilm(520.0 + dd * 0.5, cosT, 0.16 * uFilm);
        vec3 k3 = al * 0.78 * czFilm(640.0 + dd * 0.6, cosT, 0.24 * uFilm);
        vec3 k2 = al * 0.70 * czFilm(730.0 + dd * 0.7, cosT, 0.28 * uFilm);
        vec3 k1 = al * 0.64 * czFilm(800.0 + dd * 0.8, cosT, 0.30 * uFilm);
        vec3 kfe = vec3(0.26, 0.22, 0.20) * czFilm(600.0 + dd, cosT, 0.50 * uFilm);
        vec3 kf = vec3(0.20, 0.24, 0.27) * czFilm(600.0 + dd, cosT, 0.45 * uFilm);
        vec3 sharp = czEnv(R, 0.06), soft = czEnv(R, 0.32), rough = czEnv(R, 0.7);
        vec3 metal = (c5 * k5 + c4 * k4) * sharp + (c3 * k3 + c2 * k2 + c1 * k1) * soft;
        vec3 other = cfe * kfe * rough + cf * kf * soft;
        // Glass surface: a faint mirror on top of everything (Fresnel, n = 1.5).
        float fres = 0.04 + 0.96 * pow(1.0 - NoV, 5.0);
        vec3 col = ((metal + other) * (1.0 - fres) + sharp * fres * 0.6) * uSheen;
        // A little light from everywhere, so the parts that mirror the dark studio still read.
        col += uAmbient * (c5 * k5 + c4 * k4 + c3 * k3 + c2 * k2 + c1 * k1 + cfe * kfe * 1.6 + cf * kf * 1.4);
        // The key light skims the surface: diffuse on the rough front end, glints on the met5 ridges.
        float NoL = max(dot(N, uKeyDir), 0.0);
        vec3 H = normalize(uKeyDir + V);
        float glint = czGgx(max(dot(N, H), 0.0), 0.16) * NoL * 0.25;
        col += uKeyColor * (NoL * (cfe * 0.10 + cf * 0.04 + (c3 + c2 + c1) * 0.05) * uDiffuse + glint * (c5 + c4 * 0.5) * k5 * uGlint);
        vec3 Hr = normalize(uRimDir + V);
        col += uRimColor * czGgx(max(dot(N, Hr), 0.0), 0.22) * max(dot(N, uRimDir), 0.0) * 0.12 * (c5 + c4 * 0.4) * uGlint;
        // Pads: bare aluminium in the glass cut, matte, with a bright step at the edge of the opening.
        if (pad > 0.5) {
          float grain = fract(sin(dot(floor(vXY * 1.7), vec2(12.9898, 78.233))) * 43758.5453);
          vec3 bare = vec3(0.80, 0.79, 0.76) * (0.9 + 0.2 * grain);
          col = bare * (czEnv(R, 0.45) * 0.9 + uKeyColor * NoL * 0.35 + 0.035);
          float px = max(fwidth(vXY.x), 1e-3);
          col += (uKeyColor * 0.6 + uRimColor * 0.4) * (1.0 - smoothstep(0.0, 2.2 * px + 1.2, padEdge)) * 0.6;
        }
        // A catch light along the die's edge, about a pixel wide.
        float edge = 1.0 - smoothstep(0.0, 1.6 * max(fwidth(vXY.x), 1e-3), min(de.x, de.y));
        col += (uRimColor * 0.9 + uKeyColor * 0.3) * edge * 0.5;
        col *= uBright;
        float fogK = smoothstep(uFog.x, uFog.y, distance(cameraPosition, vWorld));
        col = mix(col, uFogColor, fogK);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
  return { material, uniforms }
}

/** The die's cut sides: oxide strata with a bright line at each metal level above the
 * silicon (the wiring levels at true relative heights, stretched by the vertical exaggeration),
 * and the sawn silicon below. */
export function dieSideMaterial(studio: Studio, shared: { uExag: IUniform<number> }) {
  const levels = [STACK.li1.z1, STACK.met1.z1, STACK.met2.z1, STACK.met3.z1, STACK.met4.z1, STACK.met5.z1]
  const uniforms: DieUniforms = {
    uExag: shared.uExag, uTop: { value: GLASS_TOP }, uSurface: { value: SURFACE }, uBody: { value: DIE_BODY },
    uLevels: { value: levels }, uThick: { value: [0.1, 0.36, 0.36, 0.845, 0.845, 1.26] },
    uKeyDir: { value: studio.keyDir }, uKeyColor: { value: studio.keyColor }, uRimDir: { value: studio.rimDir }, uRimColor: { value: studio.rimColor },
    uBoxDir: { value: studio.boxDir }, uBoxU: { value: studio.boxU }, uBoxV: { value: studio.boxV },
    uBoxSize: { value: studio.boxSize }, uBoxColor: { value: studio.boxColor }, uSky: { value: studio.sky },
    uWindow: { value: new Vector4(0, 0, 640, 640) }, uWindowOpen: { value: 0 }, uBright: { value: 1 },
    uFogColor: { value: new Color('#0b1116') }, uFog: { value: new Vector2(1e9, 2e9) },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      uniform float uExag, uTop, uBody;
      attribute float aUp;
      varying vec3 vWorld; varying vec3 vN; varying float vZ;
      void main() {
        float top = uTop * uExag;
        vec3 p = vec3(position.x, mix(-uBody, top, aUp), position.z);
        vZ = p.y;
        vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: ENV_GLSL + /* glsl */`
      uniform float uExag, uTop, uSurface, uWindowOpen, uBright, uBody;
      uniform float uLevels[6], uThick[6];
      uniform vec3 uKeyDir, uKeyColor, uRimDir, uRimColor, uFogColor;
      uniform vec4 uWindow;
      uniform vec2 uFog;
      varying vec3 vWorld; varying vec3 vN; varying float vZ;
      void main() {
        vec2 xy = vec2(vWorld.x, -vWorld.z);
        // Where the real geometry is shown (corner shots) the window's own cut faces take over.
        if (uWindowOpen > 0.5 && xy.x > uWindow.x - 0.5 && xy.x < uWindow.z + 0.5 && xy.y > uWindow.y - 0.5 && xy.y < uWindow.w + 0.5 && vZ > -60.0) discard;
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorld);
        float z = vZ / uExag;
        float NoL = max(dot(N, uKeyDir), 0.0), NoR = max(dot(N, uRimDir), 0.0);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
        vec3 col;
        if (z > uSurface) {
          // Oxide strata, a little lighter toward the top; each metal level a thin bright line.
          float t = clamp((z - uSurface) / (uTop - uSurface), 0.0, 1.0);
          col = mix(vec3(0.012, 0.020, 0.024), vec3(0.026, 0.040, 0.046), t);
          float px = max(fwidth(z), 1e-4);
          for (int i = 0; i < 6; i++) {
            float lo = uLevels[i] - uThick[i], hi = uLevels[i];
            float inside = smoothstep(lo - px, lo + px, z) * (1.0 - smoothstep(hi - px, hi + px, z));
            // Each level: the cut metal, brightest along its top edge.
            float topEdge = 1.0 - smoothstep(0.0, 2.5 * px, hi - z);
            vec3 metalCol = (i == 0 ? vec3(0.30, 0.23, 0.10) : vec3(0.16, 0.165, 0.175)) * (1.0 + 1.6 * topEdge);
            col = mix(col, metalCol, inside);
          }
          col += czEnv(reflect(-V, N), 0.1) * (0.01 + 0.2 * fres);
          col += uKeyColor * NoL * 0.03 + uRimColor * NoR * 0.04;
        } else {
          // Sawn silicon: dark, a dull sheen.
          col = vec3(0.016, 0.018, 0.021);
          col += czEnv(reflect(-V, N), 0.45) * 0.010 + uKeyColor * NoL * 0.010 + uRimColor * NoR * 0.018;
          // Darker toward the bottom, so the die floats.
          col *= mix(0.35, 1.0, smoothstep(-uBody, uSurface * uExag, vZ));
        }
        col *= uBright;
        float fogK = smoothstep(uFog.x, uFog.y, distance(cameraPosition, vWorld));
        col = mix(col, uFogColor, fogK);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
  return { material, uniforms }
}

/** The die's top (one quad) and its four sides (aUp: 0 at the bottom, 1 at the top). */
export function dieGeometry() {
  const [x0, y0, x1, y1] = DIE_RECT
  const top = new BufferGeometry()
  top.setAttribute('position', new BufferAttribute(new Float32Array([x0, 0, -y0, x1, 0, -y0, x1, 0, -y1, x0, 0, -y1]), 3))
  top.setIndex([0, 1, 2, 0, 2, 3])
  const corners: [number, number][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  const position: number[] = [], normal: number[] = [], up: number[] = [], index: number[] = []
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4]
    const nx = by - ay, ny = -(bx - ax), len = Math.hypot(nx, ny)
    const b = position.length / 3
    for (const [x, y, u] of [[ax, ay, 0], [bx, by, 0], [bx, by, 1], [ax, ay, 1]] as const) {
      position.push(x, 0, -y); normal.push(nx / len, 0, -ny / len); up.push(u)
    }
    index.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const sides = new BufferGeometry()
  sides.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  sides.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  sides.setAttribute('aUp', new BufferAttribute(new Float32Array(up), 1))
  sides.setIndex(index)
  return { top, sides }
}
