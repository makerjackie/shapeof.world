/**
 * Flipbooks rendered offline from fluid simulations (tools/vfx/, Blender + Mantaflow): a sequence
 * of frames in a grid, two atlases per book.
 *
 * - A: R, G, B = the smoke lit from +X (frame right), +Y (frame up) and +Z (toward the viewer of
 *   the frame), premultiplied by coverage; A = coverage.
 * - B: R, G, B = the smoke lit from -X, -Y, -Z. Books with flame light keep the flame's own light
 *   in G instead of -Y.
 * Colour channels carry the sRGB curve (decoded by the GPU: the textures are tagged sRGB); light
 * maps are radiance per unit of irradiance from that side times `lightScale`, flame light is a
 * share of `emitScale`. This is the "six-way" light map of real-time smoke: the page lights each
 * frame from any direction by blending the six maps with the squared components of the light
 * direction in the frame's basis.
 */

import * as T from 'three'

export type FlipbookMeta = {
  frames: number
  cols: number
  rows: number
  frameWidth: number
  frameHeight: number
  /** Decoded light map x lightScale = radiance per unit of irradiance from that side. */
  lightScale: number
  /** Flame light at 1.0 (books with flame light). */
  emitScale?: number
  /** Mean flame light of each frame, relative to the brightest frame. */
  emitMean?: ReadonlyArray<number>
}

export type Flipbook = { a: T.Texture; b: T.Texture; meta: FlipbookMeta }

/**
 * Decode an atlas without the browser touching its colour: straight from the file, not
 * premultiplied, no colour-space conversion. Rows stay top-down (flipY off): v = 0 is the top.
 */
async function loadAtlas(url: string): Promise<T.Texture> {
  let texture: T.Texture
  if (typeof createImageBitmap === 'function') {
    const loader = new T.ImageBitmapLoader()
    loader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    const bitmap = await loader.loadAsync(url)
    texture = new T.Texture(bitmap as unknown as HTMLImageElement)
  } else {
    texture = await new T.TextureLoader().loadAsync(url)
  }
  texture.flipY = false
  texture.premultiplyAlpha = false
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.wrapS = T.ClampToEdgeWrapping
  texture.wrapT = T.ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}

export async function loadFlipbook(base: string, meta: FlipbookMeta): Promise<Flipbook> {
  const [a, b] = await Promise.all([loadAtlas(`${base}-a.webp`), loadAtlas(`${base}-b.webp`)])
  return { a, b, meta }
}

export function disposeFlipbook(book: Flipbook | null) {
  if (!book) return
  for (const texture of [book.a, book.b]) {
    texture.dispose()
    const image: unknown = texture.image
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close()
  }
}

/** Mean flame light at a (fractional, wrapping) frame position. */
export function emitMeanAt(meta: FlipbookMeta, position: number): number {
  const list = meta.emitMean
  if (!list || list.length === 0) return 1
  const n = list.length
  const p = ((position % n) + n) % n
  const i = Math.floor(p)
  const f = p - i
  return list[i] * (1 - f) + list[(i + 1) % n] * f
}

/**
 * GLSL: frame lookup and six-way lighting. `fbGrid` = (cols, rows, frames, inset) where inset is
 * a margin in frame units kept off the frame edges (mip and bilinear bleed between frames).
 */
export const FLIPBOOK_GLSL = /* glsl */ `
vec2 fbFrameUv(vec2 uv, float frame, vec4 grid) {
  // uv: (0, 0) bottom left of the frame, (1, 1) top right. Atlas rows run top-down (v = 0 top).
  vec2 q = clamp(uv, vec2(grid.w), vec2(1.0 - grid.w));
  float col = mod(frame, grid.x);
  float row = floor(frame / grid.x);
  return vec2((col + q.x) / grid.x, (row + 1.0 - q.y) / grid.y);
}
// Light arriving from direction l (unit, frame basis: x right, y up, z toward the viewer) on the
// smoke, from the six maps.
float fbSixWay(vec3 pos, vec3 neg, vec3 l) {
  vec3 w = l * l;
  return dot(w, mix(neg, pos, step(0.0, l)));
}
// Soft edge toward the frame border: what the simulation pushed out of its box fades out.
float fbEdge(vec2 uv, vec2 width) {
  vec2 e = smoothstep(vec2(0.0), width, uv) * smoothstep(vec2(0.0), width, 1.0 - uv);
  return e.x * e.y;
}
`

