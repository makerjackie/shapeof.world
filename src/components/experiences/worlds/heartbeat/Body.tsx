import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as T from 'three'
import { assetUrl } from '~/lib/asset-host'
import { beat } from './beat'
import { Blood } from './Blood'
import { CUTS, moveCut, type View } from './Heart'
import { opened } from './lamps'
import { poseAt, timesAt } from './model'
import { limitedHeart } from './quality'
import { CYCLE } from './sounds'
import { capMaterial, counter, insideMaterial, junctionUniforms, membraneMaterial, readSection, readSkins, skinMaterial, upright } from './skin'

/** A file read whole and turned into something to draw. */
const reader = <What,>(turn: (data: ArrayBuffer) => Promise<What>) => class extends T.Loader<What> {
  load(url: string, onLoad: (what: What) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const file = new T.FileLoader(this.manager); file.setResponseType('arraybuffer'); file.load(url, data => { turn(data as ArrayBuffer).then(onLoad).catch(e => onError?.(e)) }, onProgress, onError)
  }
}
const Skins = reader(readSkins), Cuts = reader(readSection), at = (file: string) => assetUrl(`/assets/heartbeat/v2/${file}`)
const OUTER = [at('outer-lit-1024.webp'), at('outer-bump-1024.webp')]
const INNER = [at('inner-rooms-1024.webp'), at('inner-outlet-1024.webp'), at('inner-bump-1024.webp'), at('grain-rooms.webp'), at('grain-outlet.webp')]
function loadInside() {
  useLoader.preload(Skins, at('inside.bin'))
  useLoader.preload(Cuts, at('section.bin'))
  useLoader.preload(T.TextureLoader, INNER)
}

/** Start the parallel requests before waiting on any one of the meshes. */
export function useWarmHeart(inside: boolean) {
  useEffect(() => {
    useLoader.preload(Skins, at('skin.bin'))
    useLoader.preload(T.TextureLoader, OUTER)
    if (inside) loadInside()
  }, [inside])
}

