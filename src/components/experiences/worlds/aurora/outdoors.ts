/** Puts the night together: sky, curtains, mountains, water and beach, from the shore up to the height of the space station. */
import * as T from 'three'
import { Clouds } from './clouds'
import { Backdrop } from './sky'
import { Curtains, fromMagnetic, type Weather } from './curtain'
import { Land } from './land'
import { lean } from './place'
import { adding, Fill, lightTarget, type Stage } from './stage'
import { Skyline, type Look } from './skyline'
import { eyeUniforms, setEye, View } from './view'

export type Night = {
  weather: Weather
  /** Greenwich sidereal angle in degrees. */
  turn: number
  /** How bright the curtains are and the wide glow behind them. */
  power: number
  soft: number
  land: number
  globe: number
  cloud: number
  /** Kilometres the eye has moved toward the equator from the fjord. */
  back: number
  city: number
  /** A drawn horizon instead of the fjord. */
  skyline: Look | null
  /** Falling electrons: where they stop, in kilometres, and how many are shown. */
  rain: { stop: number; much: number } | null
  seconds: number
}

export class Outdoors {
  readonly view = new View()
  readonly east = new T.Vector3()
  readonly north = new T.Vector3()
  readonly curtains: Curtains
  readonly backdrop: Backdrop
  land: Land | null = null
  /** Extra things in front, such as the beach. */
  near: { draw(gl: T.WebGLRenderer): void; dispose(): void } | null = null
  private skyline: Skyline | null = null
  private clouds: Clouds | null = null
  readonly disc = lightTarget(128, 128, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  readonly mirror = lightTarget(2, 2, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true })
  /** The curtains alone, in a smaller picture: they are soft, and this is where the time goes. */
  private veil = lightTarget(2, 2, { samples: 4 })
  private lay = new Fill('uniform sampler2D uFrom; uniform vec2 uStep; varying vec2 vUv; vec3 at(float x, float y) { return texture2D(uFrom, vUv + vec2(x, y) * uStep).rgb; } void main() { gl_FragColor = vec4(at(0., 0.) * .28 + (at(-1., .3) + at(1., -.3)) * .2 + (at(-.4, -.8) + at(.4, .8)) * .1 + (at(-1.9, .1) + at(1.9, -.1)) * .06, 1.); }', { uFrom: { value: this.veil.texture }, uStep: { value: new T.Vector2() } }, adding)
  private eye = eyeUniforms()
  private middle = new T.Vector3(0, 0, 0.4)

  constructor(private stage: Stage, points: number) { this.curtains = new Curtains(this.eye, points); this.backdrop = new Backdrop(this.eye, this.curtains.grain) }

  resize(mirror: number, veil: number) {
    const { width, height } = this.stage.light
    for (const [target, share] of [[this.mirror, mirror], [this.veil, veil]] as const) target.setSize(Math.max(2, Math.round(width * share)), Math.max(2, Math.round(height * share)))
    this.lay.material.uniforms.uStep.value.set(1 / this.veil.width, 1 / this.veil.height)
  }

  /** The ring as a circle in the drawing frame, fitted through three points near the eye. */
  private ring(w: Weather) {
    const at = [-0.35, 0, 0.35].map(d => { const lon = this.curtains.here + d, hour = lon - w.midnight, lat = w.edge + lean * (1 - Math.cos(hour)) + w.wide * 0.5; return fromMagnetic(lat, (lon * 180) / Math.PI) }), [a, b, c] = at
    const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)), x = (a.lengthSq() * (b.y - c.y) + b.lengthSq() * (c.y - a.y) + c.lengthSq() * (a.y - b.y)) / d, y = (a.lengthSq() * (c.x - b.x) + b.lengthSq() * (a.x - c.x) + c.lengthSq() * (b.x - a.x)) / d
    return this.middle.set(x, y, Math.hypot(a.x - x, a.y - y))
  }

  /** Draws the night into the stage's light. */
  frame(night: Night) {
    const { stage: { gl, light }, view, curtains, backdrop, land } = this, w = night.weather, b = backdrop.uniforms
    curtains.power = night.power; curtains.set(w); curtains.uniforms.uEast.value.copy(this.east); curtains.uniforms.uNorth.value.copy(this.north)
    setEye(this.eye, view)
    b.uBand.value.copy(this.ring(w)); b.uSoft.value = night.soft; b.uGlobe.value = night.globe; b.uCloud.value = night.cloud; b.uCity.value = night.city; b.uTime.value = night.seconds; b.uSize.value = Math.max(1, light.height / 900) * 1.15
    const flow = Math.max(...w.groups) * night.power * (1 + 1.5 * w.burst.power); b.uLit.value.set(0.2, 1, 0.36).multiplyScalar(0.085 * flow)
    backdrop.aim(night.turn)
    gl.setClearColor(0, 1)
    const low = view.height < 60 && land && night.land > 0
    if (low || night.skyline) { gl.setRenderTarget(this.disc); gl.clear(); curtains.draw(gl, 'dome') }
    if (low) {
      land.aim(view, this.east, this.north); land.uniforms.uTime.value = night.seconds; land.uniforms.uShown.value = night.land; land.uniforms.uDot.value = Math.max(1, light.height / 900)
      if (view.height < 0.9) { gl.setRenderTarget(this.mirror); gl.clear(); backdrop.draw(gl, true); curtains.draw(gl, 'mirror'); land.draw(gl, true) }
    }
    gl.setRenderTarget(this.veil); gl.clear(); curtains.draw(gl)
    gl.setRenderTarget(light); gl.clear(true, true, false)
    backdrop.draw(gl); this.lay.draw(gl)
    if (night.rain) curtains.fall(gl, night.rain.stop, night.rain.much)
    if (night.skyline) (this.skyline ??= new Skyline(this.eye, curtains.grain, this.disc.texture)).draw(gl, night.skyline, this.east, this.north, night.city)
    if (low) { land.draw(gl); if (view.height < 0.4) this.near?.draw(gl); if (view.height > 1.5) (this.clouds ??= new Clouds(this.eye, curtains.grain, this.disc.texture)).draw(gl, view.height, night.back, night.seconds, this.east, this.north) }
  }
  dispose() { this.curtains.dispose(); this.backdrop.dispose(); this.land?.dispose(); this.near?.dispose(); this.skyline?.dispose(); this.clouds?.dispose(); this.disc.dispose(); this.mirror.dispose(); this.veil.dispose(); this.lay.dispose() }
}