/**
 * GLSL: analytic occluders, all in the ship frame. The volume effects cannot read the depth
 * buffer, so the stage (a capped cylinder) and its four legs (capsules) are intersected with the
 * view ray: whatever lies behind them fades out over a short distance instead of ending in a hard
 * line ("soft particles" against these shapes). The deck is the plane y = 0.
 */
export const OCCLUDER_GLSL = /* glsl */ `
uniform vec3 occBodyA;   // stage axis: nozzle-exit centre
uniform vec3 occBodyB;   // stage axis: top
uniform vec3 occLegA[4]; // leg hinges
uniform vec3 occLegB[4]; // leg feet
uniform float occOn;

float occCapsule(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float ra) {
  vec3 ba = pb - pa;
  vec3 oa = ro - pa;
  float baba = dot(ba, ba);
  float bard = dot(ba, rd);
  float baoa = dot(ba, oa);
  float rdoa = dot(rd, oa);
  float oaoa = dot(oa, oa);
  float a = baba - bard * bard;
  float b = baba * rdoa - baoa * bard;
  float c = baba * oaoa - baoa * baoa - ra * ra * baba;
  float h = b * b - a * c;
  if (h >= 0.0 && abs(a) > 1e-9) {
    float t = (-b - sqrt(h)) / a;
    float y = baoa + t * bard;
    if (y > 0.0 && y < baba) return t;
    vec3 oc = (y <= 0.0) ? oa : ro - pb;
    b = dot(rd, oc);
    c = dot(oc, oc) - ra * ra;
    h = b * b - c;
    if (h > 0.0) return -b - sqrt(h);
  }
  return 1e9;
}

float occCylinder(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float ra) {
  vec3 ca = pb - pa;
  vec3 oc = ro - pa;
  float caca = dot(ca, ca);
  float card = dot(ca, rd);
  float caoc = dot(ca, oc);
  float a = caca - card * card;
  float b = caca * dot(oc, rd) - caoc * card;
  float c = caca * dot(oc, oc) - caoc * caoc - ra * ra * caca;
  float h = b * b - a * c;
  if (h < 0.0 || abs(a) < 1e-9) return 1e9;
  h = sqrt(h);
  float t = (-b - h) / a;
  float y = caoc + t * card;
  if (y > 0.0 && y < caca) return t;
  t = (((y < 0.0) ? 0.0 : caca) - caoc) / card;
  if (abs(b + a * t) < h) return t;
  return 1e9;
}

// Distance along the ray (unit rd) to the first solid: the stage, a leg, or (when useDeck) the deck
// (91 x 52 m round the target) and beyond its edges the sea 3.2 m below it.
float occSceneDepth(vec3 ro, vec3 rd, bool useDeck) {
  float t = 1e9;
  if (useDeck && rd.y < -1e-4) {
    float td = -ro.y / rd.y;
    vec3 hit = ro + rd * td;
    if (ro.y > 0.0 && abs(hit.x) < 26.0 && abs(hit.z) < 45.5) t = td;
    else t = (-3.2 - ro.y) / rd.y;
    if (t < 0.0) t = 1e9;
  }
  if (occOn > 0.5) {
    float hb = occCylinder(ro, rd, occBodyA, occBodyB, 1.86);
    if (hb > 0.0) t = min(t, hb);
    for (int i = 0; i < 4; i++) {
      float hl = occCapsule(ro, rd, occLegA[i], occLegB[i], 0.32);
      if (hl > 0.0) t = min(t, hl);
    }
  }
  return t;
}
`

export function occluderUniforms() {
  return {
    occBodyA: { value: new T.Vector3(0, 1e5, 0) },
    occBodyB: { value: new T.Vector3(0, 1e5 + 1, 0) },
    occLegA: { value: [0, 1, 2, 3].map(() => new T.Vector3(0, 1e5, 0)) },
    occLegB: { value: [0, 1, 2, 3].map(() => new T.Vector3(0, 1e5 + 1, 0)) },
    occOn: { value: 0 },
  }
}
