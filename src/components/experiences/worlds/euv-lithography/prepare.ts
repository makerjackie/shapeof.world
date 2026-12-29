/** Gets a large place ready before anyone asks for it: a few milliseconds of building at a time, then its shaders, then one small drawing of each part so that all of it is on the graphics card. */
import { HalfFloatType, PerspectiveCamera, Scene, WebGLRenderTarget, type Object3D, type Texture, type WebGLRenderer } from 'three'
import type { Place } from './places'

export function createPreparation<T extends Place & { surroundings: Texture }>(steps: Generator<void, T>, gl: WebGLRenderer, home: Scene) {
  let made: T | null = null, stopped = false, compiling: Promise<unknown> | null = null, compiled = false, parts: Object3D[] | null = null
  const room = new Scene(), eye = new PerspectiveCamera(60, 1, 0.1, 100), small = new WebGLRenderTarget(8, 8, { type: HalfFloatType, samples: 0 }); eye.position.set(0, 1.5, 14)
  /** As it will be drawn later, or the shaders would be made twice. */
  const aside = (job: () => void) => { const place = made!, target = gl.getRenderTarget(), shown = place.group.visible; room.environment = place.surroundings; room.add(place.group); place.group.visible = true; gl.setRenderTarget(small); job(); gl.setRenderTarget(target); place.group.visible = shown; home.add(place.group) }
  let warmed = false
  /** Builds for so many milliseconds; true once everything stands. */
  const work = (ms: number) => { const until = performance.now() + ms; while (!made) { const step = steps.next(); if (step.done) { made = step.value; made.group.visible = false; home.add(made.group) } else if (performance.now() > until) return false } return true }
  /** One more step towards the first picture; true when there is none left. */
  const warm = () => {
    if (warmed) return true
    if (!compiling) { aside(() => { compiling = gl.compileAsync(made!.group, eye, room).then(() => { compiled = true }, () => { compiled = true }) }); return false }
    if (!compiled) return false
    if (!parts) { parts = []; made!.group.traverse(one => { if ('isMesh' in one && one.visible) parts!.push(one) }) }
    const part = parts.pop(); if (!part) return warmed = true
    const others: Object3D[] = []; made!.group.traverse(one => { if ('isMesh' in one && one !== part && one.visible) { one.visible = false; others.push(one) } }); aside(() => gl.render(room, eye)); for (const one of others) one.visible = true
    return false
  }
  return {
    /** Asked for: so many milliseconds of work now, and true once it can be shown without a stop. */
    ready(ms: number) { const until = performance.now() + ms; if (!work(ms)) return false; while (!warm()) if (performance.now() > until || compiling && !compiled) return false; return true },
    finish() { work(Infinity); return made! },
    /** In spare moments, as long as the place is not on the screen. */
    quietly(soon: boolean) {
      let next = 0; const idle = 'requestIdleCallback' in window, later = (job: () => void) => { next = idle ? window.requestIdleCallback(job, { timeout: 400 }) : window.setTimeout(job, 40) }
      const go = () => { if (stopped || made?.group.visible) return; if (!work(5) || !warm()) later(go) }
      const start = window.setTimeout(go, soon ? 120 : 1500); return () => { window.clearTimeout(start); if (idle) window.cancelIdleCallback(next); else window.clearTimeout(next) }
    },
    dispose() {
      stopped = true
      small.dispose()
      // The room has already removed every scene the visitor opened. The
      // preloaded machine may never have been requested.
      if (made?.group.parent === home) { home.remove(made.group); made.dispose() }
    },
  }
}
