import wide from './art/rotunda.webp?url'
import tall from './art/dome.webp?url'
import { bind, layer, program, screenVertex, texture, type GL } from './gl'
import { particles, setLens, type Update } from './flow'
import { airVertex, blurFragment, dustFragment, dustVertex, finishFragment, glowFragment, roomFragment, shadowFragment, shadowVertex, traceVertex } from './light'
import { HISTORY, type Grain, type Rules } from './model'
import type { Lens, Pose } from './optics'

export type Frame = {
  lens: Lens; pose: Pose; rules?: Rules; clock: number; count: number; grain: Grain
  pinched: boolean; single: number; cloud: number; dpr: number
}

export function painter(gl: GL, capacity: number, wake: () => void) {
  const flow = particles(gl, capacity)
  const map = program(gl, shadowVertex, shadowFragment)
  const hall = program(gl, screenVertex, roomFragment)
  const air = program(gl, airVertex, dustFragment)
  const dust = program(gl, dustVertex, dustFragment)
  const thread = program(gl, traceVertex, dustFragment)
  const soften = program(gl, screenVertex, glowFragment)
  const blur = program(gl, screenVertex, blurFragment)
  const finish = program(gl, screenVertex, finishFragment)
  const shadow = layer(gl), grains = layer(gl), glow = layer(gl), backdrop = layer(gl)
  const penumbra = layer(gl), haze = layer(gl)
  const room = texture(gl)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([24, 18, 13, 255]))
  const history = texture(gl)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 100, HISTORY / 100, 0, gl.RGBA, gl.FLOAT, null)
  let dirty = true, src = ''
  const image = new Image()
  image.onload = () => {
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, room)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    dirty = true; wake()
  }
  gl.disable(gl.DEPTH_TEST)
  gl.blendFunc(gl.ONE, gl.ONE)
  const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3)

  return {
    update(n: number, args: Update) { flow.step(n, args) },
    draw({ lens, pose, rules, clock, count, grain, pinched, cloud, single, dpr }: Frame) {
      const url = lens.tall ? tall : wide
      if (src !== url) { src = image.src = url; dirty = true }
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
      gl.enable(gl.BLEND)
      shadow.clear(468, 364)
      if (cloud > 0) {
        const u = map.use()
        setLens(gl, u, lens, pose)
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
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 100, HISTORY / 100, gl.RGBA, gl.FLOAT, grain.history)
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
        gl.uniform2f(b.radius, .008, .011)
        gl.uniform1f(b.wide, 0)
        quad()
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, w, h)
      const f = finish.use()
      setLens(gl, f, lens, pose)
      bind(gl, f.backdrop, backdrop.tex, 0)
      bind(gl, f.grains, grains.tex, 1)
      bind(gl, f.shadow, cloud > 0 ? penumbra.tex : shadow.tex, 2)
      bind(gl, f.glow, haze.tex, 3)
      gl.uniform1f(f.hasShadow, cloud)
      quad()
    },
    dispose() {
      image.onload = null
      flow.dispose()
      for (const asset of [map, hall, air, dust, thread, soften, blur, finish, shadow, grains, glow, haze, penumbra, backdrop]) asset.dispose()
      gl.deleteTexture(history); gl.deleteTexture(room)
    },
  }
}
