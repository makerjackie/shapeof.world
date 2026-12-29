import { useEffect, useMemo, useRef, useState } from 'react'
import { DataTexture, HalfFloatType, LinearFilter, DataUtils, NoColorSpace, RedFormat, RGBAFormat, SRGBColorSpace, Texture, TextureLoader, UnsignedByteType, Vector3 } from 'three'
import { assetUrl } from '~/lib/asset-host'
import fgoalsUrl from './data/fgoals.bin.gz?url'
import fioUrl from './data/fio.bin.gz?url'
import heightUrl from './data/height.bin.gz?url'
import { onGlobe } from './geo'
import { annualTexture, emptyWeather, GRID, heightsKm, mixWeather, unpack, type Grids, type ModelId, type Weather } from './model'

/** What the page asks for. The picture glides towards it. */
export type Wish = { press: number; month: number; running: boolean; model: ModelId; bare: number }
export type Live = {
  press: number; month: number; bare: number; tall: number; time: number
  /** 1 in the low morning view. */
  dawn: number
  sun: Vector3; weather: Weather; rain: DataTexture; annual: DataTexture; ready: number
}

const gridTexture = (data: Uint8Array) => {
  const t = new DataTexture(data, GRID.width, GRID.height, RGBAFormat, UnsignedByteType)
  t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true
  return t
}

async function loadBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  // Some servers unpack .gz on the way.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export function useLive(wish: Wish) {
  const [live] = useState<Live>(() => {
    const weather = emptyWeather()
    return { press: wish.press, month: wish.month, bare: wish.bare, tall: 26, time: 0, dawn: 0, sun: onGlobe(84, 22, 1), weather, rain: gridTexture(weather.rain), annual: gridTexture(new Uint8Array(GRID.width * GRID.height * 4).fill(128)), ready: 0 }
  })
  const grids = useRef<Partial<Record<ModelId, Grids>>>({})
  const shown = useRef('')
  const wanted = useRef(wish); wanted.current = wish
  const model = wish.model
  useEffect(() => {
    if (grids.current[model]) return
    let gone = false
    loadBytes(model === 'fgoals' ? fgoalsUrl : fioUrl).then(data => { if (!gone) grids.current[model] = unpack(data) }, () => {})
    return () => { gone = true }
  }, [model])
  useEffect(() => () => { live.rain.dispose(); live.annual.dispose() }, [live])

  const lastModel = useRef<ModelId | ''>('')
  /** Once a frame. Returns the month so a running clock can be shown. */
  const step = (delta: number) => {
    const w = wanted.current, dt = Math.min(delta, 0.1)
    live.time += dt
    live.press += (w.press - live.press) * (1 - Math.exp(-dt * 5))
    if (Math.abs(live.press - w.press) < 0.002) live.press = w.press
    live.bare += (w.bare - live.bare) * (1 - Math.exp(-dt * 2.5))
    if (Math.abs(live.bare - w.bare) < 0.002) live.bare = w.bare
    // The short way round the year.
    let gap = ((w.month - live.month) % 12 + 12) % 12; if (gap > 6) gap -= 12
    live.month = ((live.month + gap * (1 - Math.exp(-dt * 7))) % 12 + 12) % 12
    const data = grids.current[w.model]
    if (!data) return
    live.ready = Math.min(1, live.ready + dt * 1.2)
    if (lastModel.current !== w.model) {
      lastModel.current = w.model
      ;(live.annual.image.data as Uint8Array).set(annualTexture(data)); live.annual.needsUpdate = true
    }
    const key = `${w.model} ${live.press.toFixed(3)} ${live.month.toFixed(3)}`
    if (key === shown.current) return
    shown.current = key
    mixWeather(data, live.press, live.month, live.weather)
    live.rain.needsUpdate = true
  }
  return { live, step }
}

const blank = (value: number) => { const t = new DataTexture(new Uint8Array([value, value, value, 255]), 1, 1); t.needsUpdate = true; return t }

/** Pictures arrive one after another; the ground is drawn from the first one on. */
export function usePicture(url: string | null, color: boolean): { texture: Texture; ready: boolean } {
  const placeholder = useMemo(() => blank(128), [])
  const [texture, setTexture] = useState<Texture | null>(null)
  useEffect(() => {
    if (!url) return
    let gone = false
    const made = new TextureLoader().load(assetUrl(url), t => { if (!gone) setTexture(t) })
    made.colorSpace = color ? SRGBColorSpace : NoColorSpace
    made.anisotropy = 8
    return () => { gone = true; made.dispose(); setTexture(null) }
  }, [url, color])
  return { texture: texture ?? placeholder, ready: texture !== null }
}

export type Heights = { texture: DataTexture }
const HEIGHT_GRID = { width: 768, height: 350 }
export function useHeights(): Heights | null {
  const [heights, setHeights] = useState<Heights | null>(null)
  useEffect(() => {
    let gone = false, made: DataTexture | undefined
    void loadBytes(heightUrl).then(bytes => {
      if (gone) return
      const half = heightsKm(bytes, HEIGHT_GRID.width).map(km => DataUtils.toHalfFloat(km))
      made = new DataTexture(Uint16Array.from(half), HEIGHT_GRID.width, HEIGHT_GRID.height, RedFormat, HalfFloatType)
      made.minFilter = made.magFilter = LinearFilter; made.needsUpdate = true
      setHeights({ texture: made })
    }, () => {})
    return () => { gone = true; made?.dispose() }
  }, [])
  return heights
}
