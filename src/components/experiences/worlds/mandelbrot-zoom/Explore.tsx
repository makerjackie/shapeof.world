import { Camera as CameraIcon, MapPin } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Action, WorldTitle } from '~/components/experiences/world-kit'
import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import type { Camera } from './mandelbrot-model'
import { address, places, preferred } from './places'
import type { Coast } from './scene'

type Scene = RefObject<Coast | null>

function Views({ scene, selected }: { scene: Scene; selected: number }) {
  const tx = useExperienceI18n()
  const grid = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const tiles = grid.current!.querySelectorAll('canvas')
    let index = 0, frame = 0
    const next = () => {
      if (scene.current?.thumbnail(tiles[index], index)) ++index
      if (index < tiles.length) frame = requestAnimationFrame(next)
    }
    frame = requestAnimationFrame(next)
    return () => cancelAnimationFrame(frame)
  }, [scene])
  return <div className="mb-views" ref={grid} role="group" aria-label={tx('挑一处海岸')}>
    {places.map(({ name, camera, named }, i) =>
      <Action key={name} outline onClick={() => scene.current?.visit(i)}>
        <canvas width="198" height="124" aria-hidden="true" />
        <span aria-current={i === selected || undefined} title={address(camera).join(', ')}>{tx(name)}{!named && <sup>*</sup>}</span>
      </Action>)}
    <small>{tx('* 是我们取的名字')}</small>
  </div>
}

export function magnification(depth: number) {
  const scale = 10 ** depth
  if (depth < 5) return Number(scale.toPrecision(5)).toString()
  const exponent = String(Math.floor(depth)).replace(/\d/g, n => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+n])
  const base = Number((scale/10**Math.floor(depth)).toPrecision(5))
  return (base === 1 ? '' : base + ' × ') + '10' + exponent
}

/** Capture in the same task as the WebGL draw. Print enough digits to
 * recover the focus to much better than one pixel, including on a phone. */
function snapshot(scene: Coast, title: string, camera: Camera, zoom: string) {
  const source = scene.capture()
  if (!source) return false
  const image = document.createElement('canvas')
  const w = image.width = Math.max(840, source.width)
  const h = Math.round(w*source.height/source.width)
  const portrait = h > w
  const px = Math.round(w/(portrait ? 37 : 56)), gutter = Math.round(w*.043)
  image.height = h + (portrait ? 10 : 9)*px
  const ctx = image.getContext('2d')
  if (!ctx) return false
  ctx.drawImage(source,0,0,w,h)
  ctx.fillStyle = '#10191b'
  ctx.fillRect(0,h,w,image.height-h)
  ctx.fillStyle = '#fff7ea'
  ctx.font = '600 ' + (portrait ? 1.36 : 1.64)*px + 'px system-ui, sans-serif'
  ctx.fillText(title, gutter, h+2.74*px)
  ctx.fillStyle = '#ffd191'
  ctx.font = '500 ' + (portrait ? .94 : 1.15)*px + 'px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(zoom, w-gutter, h+2.68*px)
  ctx.fillStyle = '#b6cbc9'
  ctx.font = px + 'px system-ui, sans-serif'
  ctx.fillText('shapeof.world',w-gutter,h+(portrait ? 8.97 : 7)*px)
  ctx.textAlign = 'left'
  ctx.font = 1.14*px + 'px ui-monospace, Menlo, monospace'
  const [x,y] = address(camera)
  ctx.fillText('x  '+x, gutter, h+5.19*px)
  ctx.fillText('y  '+y, gutter, h+7*px)
  const link = document.createElement('a')
  link.download = 'mandelbrot-zoom-' + camera.depth.toFixed(3) + '.jpg'
  link.href = image.toDataURL('image/jpeg',.95)
  link.click()
  return true
}

// Preserve the full number on copy. On a narrow screen prefer a break
// near the middle, instead of leaving two digits on a line of their own.
function decimal(value: string) {
  const middle = Math.ceil(value.length/2)
  return <>{value.slice(0, middle)}<wbr />{value.slice(middle)}</>
}

export function Explore({ scene, camera, touch }: {
  scene: Scene; camera: Camera; touch: boolean
}) {
  const tx = useExperienceI18n()
  const [location, show] = useState(false), [error, warn] = useState(false)
  const zoom = tx('放大倍数') + '  ' + magnification(camera.depth)
  const index = preferred(camera), selected = places[index]
  const name = selected ? tx(selected.name) : tx('我的海岸')
  const [x,y] = address(camera)
  return <>
    <WorldTitle className="mb-find" title={tx('你去找')}
      text={error ? tx('画面还在计算，请再试一次。') : tx(touch ? '两指缩放，拖动探索。' : '滚轮缩放，拖动探索。')}
      more={<Views selected={index} scene={scene} />}>
      <Action outline icon={MapPin} onClick={() => show(true)}>{tx('坐标')}</Action>
      <Action outline icon={CameraIcon} onClick={() => warn(!scene.current || !snapshot(scene.current, name, camera, zoom))}>{tx('存照片')}</Action>
    </WorldTitle>
    {location && <Explain title={name} closeLabel={tx('关闭')} onClose={() => show(false)}>
      {selected && !selected.named && <p>{tx('名字是我们取的。')}</p>}
      <p>{zoom}</p>
      <code className="mb-address">x  {decimal(x)}<br />y  {decimal(y)}</code>
      <p>{tx('用顶部的分享按钮，把这个位置发给朋友。')}</p>
    </Explain>}
  </>
}
