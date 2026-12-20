import {
  BufferAttribute, BufferGeometry, Color, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat,
  ShaderMaterial, Texture, UnsignedByteType, Vector2, Vector3, Vector4, type IUniform,
} from 'three'
import dieInfo from './data/die/die.json'
import { STACK, SURFACE } from './sky130'

/** The whole Caravel die (3588 × 5188 µm) seen from above, as greyscale images written
 * offline by `tools/build-die.py`: per texel, the exact area fraction where each class is the
 * top-most conductor (met5; met4 not under met5; … ; the front end under no metal), and the
 * fraction where the top glass slopes over a met5 edge (across x, across y). Each image comes
 * with its mip pyramid, made offline by exact area averaging. */
export const DIE_CLASSES = ['m5', 'm4', 'm3', 'm2', 'm1', 'fe'] as const
export const DIE_MAPS = [...DIE_CLASSES, 'rx', 'ry'] as const
export type DieMap = typeof DIE_MAPS[number]

const FILES = import.meta.glob('./data/die/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const url = (file: string) => {
  const found = FILES[`./data/die/${file}`]
  if (!found) throw new Error(`Die image ${file} is not bundled`)
  return found
}
type FileEntry = { file: string; bytes: number; sha256: string }
type Manifest = {
  images: Record<'hi' | 'lo', { texelUm: number; size: number[]; originUm: number[]; files: Record<string, FileEntry> }>
  levels: number[][]
  tail: { first: number; size: number[]; places: number[][]; files: Record<string, FileEntry> }
  blocksUm: Record<'core' | 'user' | 'ram' | 'housekeeping', number[][]>
  padsUm: number[][]
  dieUm: number[]
}
const INFO = dieInfo as unknown as Manifest

/** The opening scene's frame is the corner window: its origin is Caravel x = 2948 µm, y = 0. */
export const CORNER_ORIGIN = 2948
/** Die outline in that frame (x0, y0, x1, y1, µm). */
export const DIE_RECT: [number, number, number, number] = [
  INFO.dieUm[0] - CORNER_ORIGIN, INFO.dieUm[1], INFO.dieUm[2] - CORNER_ORIGIN, INFO.dieUm[3],
]
export const DIE_CENTER: [number, number] = [(DIE_RECT[0] + DIE_RECT[2]) / 2, (DIE_RECT[1] + DIE_RECT[3]) / 2]
type Rect = [number, number, number, number]
const shift = ([x0, y0, x1, y1]: number[]): Rect => [x0 - CORNER_ORIGIN, y0, x1 - CORNER_ORIGIN, y1]
/** Pad openings (glass cut, GDS 76/20), merged, in the corner frame. */
export const DIE_PADS = INFO.padsUm.map(shift)
/** The big blocks from the layout's hierarchy, in the corner frame. */
export const DIE_BLOCKS = {
  core: shift(INFO.blocksUm.core[0]),
  user: shift(INFO.blocksUm.user[0]),
  ram: INFO.blocksUm.ram.map(shift),
  housekeeping: shift(INFO.blocksUm.housekeeping[0]),
}
/** Top of the passivation, drawn about 1 µm above metal 5 (illustrative; see SOURCES.md). */
export const GLASS_TOP = STACK.met5.z1 + 1.0
/** Thickness of the silicon under the wiring as drawn (µm). Illustrative: the die's real
 * thickness is not published with the layout. */
export const DIE_BODY = 150

export type DieTextures = {
  level: 'hi' | 'lo'; maps: Record<DieMap, Texture>; texel: number; size: [number, number]; origin: [number, number]
  /** Desktops open on the pyramid from level 1 down (what the opening's distance needs) and fetch
   * level 0, the finest, once the page is idle: this resolves to the full set. */
  upgrade?: () => Promise<DieTextures>
}

let pending: Partial<Record<'hi' | 'lo' | 'full', Promise<DieTextures>>> = {}

