import wide from './art/rotunda.webp?url'
import tall from './art/dome.webp?url'
import { bind, layer, program, screenVertex, texture, type GL } from './gl'
import { particles, setLens, type Update } from './flow'
import { airVertex, blurFragment, dustFragment, dustVertex, finishFragment, glowFragment, roomFragment, shadowFragment, shadowVertex, traceVertex } from './light'
import { SHAPES, type Shape } from './collection'
import { glazing, type Cut } from './glass'
import { HISTORY, type Grain, type Rules } from './model'
import type { Lens, Pose } from './optics'

export type Frame = {
  lens: Lens; pose: Pose; rules: Rules; clock: number; count: number; grain: Grain
  shape?: Shape; flight?: number; hatch?: [number, number]; shutter?: number; cut?: Cut; opacity?: number
  pinched: boolean; single: number; cloud: number; dpr: number
}

export function painter(gl: GL, capacity: number, wake: () => void) {
  const flow = particles(gl, capacity)
  const parallel = !!gl.getExtension('KHR_parallel_shader_compile')
  const map = program(gl, shadowVertex, shadowFragment)
  const hall = program(gl, screenVertex, roomFragment)
  const air = program(gl, airVertex, dustFragment)
  const dust = program(gl, dustVertex, dustFragment)
  const thread = program(gl, traceVertex, dustFragment)
  const soften = program(gl, screenVertex, glowFragment)
  const blur = program(gl, screenVertex, blurFragment)
  const finish = program(gl, screenVertex, finishFragment)
  const shadow = layer(gl), grains = layer(gl), glow = layer(gl), backdrop = layer(gl)
  const penumbra = layer(gl), haze = layer(gl), compute = layer(gl)
  const room = texture(gl)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([24, 18, 13, 255]))
  const history = texture(gl)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 100, HISTORY / 100, 0, gl.RGBA, gl.FLOAT, null)
  // A single frame usually adds one or two samples to the circular path.
  // Send the touched rows, including the previous tip for a dragged grain.
  let sent: Grain | undefined, tip: Grain['p'] | undefined, lastRow = 0
  function updateTrail(grain: Grain) {
    if (sent === grain && tip === grain.p) return
    const row = Math.floor(((grain.head + HISTORY - 1) % HISTORY) / 100)
    const full = sent !== grain || row < lastRow
    const start = full ? 0 : lastRow
    const rows = full ? HISTORY / 100 : row - start + 1
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, start, 100, rows, gl.RGBA, gl.FLOAT, grain.history, 400 * start)
    sent = grain; tip = grain.p; lastRow = row
  }
  let dirty = true, src = ''
  const cache = new Map<string, HTMLImageElement>()
  function plate(url: string) {
    const old = cache.get(url)
    if (old) return old
    const img = new Image()
    cache.set(url, img)
    img.onload = () => { if (!closed) wake() }
    img.src = url
    return img
  }
  let glass = parallel ? undefined : glazing(gl)
  let closed = false, marked = false
  if (!parallel) glass?.ready()
  gl.disable(gl.DEPTH_TEST)
  gl.blendFunc(gl.ONE, gl.ONE)
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

  return {
    warmPortrait() { return plate(tall).decode() },
    clearPlate() { glass?.erase() },
    update(n: number, args: Update, inDark = false) {
      // Transform feedback continues at night. Even with rasterization
      // disabled a draw on the default framebuffer can present a stale back
      // buffer, so leave the composited canvas entirely untouched.
      if (inDark) compute.clear(1, 1, false)
      flow.step(n, args)
      marked = !!args.plane
    },
    draw({ lens, pose, rules, clock, count, grain, pinched, cloud, single, dpr,
      flight = 1, shape = 'lorenz', hatch = [-2, 0], shutter = 0, cut, opacity = 1 }: Frame) {
      const url = lens.tall ? tall : wide
      if (src !== url) {
        const image = plate(url)
        if (image.complete && image.naturalWidth) {
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, room)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
          src = url; dirty = true
        }
      }
      const w = Math.round(lens.width * dpr), h = Math.round(lens.height * dpr)
      if (gl.canvas.width !== w || gl.canvas.height !== h) { gl.canvas.width = w; gl.canvas.height = h; dirty = true }
      if (dirty) {
        gl.disable(gl.BLEND)
        backdrop.clear(w, h)
        const u = hall.use()
        setLens(gl, u, lens, pose)
        gl.uniform4fv(u.picture, lens.image)
        bind(gl, u.hall, room, 0)
        quad(); dirty = false
      }
      // Compile while the room is already visible, before the slice is needed.
      // On a direct link the butterfly keeps moving while the lens is prepared.
      if (!glass && (cut || clock > .34)) glass = glazing(gl)
      if (cut && !glass?.ready()) cut = undefined
      gl.enable(gl.BLEND)
      if (cut && marked) {
        glass!.record(lens, pose, cut.height, count, flow.draw)
        marked = false
      }
      shadow.clear(468, 364)
      if (cloud > 0) {
        const u = map.use()
        setLens(gl, u, lens, pose)
        gl.uniform1f(u.flight, flight)
        gl.uniform2fv(u.hatch, hatch)
        gl.uniform1i(u.family, SHAPES.indexOf(shape))
        gl.uniform3f(u.rule, rules.sigma, rules.rho, rules.beta)
        gl.uniform1f(u.amount, .00565 * 235000 / count)
        flow.draw(count)
      }
      grains.clear(w, h)
      const a = air.use()
      setLens(gl, a, lens, pose)
      gl.uniform1f(a.time, clock)
      gl.uniform1f(a.dpr, dpr)
      gl.drawArrays(gl.POINTS, 0, lens.tall ? 12288 : 20000)
      if (cloud > 0) {
        const u = dust.use()
        setLens(gl, u, lens, pose)
        gl.uniform1i(u.family, SHAPES.indexOf(shape))
        gl.uniform1f(u.slicing, cut?.height ?? 0)
        gl.uniform1f(u.flight, flight)
        gl.uniform2fv(u.hatch, hatch)
        gl.uniform3f(u.rule, rules?.sigma ?? 10, rules?.rho ?? 28, rules?.beta ?? 8 / 3)
        bind(gl, u.shadow, shadow.tex, 1)
        gl.uniform1f(u.time, clock)
        gl.uniform1f(u.dpr, dpr)
        const density = count / (pose.radius * pose.radius)
        gl.uniform1f(u.grainSize, Math.max(.54, Math.min(1.53, 1.46 / Math.sqrt(density))))
        gl.uniform1f(u.gain, cloud * Math.min(1.55, (lens.tall ? 1.78 : 1.42) / Math.sqrt(density)))
        flow.draw(count)
      }
      if (single > 0) {
        const u = thread.use()
        setLens(gl, u, lens, pose)
        bind(gl, u.history, history, 2)
        updateTrail(grain)
        gl.uniform1i(u.total, HISTORY)
        gl.uniform1i(u.head, grain.head)
        gl.uniform1f(u.dpr, dpr)
        gl.uniform1f(u.gain, single * (lens.tall ? .61 : 1))
        gl.uniform1f(u.pinched, pinched ? 1 : 0)
        gl.drawArrays(gl.POINTS, 0, (HISTORY - 1) * 24)
      }
      gl.disable(gl.BLEND)
      glow.clear(Math.ceil(w / 5), Math.ceil(h / 5))
      const soft = soften.use()
      bind(gl, soft.grains, grains.tex, 0)
      gl.uniform2f(soft.texel, 1 / w, 1 / h)
      quad()
      const b = blur.use()
      haze.clear(Math.ceil(w / 5), Math.ceil(h / 5))
      bind(gl, b.source, glow.tex, 0)
      gl.uniform2f(b.radius, 7.15 / w, 7.15 / h)
      gl.uniform1f(b.wide, .35)
      quad()
      if (cloud > 0) {
        penumbra.clear(360, 280)
        bind(gl, b.source, shadow.tex, 0)
        gl.uniform2f(b.radius, .0045, .0063)
        gl.uniform1f(b.wide, 0)
        quad()
      }
      if (cut) glass!.capture(w, h)
      else gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      const f = finish.use()
      setLens(gl, f, lens, pose)
      bind(gl, f.backdrop, backdrop.tex, 0)
      bind(gl, f.grains, grains.tex, 1)
      bind(gl, f.shadow, cloud > 0 ? penumbra.tex : shadow.tex, 2)
      bind(gl, f.glow, haze.tex, 3)
      gl.uniform1f(f.hasShadow, cloud)
      gl.uniform1f(f.shutter, shutter)
      quad()
      if (cut) glass!.print(lens, pose, cut, dpr, opacity)
    },
    dispose() {
      closed = true
      for (const img of cache.values()) img.onload = null
      glass?.dispose()
      flow.dispose()
      for (const asset of [map, hall, air, dust, thread, soften, blur, finish, shadow, grains, glow, haze, penumbra, backdrop, compute]) asset.dispose()
      gl.deleteTexture(history); gl.deleteTexture(room)
    },
  }
}
