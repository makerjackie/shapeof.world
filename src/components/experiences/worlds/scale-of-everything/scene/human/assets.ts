/**
 * The human lane's baked assets (tools/human/*.py → public/assets/scale-of-everything/human/<v>/):
 * geometry as Draco GLB (positions, normals, one UV set; node units, already in the node's frame)
 * and textures as WebP. Loaded once, before the first frame (the world waits for them, so nothing
 * pops in), with real byte progress.
 *
 * Textures keep glTF's UV convention (flipY false); colour maps are sRGB, data maps linear.
 */
import { BufferGeometry, ClampToEdgeWrapping, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HUMAN_ASSET_FILES, HUMAN_ASSET_VERSION } from '../../engine/human-layout'

export const HUMAN_ASSET_BASE = `/assets/scale-of-everything/human/${HUMAN_ASSET_VERSION}`

export type HumanFile = keyof typeof HUMAN_ASSET_FILES

export interface HumanAssets {
  geometry: Partial<Record<HumanFile, BufferGeometry>>
  texture: Partial<Record<HumanFile, Texture>>
  binary: Partial<Record<HumanFile, ArrayBuffer>>
}

let loaded: HumanAssets | null = null
let pending: Promise<HumanAssets> | null = null

/** Whatever has loaded (null until everything has). */
export function humanAssets(): HumanAssets | null {
  return loaded
}

const COLOUR = /_albedo\./

async function fetchBytes(url: string, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  const reader = res.body?.getReader()
  if (!reader) {
    const b = await res.arrayBuffer()
    onBytes(b.byteLength)
    return b
  }
  const parts: Uint8Array[] = []
  let n = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    n += value.length
    onBytes(value.length)
  }
  const out = new Uint8Array(n)
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out.buffer
}

async function toTexture(name: string, bytes: ArrayBuffer): Promise<Texture> {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const t = new Texture(bmp as unknown as HTMLImageElement)
  t.flipY = false
  t.colorSpace = COLOUR.test(name) ? SRGBColorSpace : NoColorSpace
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.wrapS = t.wrapT = /_tile\./.test(name) ? RepeatWrapping : ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}

async function toGeometry(bytes: ArrayBuffer): Promise<BufferGeometry> {
  const draco = new DRACOLoader().setDecoderPath('/draco/')
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).parseAsync(bytes, '')
    let geom: BufferGeometry | null = null
    gltf.scene.traverse((o) => {
      const m = o as unknown as { isMesh?: boolean; geometry?: BufferGeometry }
      if (!geom && m.isMesh && m.geometry) geom = m.geometry
    })
    if (!geom) throw new Error('no mesh in glb')
    return geom
  } finally {
    draco.dispose()
  }
}

const listeners = new Set<(loaded: number, total: number) => void>()

/** Load every human-lane file once (shared by every caller). `onProgress(loaded, total)` in bytes. */
export function preloadHumanAssets(onProgress?: (loaded: number, total: number) => void): Promise<HumanAssets> {
  if (loaded) return Promise.resolve(loaded)
  if (onProgress) listeners.add(onProgress)
  if (pending) return pending
  const files = Object.keys(HUMAN_ASSET_FILES) as HumanFile[]
  const total = files.reduce((a, f) => a + HUMAN_ASSET_FILES[f], 0)
  let got = 0
  const tick = (n: number) => {
    got += n
    for (const l of listeners) l(got, total)
  }
  pending = (async () => {
    const out: HumanAssets = { geometry: {}, texture: {}, binary: {} }
    await Promise.all(
      files.map(async (f) => {
        const bytes = await fetchBytes(`${HUMAN_ASSET_BASE}/${f}`, tick)
        if (f.endsWith('.glb')) out.geometry[f] = await toGeometry(bytes)
        else if (f.endsWith('.bin')) out.binary[f] = bytes
        else out.texture[f] = await toTexture(f, bytes)
      }),
    )
    loaded = out
    listeners.clear()
    return out
  })()
  pending.catch(() => {
    pending = null
    listeners.clear()
  })
  return pending
}
