import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useFine } from '~/components/experiences/world-kit/fine'
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as T from 'three'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { film } from '~/components/experiences/world-kit/film'
import { isWorldPaused } from '~/lib/world-playback'
import { strain } from '~/lib/frame-pace'
import { SCREEN, screen, type Place, type Size } from './load'

/** Turns the picture dark while one place makes way for another. */
class Curtain {
  private material = new T.ShaderMaterial({ vertexShader: SCREEN, fragmentShader: 'uniform float uShut; void main() { gl_FragColor = vec4(.012, .017, .03, uShut); }', uniforms: { uShut: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })
  private scene = new T.Scene(); private camera = new T.Camera(); shut = 1
  constructor() { this.scene.add(screen(this.material)) }
  draw(gl: T.WebGLRenderer) { if (this.shut < 0.004) return; this.material.uniforms.uShut.value = this.shut; const kept = gl.autoClear; gl.autoClear = false; gl.render(this.scene, this.camera); gl.autoClear = kept }
  dispose() { this.material.dispose() }
}

export type Cast<Id extends string> = { get(id: Id): Place; made(): Place[]; dispose(): void }
export type Shown<Id extends string> = { place: Id; /** What the picture shows now, for the panels. */ onFrame: (dt: number, showing: Id, open: boolean) => void }

function Room<Id extends string>({ cast, shown, onSlow }: { cast: Cast<Id>; shown: MutableRefObject<Shown<Id>>; onSlow: (dpr: number) => void }) {
  const { gl, size, viewport } = useThree(), curtain = useMemo(() => new Curtain(), []), showing = useRef<Id | null>(null), pace = useRef({ frames: 0, waited: 0 })
  const last = useRef<Size>({ width: 1, height: 1, dpr: 1, tall: false })
  useEffect(() => () => { curtain.dispose() }, [curtain])
  useShareCapture(() => { if (!showing.current) return null; cast.get(showing.current).frame(gl, last.current, 0); return gl.domElement.toDataURL('image/jpeg', 0.9) })
  useFrame((_, raw) => {
    const dt = isWorldPaused() || document.hidden ? 0 : Math.min(raw, 0.05), want = shown.current.place, now = pace.current
    now.frames++; now.waited += strain(raw)
    if (now.waited > 2) { if (now.frames / now.waited < 46 && viewport.dpr > 1.05) onSlow(Math.max(1, viewport.dpr * 0.85)); now.frames = now.waited = 0 }
    last.current = { width: size.width, height: size.height, dpr: viewport.dpr, tall: size.width <= 720 && size.height > size.width || size.width / size.height < 0.9 }
    const next = cast.get(want), same = showing.current === want
    if (!same) { curtain.shut = Math.min(1, curtain.shut + raw * 4.2); if (curtain.shut >= 1 && next.ready()) { showing.current = want; now.frames = now.waited = 0 } }
    else curtain.shut = Math.max(0, curtain.shut - raw * 1.7)
    if (showing.current) { const place = cast.get(showing.current); place.frame(gl, last.current, dt); film({ place, id: showing.current, camera: place.camera, delta: dt }) } else gl.clear()
    curtain.draw(gl); shown.current.onFrame(dt, showing.current ?? want, same && curtain.shut < 0.5)
  }, 1)
  return null
}
export function Stage<Id extends string>(props: { cast: Cast<Id>; shown: MutableRefObject<Shown<Id>> }) {
  const [usual, setUsual] = useState(() => Math.min(window.devicePixelRatio, 2, Math.max(1, Math.sqrt(3.6e6 / (window.innerWidth * window.innerHeight))))), [dpr, watching, finer] = useFine(usual)
  return <Canvas flat dpr={dpr} gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }} onCreated={({ gl }) => { gl.setClearColor('#03050a'); gl.toneMapping = T.NoToneMapping; gl.outputColorSpace = T.LinearSRGBColorSpace }}>{watching}<Room {...props} onSlow={now => { if (!finer) setUsual(now) }} /></Canvas>
}