const decode = async (file: string) => {
  const response = await fetch(url(file))
  if (!response.ok) throw new Error(`Die image HTTP ${response.status}`)
  return createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

/** Every map from pyramid level `first` (0 or 1) down, each a one-channel texture whose mipmaps are
 * the offline area averages, never the GPU's. Decoding happens off the main thread. */
function buildSet(level: 'hi' | 'lo', first: 0 | 1, anisotropy: number): Promise<DieTextures> {
  const info = INFO.images[first === 0 ? 'hi' : 'lo']
  return Promise.all(DIE_MAPS.map(async (key) => {
    const bases = first === 0 ? [INFO.images.hi.files[key].file, INFO.images.lo.files[key].file] : [INFO.images.lo.files[key].file]
    const [atlas, ...levels] = await Promise.all([decode(INFO.tail.files[key].file), ...bases.map(decode)])
    const tail = await Promise.all(INFO.tail.places.map(([x, y, w, h]) =>
      createImageBitmap(atlas, x, y, w, h, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })))
    atlas.close()
    const mipmaps = [...levels, ...tail]
    // Every level must be exactly half the one above it (the pyramid was built that way).
    mipmaps.forEach((m, i) => {
      const [w, h] = INFO.levels[first + i]
      if (m.width !== w || m.height !== h) throw new Error(`Die mip ${key}/${first + i} is ${m.width}×${m.height}, expected ${w}×${h}`)
    })
    const texture = new Texture(mipmaps[0] as unknown as HTMLImageElement)
    texture.mipmaps = mipmaps as unknown as HTMLCanvasElement[]
    texture.format = RedFormat
    texture.type = UnsignedByteType
    texture.colorSpace = NoColorSpace
    texture.flipY = false
    texture.generateMipmaps = false
    texture.minFilter = LinearMipmapLinearFilter
    texture.magFilter = LinearFilter
    texture.anisotropy = anisotropy
    texture.needsUpdate = true
    return [key, texture] as const
  })).then((entries) => ({
    level,
    maps: Object.fromEntries(entries) as Record<DieMap, Texture>,
    texel: info.texelUm,
    size: info.size as [number, number],
    origin: [info.originUm[0] - CORNER_ORIGIN, info.originUm[1]] as [number, number],
  }))
}

/** The die images for this device: phones get the pyramid from level 1 (a third of the bytes);
 * desktops get the same first and can upgrade to level 0 later (see `upgrade`). */
