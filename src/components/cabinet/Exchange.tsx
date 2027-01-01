import { useEffect, useRef, useState } from 'react'
import { Action } from '~/components/experiences/world-kit'
import { chooseSlide } from '~/lib/cabinet-storage'
import type { Cabinet } from './Room'
import type { Slide } from '~/lib/cabinet'

/** A second impression, beside the question. The old slide stays in the
 * hand, still free to turn. Putting it down defers the decision. */
export function Exchange({ slide, zh, prepare }: { slide: Slide; zh: boolean; prepare: Cabinet['prepare'] }) {
  const thumbnail = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const work = new AbortController()
    void prepare(slide, work.signal)
      .then(image => {
        const canvas = thumbnail.current
        if (canvas && image && !work.signal.aborted) {
          const { data, width, height } = image
          const g = canvas.getContext('2d')!
          canvas.width = width
          canvas.height = height
          const ice = g.createImageData(width, height)
          for (let i = 0; i < width * height; i++) {
            ice.data[i * 4] = 211
            ice.data[i * 4 + 1] = 237
            ice.data[i * 4 + 2] = 255
            ice.data[i * 4 + 3] = data![i * 2]
          }
          g.putImageData(ice, 0, 0)
          setReady(true)
        }
      })
      .catch(() => {
        if (!work.signal.aborted) setFailed(true)
      })
    return () => work.abort()
  }, [slide, prepare])
  const answer = async (accept: boolean) => {
    if (!(await chooseSlide(slide, accept))) setFailed(true)
  }
  return (
    <div className="cabinet-choice">
      <figure>
        <canvas ref={thumbnail} aria-label={zh ? '新长的雪花' : 'New crystal'} />
        <figcaption>
          <time dateTime={slide.day}>{slide.day}</time>
        </figcaption>
      </figure>
      <div>
        <p>
          {failed
            ? zh
              ? '暂时换不了，原片还在。'
              : 'Couldn’t switch. Your slide is safe.'
            : !ready
              ? zh
                ? '新雪花还在长…'
                : 'Growing the new crystal…'
              : zh
                ? '换上新养的这片吗？'
                : 'Switch to the new snowflake?'}
        </p>
        <div className="cabinet-answers">
          <Action outline onClick={() => void answer(false)}>
            {zh ? '留原片' : 'Keep original'}
          </Action>
          {ready && (
            <Action primary onClick={() => void answer(true)}>
              {zh ? '换上' : 'Switch'}
            </Action>
          )}
        </div>
      </div>
    </div>
  )
}
