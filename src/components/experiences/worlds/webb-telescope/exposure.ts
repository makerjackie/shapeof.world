import type { Camera } from 'three'
import { worldPrefersReducedMotion } from '~/lib/world-motion'
import { thermalEdges } from './heat'
import { clamp, ease, type Flight } from './model'
import { deepField, pillars, ray, solarSystem } from './photos'
import { starlight } from './starlight'
import { COUNT, type Pose, type Section } from './story'

const files = {
  atlas: new URL('./art/images.webp', import.meta.url),
  psf: new URL('./art/diffraction.webp', import.meta.url),
  visible: new URL('./art/hubble.webp', import.meta.url),
  top: new URL('./art/webb-top.webp', import.meta.url),
  bottom: new URL('./art/webb-bottom.webp', import.meta.url),
  smacs: new URL('./art/smacs.webp', import.meta.url),
  earth: new URL('./art/earth.webp', import.meta.url),
  moon: new URL('./art/moon.webp', import.meta.url),
}
type Photo = keyof typeof files

/** The second plane contains the recorded images and educational overlays.
 * Decode a set no earlier than the preceding shot. No idle animation loop. */
export function exposure(plate: HTMLCanvasElement, redraw: () => void) {
  const c = plate.getContext('2d')!
  const album = new Map<Photo, HTMLImageElement>()
  const focus = starlight(),
    system = solarSystem()
  let stamp = -Infinity,
    last = -1,
    dirty = false
  function photo(key: Photo) {
    let image = album.get(key)
    if (!image) {
      image = new Image()
      image.onload = redraw
      image.src = files[key].href
      album.set(key, image)
    }
    return image.complete && image.naturalWidth > 0 ? image : undefined
  }
  function draw(p: Pose, w: number, h: number, ratio: number, camera: Camera, f: Flight, section?: Section) {
    const { heat, focus: weight, compare, field, journey: t, turns } = p
    const atlas = p.wings || weight ? photo('atlas') : undefined
    const psf = p.wings || weight ? photo('psf') : undefined
    if (!heat && !weight && !compare && !field) {
      if (dirty) c.clearRect(0, 0, plate.width, plate.height)
      dirty = false
      last = -1
      return false
    }
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio)
    if (plate.width !== width || plate.height !== height) {
      plate.width = width
      plate.height = height
    }
    c.setTransform(width / w, 0, 0, height / h, 0, 0)
    c.clearRect(0, 0, w, h)
    dirty = true
    // Dissolve one plate into the next without exposing the mechanical
    // rig underneath the two photographs.
    const dark = weight + compare + field >= 0.999999 && t < 0.396
    if (dark) {
      c.fillStyle = '#030305'
      c.fillRect(0, 0, w, h)
    }
    let covered = dark
    if (section) {
      c.save()
      c.globalAlpha = ease(0.81, 1, heat)
      thermalEdges(c, w, h, camera, f, section)
      c.restore()
    }
    if (weight > 0) {
      const now = performance.now()
      if (turns === COUNT && last >= 0 && last < COUNT && weight === 1) stamp = now
      if (turns !== COUNT || worldPrefersReducedMotion()) stamp = -Infinity
      const flash = (1 - clamp((now - stamp) / 536)) ** 2
      if (flash > 0) redraw()
      c.save()
      c.globalAlpha = weight
      focus(c, w, h, turns, atlas, psf, flash)
      c.restore()
      covered ||= weight === 1
    }
    last = weight > 0 ? turns : -1
    if (compare > 0 || weight === 1) {
      const visible = photo('visible'),
        top = photo('top'),
        bottom = photo('bottom')
      if (compare > 0 && visible && top && bottom) {
        c.save()
        c.globalAlpha = compare
        pillars(c, w, h, p.split, visible, [top, bottom])
        c.restore()
        covered ||= compare === 1
      }
    }
    if (field > 0 || compare === 1) {
      const image = photo('smacs'),
        earth = photo('earth'),
        moon = photo('moon')
      if (field > 0) {
        const glow = field * (1 - ease(0.396, 0.588, t))
        if (image && glow > 0) {
          c.save()
          c.globalAlpha = glow
          deepField(c, w, h, t, image)
          c.restore()
          covered ||= glow === 1
        }
        c.save()
        c.globalAlpha = field
        ray(c, w, h, t, camera)
        c.restore()
        c.save()
        c.globalAlpha = field
        system(c, w, h, ease(0.65, 1, t) * field, earth, moon)
        c.restore()
      }
    }
    return covered
  }
  return {
    draw,
    // The shell reads the first canvas twice to detect a finished frame.
    // Keep the composed opening on the 2D plate, so a still 3D shot or a
    // deep-linked photograph survives WebGL's transient drawing buffer.
    retainOpening(source: HTMLCanvasElement) {
      c.save()
      c.resetTransform()
      c.globalCompositeOperation = 'destination-over'
      c.drawImage(source, 0, 0, plate.width, plate.height)
      c.restore()
      dirty = true
    },
    dissolve(source: HTMLCanvasElement, alpha: number) {
      if (!plate.width || !plate.height) return
      c.save()
      c.resetTransform()
      c.globalAlpha = alpha
      c.drawImage(source, 0, 0, plate.width, plate.height)
      c.restore()
      dirty = true
    },
    dispose() {
      for (const img of album.values()) img.onload = null
      album.clear()
      plate.width = plate.height = 0
    },
  }
}