export function loadDieTextures(level: 'hi' | 'lo', anisotropy = 8): Promise<DieTextures> {
  const existing = pending[level]
  if (existing) return existing
  const promise = buildSet(level, 1, anisotropy).then((set): DieTextures => level === 'lo' ? set : {
    ...set,
    upgrade: () => {
      const full = pending.full ?? buildSet('hi', 0, anisotropy)
      full.catch(() => { delete pending.full })
      pending.full = full
      return full
    },
  })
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

/** The top of the die: the passivation glass with the wiring under it.
 *
 * Everything that varies on the scale of a wire enters the shading only through the filtered
 * coverage and slope fractions, which mix a handful of smooth terms linearly: the flat glass and
 * the buried metal mirror the studio along one reflected ray; the glass shoulders over the met5
 * lines are two tilted normals, weighted by how much of the pixel they cover. So the die is the
 * same picture at every distance, minified correctly, and nothing crawls when the camera drifts.
 * Thin-film tints (illustrative thicknesses) follow the blocks of the layout and its wiring density
 * on a scale of tens of micrometres, never a single wire. */
export function dieTopMaterial(textures: DieTextures, studio: Studio, shared: { uExag: IUniform<number> }) {
  const pads = DIE_PADS.slice(0, 64).map(([x0, y0, x1, y1]) => new Vector4(x0, y0, x1, y1))
  while (pads.length < 64) pads.push(new Vector4(1e9, 1e9, 1e9, 1e9))
  const [w, h] = [textures.size[0] * textures.texel, textures.size[1] * textures.texel]
  const blocks = [DIE_BLOCKS.user, ...DIE_BLOCKS.ram, DIE_BLOCKS.housekeeping, DIE_BLOCKS.core].map((r) => new Vector4(...r))
  const uniforms: DieUniforms = {
    tM5: { value: textures.maps.m5 }, tM4: { value: textures.maps.m4 }, tM3: { value: textures.maps.m3 },
    tM2: { value: textures.maps.m2 }, tM1: { value: textures.maps.m1 }, tFE: { value: textures.maps.fe },
    tRX: { value: textures.maps.rx }, tRY: { value: textures.maps.ry },
    uTex: { value: new Vector4(textures.origin[0], textures.origin[1], w, h) },
    uTexSize: { value: new Vector2(textures.size[0], textures.size[1]) },
    // Footprints are measured in level-0 texels whichever level the loaded set starts at, so the
    // picture does not change when the finest level arrives.
    uL0Size: { value: new Vector2(INFO.levels[0][0], INFO.levels[0][1]) },
    // Level of the pyramid whose texels are about 56 µm: the scale of the film colours.
    uDensLod: { value: Math.log2(56 / textures.texel) },
    uDie: { value: new Vector4(...DIE_RECT) },
    uPads: { value: pads }, uPadCount: { value: Math.min(64, DIE_PADS.length) },
    uBlocks: { value: blocks },
    uWindow: { value: new Vector4(0, 0, 640, 640) }, uWindowOpen: { value: 0 }, uFeather: { value: 60 },
    uExag: shared.uExag, uTop: { value: GLASS_TOP },
    uBoxDir: { value: studio.boxDir }, uBoxU: { value: studio.boxU }, uBoxV: { value: studio.boxV },
    uBoxSize: { value: studio.boxSize }, uBoxColor: { value: studio.boxColor }, uSky: { value: studio.sky },
    uKeyDir: { value: studio.keyDir }, uKeyColor: { value: studio.keyColor }, uRimDir: { value: studio.rimDir }, uRimColor: { value: studio.rimColor },
    uRidge: { value: 1 }, uFilm: { value: 1 }, uBright: { value: 1 }, uFogColor: { value: new Color('#0b1116') }, uFog: { value: new Vector2(1e9, 2e9) },
    uSheen: { value: 1 }, uAmbient: { value: new Color(0.035, 0.05, 0.06) }, uDiffuse: { value: 1 }, uGlint: { value: 1 }, uLodBias: { value: 0.6 },
    uFine: { value: 0.6 }, uEdge: { value: 1 }, uGlass: { value: 0.4 },
    // Far-end falloff: from (distance) to (distance), down to a factor.
    uFall: { value: new Vector3(1e9, 2e9, 1) },
  }
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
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
      uniform sampler2D tM5, tM4, tM3, tM2, tM1, tFE, tRX, tRY;
      uniform vec4 uTex, uDie, uWindow;
      uniform vec2 uTexSize, uL0Size;
      uniform vec4 uPads[64];
      uniform vec4 uBlocks[6];
      uniform int uPadCount;
      uniform float uWindowOpen, uFeather, uRidge, uFilm, uBright, uSheen, uDiffuse, uGlint, uLodBias, uFine, uDensLod, uEdge, uGlass;
      uniform vec3 uKeyDir, uKeyColor, uRimDir, uRimColor, uFogColor, uAmbient, uFall;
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
      float czFresnel(float c) { return 0.04 + 0.96 * pow(1.0 - c, 5.0); }
      // Inside a rectangle, with a soft edge f µm wide.
      float czIn(vec2 p, vec4 r, float f) { vec2 d = min(p - r.xy, r.zw - p); return smoothstep(-f, f, min(d.x, d.y)); }
      // The glass over a slope: its own Fresnel mirror of the studio and a glint of the key light.
      vec3 czSlope(vec3 n, vec3 V, float rough) {
        float c = max(dot(n, V), 0.02);
        vec3 r = reflect(-V, n);
        vec3 H = normalize(uKeyDir + V);
        float g = czGgx(max(dot(n, H), 0.0), 0.2) * max(dot(n, uKeyDir), 0.0);
        vec3 Hr = normalize(uRimDir + V);
        float gr = czGgx(max(dot(n, Hr), 0.0), 0.24) * max(dot(n, uRimDir), 0.0);
        return czFresnel(c) * czEnv(r, rough) + (uKeyColor * g * 0.07 + uRimColor * gr * 0.03) * uGlint;
      }
      void main() {
        vec2 uv = czUv(vXY);
        // Window into the real geometry (corner shots): the picture fades out inside it, feathered
        // from the window's inner edges, so the 3D wiring takes over with no seam.
        float alpha = 1.0;
        if (uWindowOpen > 0.0 && vXY.x > uWindow.x && vXY.x < uWindow.z && vXY.y > uWindow.y && vXY.y < uWindow.w) {
          float inner = min(vXY.x - uWindow.x, uWindow.w - vXY.y);
          alpha = 1.0 - uWindowOpen * smoothstep(0.0, uFeather, inner);
          if (alpha < 0.004) discard;
        }
        // How many level-0 texels one pixel spans along its short side: fine wiring fades into its
        // average colour as that grows (the mip pyramid is the average; uFine keeps a little edge).
        vec2 gx = dFdx(uv) * uL0Size, gy = dFdy(uv) * uL0Size;
        float minor = max(min(length(gx), length(gy)), 1e-4);
        float far = smoothstep(0.7, 3.0, minor);
        float bias = uLodBias + far * uFine;
        float c5 = texture(tM5, uv, bias).r, c4 = texture(tM4, uv, bias).r, c3 = texture(tM3, uv, bias).r;
        float c2 = texture(tM2, uv, bias).r, c1 = texture(tM1, uv, bias).r, cfe = texture(tFE, uv, bias).r;
        float rx = texture(tRX, uv, bias).r * uRidge, ry = texture(tRY, uv, bias).r * uRidge;
        float sum = c5 + c4 + c3 + c2 + c1 + cfe;
        if (sum > 1.0) { float k = 1.0 / sum; c5 *= k; c4 *= k; c3 *= k; c2 *= k; c1 *= k; cfe *= k; sum = 1.0; }
        float cf = 1.0 - sum;
        float slope = min(rx + ry, 0.9);
        if (rx + ry > 0.9) { float k = 0.9 / (rx + ry); rx *= k; ry *= k; }
        vec2 de = min(vXY - uDie.xy, uDie.zw - vXY);
        float pad = 0.0, padEdge = 1e9;
        // Pads sit in the outer 110 µm; skip the search everywhere else.
        if (min(de.x, de.y) < 130.0) for (int i = 0; i < 64; i++) {
          if (i >= uPadCount) break;
          vec4 r = uPads[i];
          vec2 d = min(vXY - r.xy, r.zw - vXY);
          float inside = step(0.0, min(d.x, d.y));
          pad = max(pad, inside);
          if (inside > 0.5) padEdge = min(padEdge, min(d.x, d.y));
        }
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 N = vec3(0.0, 1.0, 0.0);
        float NoV = max(V.y, 0.02);
        vec3 R = reflect(-V, N);
        float cosT = sqrt(max(0.0, 1.0 - (1.0 - NoV * NoV) / 2.56));
        // Blocks of the layout (illustrative film thicknesses, nm): the user area is quiet glass over an
        // empty die with its power grid; the management logic, its RAM and housekeeping each get a tint.
        float user = czIn(vXY, uBlocks[0], 10.0);
        float ram = max(max(czIn(vXY, uBlocks[1], 6.0), czIn(vXY, uBlocks[2], 6.0)), czIn(vXY, uBlocks[3], 6.0));
        float hk = czIn(vXY, uBlocks[4], 6.0);
        float core = czIn(vXY, uBlocks[5], 12.0);
        float logic = core * (1.0 - user) * (1.0 - ram) * (1.0 - hk);
        float ring = 1.0 - core;
        float base = 470.0 * user + 720.0 * ram + 660.0 * hk + 600.0 * logic + 540.0 * ring;
        float strength = 0.7 * user + 1.2 * ram + 1.0 * hk + 1.0 * logic + 0.7 * ring;
        // Polishing leaves the glass thinner over dense wiring (sampled ~56 µm wide), plus a slow
        // change across the die, so the colours sweep (illustrative).
        float dens = textureLod(tM5, uv, uDensLod).r * 0.5 + textureLod(tM4, uv, uDensLod).r
          + (textureLod(tM3, uv, uDensLod).r + textureLod(tM2, uv, uDensLod).r + textureLod(tM1, uv, uDensLod).r) * 0.8
          + textureLod(tFE, uv, uDensLod).r * 0.5;
        vec2 q = (vXY - uDie.xy) / (uDie.zw - uDie.xy);
        float dd = (0.45 - dens) * 220.0 + 60.0 * sin(q.x * 2.2 + q.y * 3.1 + 0.6) + 30.0 * sin(q.y * 7.0 - q.x * 1.3);
        float fs = uFilm * strength;
        vec3 al = vec3(0.92, 0.91, 0.88);
        vec3 k5 = al * czFilm(base * 0.5 + dd * 0.2, cosT, 0.06 * fs);
        vec3 k4 = al * 0.86 * czFilm(base * 0.9 + dd * 0.5, cosT, 0.14 * fs);
        vec3 k3 = al * 0.74 * czFilm(base * 1.05 + dd * 0.6, cosT, 0.22 * fs);
        vec3 k2 = al * 0.66 * czFilm(base * 1.2 + dd * 0.7, cosT, 0.26 * fs);
        vec3 k1 = al * 0.60 * czFilm(base * 1.3 + dd * 0.8, cosT, 0.28 * fs);
        vec3 kfe = vec3(0.24, 0.20, 0.18) * czFilm(base + dd, cosT, 0.50 * fs);
        vec3 kf = vec3(0.13, 0.16, 0.19) * czFilm(base + dd, cosT, 0.42 * fs);
        // One reflected ray for everything flat: the buried metal mirrors the studio through the glass.
        vec3 sharp = czEnv(R, 0.05), soft = czEnv(R, 0.3), rough = czEnv(R, 0.7);
        vec3 metal = (c5 * k5 + c4 * k4) * sharp + (c3 * k3 + c2 * k2 + c1 * k1) * soft;
        vec3 other = cfe * kfe * rough + cf * kf * soft;
        float fres = czFresnel(NoV);
        vec3 col = (metal + other) * (1.0 - fres) * uSheen;
        // The glass surface: flat where it is flat, two tilted normals over the met5 shoulders (each
        // side half of the band). Their glints line the met5 wires; the drift slides them along.
        const float SL = 0.62;
        vec3 glass = fres * czEnv(R, 0.03) * uGlass;
        vec3 sx = 0.5 * (czSlope(normalize(vec3(SL, 1.0, 0.0)), V, 0.05) + czSlope(normalize(vec3(-SL, 1.0, 0.0)), V, 0.05));
        vec3 sy = 0.5 * (czSlope(normalize(vec3(0.0, 1.0, -SL)), V, 0.05) + czSlope(normalize(vec3(0.0, 1.0, SL)), V, 0.05));
        col += ((1.0 - slope) * glass + rx * sx + ry * sy) * uSheen;
        // A little light from everywhere, so the parts that mirror the dark studio still read.
        col += uAmbient * (c5 * k5 + c4 * k4 + c3 * k3 + c2 * k2 + c1 * k1 + cfe * kfe * 1.6 + cf * kf * 1.4);
        // The key light skims the surface: diffuse on the rough front end.
        float NoL = max(uKeyDir.y, 0.0);
        col += uKeyColor * NoL * (cfe * 0.10 + cf * 0.03 + (c3 + c2 + c1) * 0.05) * uDiffuse;
        // Pads: bare aluminium in the glass cut, satin, with a bright step at the edge of the opening.
        if (pad > 0.5) {
          vec3 bare = vec3(0.80, 0.79, 0.76);
          col = bare * (czEnv(R, 0.42) * 0.95 + uKeyColor * NoL * 0.3 + 0.03);
          float px = max(fwidth(vXY.x), 1e-3);
          col += (uKeyColor * 0.5 + uRimColor * 0.3) * (1.0 - smoothstep(0.0, 1.5 * px + 0.8, padEdge)) * 0.45;
        }
        // The die's rim: a crisp line about a pixel wide, only where an edge faces the key or the rim light.
        {
          float px = max(fwidth(vXY.x), 1e-3);
          vec2 n2 = de.x < de.y ? vec2(vXY.x - uDie.x < uDie.z - vXY.x ? -1.0 : 1.0, 0.0) : vec2(0.0, vXY.y - uDie.y < uDie.w - vXY.y ? -1.0 : 1.0);
          vec3 nw = vec3(n2.x, 0.0, -n2.y);
          float facing = max(dot(nw, normalize(vec3(uKeyDir.x, 0.0, uKeyDir.z))), 0.0) * 0.6 + max(dot(nw, normalize(vec3(uRimDir.x, 0.0, uRimDir.z))), 0.0) * 0.4;
          float edge = 1.0 - smoothstep(0.0, 1.2 * px, min(de.x, de.y));
          col += (uKeyColor * 0.22 + uRimColor * 0.16) * edge * facing * uEdge;
        }
        col *= uBright;
        // The far end steps back (light falls off away from where it pools).
        float dist = distance(cameraPosition, vWorld);
        col *= mix(1.0, uFall.z, smoothstep(uFall.x, uFall.y, dist));
        float fogK = smoothstep(uFog.x, uFog.y, dist);
        col = mix(col, uFogColor, fogK);
        gl_FragColor = vec4(col * alpha, alpha);
      }`,
  })
  // Premultiplied: the window's cross-fade blends the picture over the 3D wiring under it.
  material.premultipliedAlpha = true
  return { material, uniforms }
}

/** The die's cut sides: oxide strata with a thin line at each metal level above the
 * silicon (the wiring levels at true relative heights, stretched by the vertical exaggeration),
 * and the sawn silicon below. Kept dark: the top is the subject. */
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
        // Only the oxide part: the sawn silicon below stays, so there is no gap under the window.
        if (uWindowOpen > 0.5 && xy.x > uWindow.x - 0.5 && xy.x < uWindow.z + 0.5 && xy.y > uWindow.y - 0.5 && xy.y < uWindow.w + 0.5 && vZ > uSurface * uExag) discard;
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorld);
        float z = vZ / uExag;
        float NoL = max(dot(N, uKeyDir), 0.0), NoR = max(dot(N, uRimDir), 0.0);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
        vec3 col;
        if (z > uSurface) {
          // Oxide strata, a little lighter toward the top; each metal level a thin line.
          float t = clamp((z - uSurface) / (uTop - uSurface), 0.0, 1.0);
          col = mix(vec3(0.008, 0.012, 0.015), vec3(0.014, 0.020, 0.024), t);
          float px = max(fwidth(z), 1e-4);
          for (int i = 0; i < 6; i++) {
            float lo = uLevels[i] - uThick[i], hi = uLevels[i];
            float inside = smoothstep(lo - px, lo + px, z) * (1.0 - smoothstep(hi - px, hi + px, z));
            float topEdge = 1.0 - smoothstep(0.0, 2.5 * px, hi - z);
            vec3 metalCol = (i == 0 ? vec3(0.11, 0.085, 0.04) : vec3(0.055, 0.058, 0.064)) * (1.0 + 0.8 * topEdge);
            col = mix(col, metalCol, inside);
          }
          col += czEnv(reflect(-V, N), 0.3) * (0.004 + 0.06 * fres);
          col += uKeyColor * NoL * 0.012 + uRimColor * NoR * 0.018;
        } else {
          // Sawn silicon: grey, a dull sheen, a little lighter just under the glass (where the saw
          // left it smoothest), so the die reads as a slab with a thickness.
          col = vec3(0.030, 0.033, 0.038);
          col += czEnv(reflect(-V, N), 0.45) * 0.03 + uKeyColor * NoL * 0.025 + uRimColor * NoR * 0.035;
          col *= mix(0.45, 1.0, smoothstep(-uBody, uSurface * uExag, vZ));
          col += vec3(0.05, 0.055, 0.06) * (1.0 - smoothstep(0.0, max(fwidth(vZ) * 2.5, 1e-3), uSurface * uExag - vZ));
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
