import { useLayoutEffect, useRef } from 'react'
import { Quaternion, Vector2, Vector3 } from 'three'
import { useExperienceI18n } from '~/i18n/experience'
import { smooth } from './model'
import { beijing, radius, shanghai, type Orbit } from './orbit'

const home = beijing.clone().add(shanghai).normalize()
// Leave the tiny opening visible beside the line when comparing by tap.
const eye = new Vector3(-0.016, 1, 0.006).normalize()

/** Move both cities by a single rotation of the sphere. This preserves
 * their great-circle separation, including at the foreshortened limb. */
export function Ruler({ orbit, calm }: { orbit: Orbit; calm: boolean }) {
  const tx = useExperienceI18n()
  const button = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const node = button.current!
    const lines = node.querySelectorAll('path')
    const names = node.querySelectorAll('g')
    const distance = node.querySelector<SVGTextElement>('.distance')!
    let labelWidth = 0, lastWidth = 0
    const rotation = new Quaternion(), a = new Vector3(), b = new Vector3(), c = new Vector3()
    const from = new Vector3(), ray = new Vector3(), pos = home.clone()
    const grab = new Vector2(), start = new Vector2(), point = new Vector2(), middle = new Vector2()
    let id: number | null = null, tapped = 0, moving = false
    const compare = () => { tapped = 1.85 }

    const controller = new AbortController(), { signal } = controller
    node.addEventListener('pointerdown', event => {
      if (id !== null || event.button !== 0) return
      id = event.pointerId
      node.setPointerCapture(id)
      const box = node.parentElement!.getBoundingClientRect()
      start.set(event.clientX, event.clientY)
      grab.set(event.clientX - box.left, event.clientY - box.top).sub(middle)
      moving = false
      tapped = 0
    }, { signal })
    node.addEventListener('pointermove', event => {
      if (id !== event.pointerId) return
      point.set(event.clientX, event.clientY)
      if (!moving && start.distanceTo(point) < 3) return
      moving = true
      const box = node.parentElement!.getBoundingClientRect()
      point.sub(grab)
      point.x -= box.left; point.y -= box.top
    }, { signal })
    const release = (event: PointerEvent) => {
      if (id !== event.pointerId) return
      id = null
      if (!moving && event.type === 'pointerup') compare()
    }
    node.addEventListener('pointerup', release, { signal })
    node.addEventListener('lostpointercapture', release, { signal })
    node.addEventListener('click', event => { if (!event.detail) compare() }, { signal })

    let last = '', position = -1
    orbit.project = (camera, width, height, dt) => {
      if (position !== orbit.at) {
        position = orbit.at
        const style = node.parentElement!.style
        style.setProperty('--ty-label', String(1 - smooth(0.08, 0.31, position)))
        style.setProperty('--ty-shade', String(smooth(0.40, 0.91, position)))
        style.setProperty('--ty-arrival', String(smooth(0.80, 1, position)))
        style.setProperty('--ty-action', position >= 0.88 ? 'visible' : 'hidden')
        node.hidden = position >= 0.28
      }
      const opacity = 1 - smooth(0.10, 0.28, orbit.at)
      if (!opacity) return
      tapped = Math.max(0, tapped - dt)
      if (id !== null && moving) {
        ray.set(2 * point.x / width - 1, 1 - 2 * point.y / height, 0.5)
          .unproject(camera).sub(camera.position).normalize()
        from.copy(camera.position)
        from.y += radius
        const closest = -ray.dot(from)
        const depth = Math.sqrt(Math.max(0, closest ** 2 - from.lengthSq() + radius ** 2))
        pos.copy(from).addScaledVector(ray, closest - depth).normalize()
      } else if (id === null) {
        const to = tapped ? eye : home
        if (calm || pos.distanceToSquared(to) < 1e-7) pos.copy(to)
        else pos.lerp(to, 1 - Math.exp(-dt * 10)).normalize()
      }
      const away = !!tapped || (id !== null && moving) || !pos.equals(home)
      const key = [width,height,orbit.at,orbit.turn,pos.x,pos.y,pos.z,away].join(',')
      if (last === key) return
      last = key
      rotation.setFromUnitVectors(home,pos)
      const project = (p: Vector3, origin: Vector3) => {
        p.copy(origin).applyQuaternion(rotation).multiplyScalar(radius)
        p.y -= radius
        p.project(camera)
        p.x = (p.x + 1) * width / 2; p.y = (1 - p.y) * height / 2
      }
      project(a,beijing); project(b,shanghai); project(c,home)
      middle.set(c.x,c.y)
      // City names are only true at home. Keep the distance anchored
      // beside the midpoint on the way out and until the line settles.
      if (away && lastWidth !== width) {
        distance.removeAttribute('textLength')
        labelWidth = Math.min(distance.getComputedTextLength(), width / 2 - 22)
        distance.setAttribute('textLength', String(labelWidth))
        lastWidth = width
      }
      node.toggleAttribute('data-away', away)
      const margin = width > height ? .35 * width : 0
      const onRight = c.x < margin + labelWidth + 22 && c.x + labelWidth + 22 <= width
      distance.classList.toggle('right', onRight)
      node.style.transform = `translate3d(${c.x - 82}px,${c.y - 36}px,0)`
      node.style.opacity = String(opacity)
      a.sub(c); b.sub(c)
      for (const line of lines) line.setAttribute('d', `M${a.x},${a.y} Q${-(a.x+b.x)/2},${-(a.y+b.y)/2} ${b.x},${b.y}`)
      names[0].setAttribute('transform', `translate(${a.x},${a.y})`)
      names[1].setAttribute('transform', `translate(${b.x},${b.y})`)
    }
    return () => { controller.abort(); delete orbit.project }
  }, [orbit, calm, tx])

  return (
    <button ref={button} type="button" className="typhoon-ruler" data-experience-overlay="true"
      aria-label={tx('把北京到上海的距离移到台风上比较')}>
      <svg width="110" height="72" viewBox="-82 -36 110 72" aria-hidden="true">
        <path className="under" /><path />
        <g><circle r="3.2" /><text x="-9" y="2">{tx('北京')}</text></g>
        <g><circle r="3.2" /><text x="-9" y="7">{tx('上海')}</text></g>
        <text className="distance" dy=".34em" lengthAdjust="spacingAndGlyphs">{tx('北京到上海 1072 公里')}</text>
      </svg>
    </button>
  )
}