const dress = (t: T.Texture, color: boolean, gl: T.WebGLRenderer) => { t.flipY = false; t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t }
/** Loads finer pictures in the background and puts each in its place once the graphics card has it. */
function useFiner(material: T.ShaderMaterial, list: readonly (readonly [slot: string, file: string, color: boolean])[]) {
  const { gl, invalidate } = useThree()
  useEffect(() => {
    if (limitedHeart(navigator) || gl.capabilities.maxTextureSize < 2048) return
    let here = true; const loader = new T.TextureLoader(), mine: T.Texture[] = []
    for (const [slot, file, color] of list) loader.load(at(file), t => { if (!here) return t.dispose(); gl.initTexture(dress(t, color, gl)); mine.push(t); material.uniforms[slot].value = t; invalidate() })
    return () => { here = false; mine.forEach(t => t.dispose()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material, gl, invalidate])
}

/** Warm only the small textures and sections. Defer the high-resolution
 * interior and the blood passes until the first cut, then keep them mounted. */
export function Body({ view, simple }: { view: MutableRefObject<View>; simple: boolean }) {
  const requested = view.current.open > 0 || view.current.tracking
  const [inside, setInside] = useState(requested)
  useLayoutEffect(() => {
    beat.cut.value.set(0, 0, 1, 96)
    beat.wave.value = beat.blood.value = beat.time.value = beat.tour.value = 0
  }, [])
  useEffect(() => {
    if (inside) return
    if (requested) { setInside(true); return }
    if (limitedHeart(navigator)) return
    const timer = setTimeout(loadInside, 2500)
    return () => clearTimeout(timer)
  }, [inside, requested])
  useFrame(({ frameloop, invalidate }, delta) => {
    const v = view.current, t = timesAt(v.rate), pose = poseAt(v.ms, t)
    beat.squeeze.value = pose.squeeze; beat.kick.value = pose.kick; beat.inlet.value = pose.inlet; beat.outlet.value = pose.outlet
    beat.now.value = ((v.ms % t.beat) + t.beat) % t.beat; beat.back.value = Math.min(t.stop + 30, t.beat)
    beat.tour.value = T.MathUtils.damp(beat.tour.value, v.tracking ? 1 : 0, 10, delta)
    beat.wave.value = T.MathUtils.damp(beat.wave.value, v.wave ? 1 : 0, 5, delta)
    const cut = CUTS[v.cut]
    if (!v.ready || !v.tracking) moveCut(cut.n, T.MathUtils.lerp(cut.closed, cut.open, v.ready ? v.open : 0), delta, 6.5)
    const c = beat.cut.value; opened.value = T.MathUtils.smoothstep(94 - c.w, 0, 30); upright.value = T.MathUtils.smoothstep(c.z, .55, .85)
    // Damping still has to finish if we landed directly on a held valve.
    // Stop once the remaining cut offset and blend changes are subpixel.
    if (frameloop === 'demand' && v.ready && (
      Math.abs(c.w - cut.open) > .0001 ||
      Math.abs(c.x - cut.n.x) + Math.abs(c.y - cut.n.y) + Math.abs(c.z - cut.n.z) > .00001 ||
      Math.abs(beat.blood.value - v.blood) > .0005 || beat.tour.value > .0005 || beat.wave.value > .0005
    )) invalidate()
  }, -4)
  return <><Outside simple={simple} />{(inside || requested) && <Suspense fallback={null}><Inside view={view} simple={simple} /></Suspense>}</>
}
function Outside({ simple }: { simple: boolean }) {
  const { gl } = useThree(), skin = useLoader(Skins, at('skin.bin')).get('outer')!, first = useLoader(T.TextureLoader, OUTER)
  const material = useMemo(() => skinMaterial(dress(first[0], true, gl), dress(first[1], false, gl)), [first, gl]), size = simple || gl.capabilities.maxTextureSize < 4096 ? 2048 : 4096
  useFiner(material, [['tLit', `outer-lit-${size}.webp`, true], ['tBump', `outer-bump-${size}.webp`, false]]); useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={skin} material={material} frustumCulled={false} />
}
const VALVES = ['mitral', 'tricuspid', 'aortic', 'pulmonary'] as const, SHEET = new T.PlaneGeometry(300, 300, 60, 150), FORWARD = new T.Vector3(0, 0, 1), turn = new T.Quaternion(), way = new T.Vector3()
function Inside({ view, simple }: { view: MutableRefObject<View>; simple: boolean }) {
  const { gl, invalidate } = useThree(), skin = useLoader(Skins, at('skin.bin')).get('outer')!, all = useLoader(Skins, at('inside.bin')), section = useLoader(Cuts, at('section.bin')), group = useRef<T.Group>(null)
  const pictures = useLoader(T.TextureLoader, INNER)
  useLayoutEffect(() => {
    const v = view.current
    junctionUniforms.tJunction.value = section.junction
    junctionUniforms.uJunctionAt.value.copy(section.bodyAt)
    junctionUniforms.uJunctionSize.value.copy(section.bodySize)
    v.ready = true
    invalidate()
    return () => { v.ready = false; junctionUniforms.tJunction.value = null }
  }, [section, view, invalidate])
  const kit = useMemo(() => {
    const [rooms, outlet, bump, grainA, grainB] = pictures.map((t, i) => dress(t, i < 2, gl)), across = { uX: { value: new T.Vector3(1, 0, 0) }, uY: { value: new T.Vector3(0, 1, 0) } }
    return {
      across, wall: insideMaterial(rooms, outlet, bump), cap: capMaterial(section, grainA, grainB, across),
      up: counter(T.BackSide), down: counter(T.FrontSide),
      mitral: membraneMaterial(false), tricuspid: membraneMaterial(false),
      aortic: membraneMaterial(true), pulmonary: membraneMaterial(true),
    }
  }, [pictures, section, gl])
  useFiner(kit.wall, simple || gl.capabilities.maxTextureSize < 4096 ? [['tBump', 'inner-bump-2048.webp', false]] : [['tRooms', 'inner-rooms-2048.webp', true], ['tOutlet', 'inner-outlet-2048.webp', true], ['tBump', 'inner-bump-4096.webp', false]])
  useEffect(() => () => Object.values(kit).forEach(m => { if (m instanceof T.Material) m.dispose() }), [kit])
  useFrame(() => {
    const { focus, ms } = view.current
    // A chosen gate stays lit. The other leaflet can still announce its
    // own closure without moving the camera or clearing the selection.
    const light = (gate: 'mitral' | 'aortic', at: number) => {
      if (!focus) return 0
      if (focus === gate) return 1
      const idle = focus === 'both' ? .23 : 0
      return T.MathUtils.lerp(1, idle, T.MathUtils.smoothstep(Math.abs(at - ms), 25, 80))
    }
    kit.mitral.uniforms.uFocus.value = light('mitral', CYCLE.shut)
    kit.aortic.uniforms.uFocus.value = light('aortic', CYCLE.stop)
    const c = beat.cut.value; if (group.current) group.current.visible = c.w < 94; way.set(c.x, c.y, c.z); turn.setFromUnitVectors(FORWARD, way)
    kit.across.uX.value.set(1, 0, 0).applyQuaternion(turn); kit.across.uY.value.set(0, 1, 0).applyQuaternion(turn)
  }, -2)
  const inner = all.get('inner')!
  return <group ref={group} visible={false}>
    <mesh geometry={inner} material={kit.wall} frustumCulled={false} />
    {VALVES.map(v => <mesh key={v} geometry={all.get(v)} material={kit[v]} frustumCulled={false} />)}
    {[skin, inner].flatMap((g, i) => [kit.up, kit.down].map((m, j) => <mesh key={`${i}${j}`} geometry={g} material={m} renderOrder={1} frustumCulled={false} />))}
    <Blood view={view} simple={simple} sheet={SHEET} section={section} across={kit.across} />
    <mesh geometry={SHEET} material={kit.cap} renderOrder={2} frustumCulled={false} />
  </group>
}
