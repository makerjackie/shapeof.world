import { trackEvent } from '~/lib/analytics'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy, DownloadSimple, ShareNetwork, X } from '@phosphor-icons/react'

import { useI18n } from '~/i18n'

import { coverRect, worldThumbnail } from '~/lib/posters'

import './MomentCard.css'

/**
 * The card a user actually posts.
 *
 * A bare link says "look at this simulator". A card says "here is the thing I
 * made and what happened" — it carries the image, the state that produced it,
 * and the question, so it survives being screenshotted out of context.
 *
 * Portrait 4:5 because the target channels are 小红书 / 抖音 / Instagram, where
 * a landscape card is cropped or shrunk into a thumbnail.
 */
const CARD_WIDTH = 1080
const CARD_HEIGHT = 1350

export type MomentCardProps = {
  open: boolean
  worldId?: string
  onClose: () => void
  /** World-supplied redraw-and-read, for canvases that cannot be read later. */
  capture?: (() => string | null) | null
  /** URL that restores the exact state, already localized. */
  url: string
  /** The question the world asks; the reason a stranger should care. */
  question: string
  /** One line describing what the sharer set up, if the world publishes one. */
  summary?: string
  /** Fallback artwork when the live canvas cannot be read. */
  posterUrl?: string
  accent?: string
  onShared?: (method: 'copy' | 'native' | 'download') => void
}

/**
 * Read the experience canvas. WebGL contexts created without
 * `preserveDrawingBuffer` return a blank buffer outside their own frame, which
 * is most of the 3D worlds — so a blank result is expected, not an error, and
 * we quietly fall back to the poster.
 */
function captureStage(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('.experience-stage canvas'))
  // Largest visible canvas is the stage; small ones are overlays or sparklines.
  const stage = canvases
    .filter((item) => item.width > 64 && item.height > 64 && item.clientHeight && item.clientWidth
      && !item.closest('[hidden]') && getComputedStyle(item).visibility !== 'hidden')
    .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]
  return stage ?? null
}

function isBlank(source: HTMLCanvasElement | HTMLImageElement): boolean {
  try {
    const probe = document.createElement('canvas')
    probe.width = 24
    probe.height = 24
    const context = probe.getContext('2d', { willReadFrequently: true })
    if (!context) return true
    context.drawImage(source, 0, 0, 24, 24)
    const { data } = context.getImageData(0, 0, 24, 24)
    // Some renderers clear to a very dark blue before their assets arrive.
    // A uniform clear colour is just as empty as a transparent canvas.
    let low = 255, high = 0
    for (let i = 0; i < data.length; i += 4) {
      const value = Math.max(data[i], data[i + 1], data[i + 2]) * data[i + 3] / 255
      low = Math.min(low, value)
      high = Math.max(high, value)
      if (high - low > 5) return false
    }
    return true
  } catch {
    // A tainted canvas throws here; treat it as unusable and use the poster.
    return true
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

/** A phone pointed at the saved picture opens the world; a picture on its own leads nowhere. */
async function drawQr(context: CanvasRenderingContext2D, url: string, x: number, y: number, size: number) {
  const { encode } = await import('uqr')
  const target = new URL(url)
  target.searchParams.delete('utm_campaign')
  target.searchParams.set('utm_content', 'qr')
  // A long saved state would make the squares too small to scan.
  if (target.href.length > 160) target.searchParams.delete('s')
  const { data } = encode(target.href, { ecc: 'M', border: 0 })
  const quiet = 14
  const cell = (size - quiet * 2) / data.length
  context.fillStyle = '#f4f0e8'
  context.beginPath()
  context.roundRect(x, y, size, size, 14)
  context.fill()
  context.fillStyle = '#07090d'
  data.forEach((row, rowIndex) => row.forEach((dark, column) => {
    // The extra half pixel closes the hairlines between neighbouring squares.
    if (dark) context.fillRect(x + quiet + column * cell, y + quiet + rowIndex * cell, cell + 0.5, cell + 0.5)
  }))
}

/** Cover-fit a source into a box, cropping the overflow. */
function drawCover(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  // Crop the source. Scaling a tall canvas past the destination painted the
  // stage into the text and QR code below the image, after the fade ended.
  const crop = coverRect(sourceWidth, sourceHeight, width, height)
  context.drawImage(source, crop.x, crop.y, crop.width, crop.height, x, y, width, height)
}

function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): Array<string> {
  const lines: Array<string> = []
  let line = ''
  // Chinese breaks between any two characters, other scripts between words;
  // closing punctuation stays with what it follows.
  for (const character of text.match(/(?:[\p{Script=Latin}\p{N}'’%$¥-]+|[^])[，。？！、；：》」）,.?!;:)”]*\s*/gu) ?? []) {
    const candidate = line + character
    if (context.measureText(candidate).width > maxWidth && line) {
      lines.push(line)
      line = character
      if (lines.length === maxLines) break
    } else {
      line = candidate
    }
  }
  if (lines.length < maxLines && line) lines.push(line)
  if (lines.length === maxLines && line && lines[maxLines - 1] !== line) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`
  }
  return lines
}

export function MomentCard({
  open,
  worldId,
  onClose,
  capture,
  url,
  question,
  summary,
  posterUrl,
  accent = '#e8c27a',
  onShared,
}: MomentCardProps) {
  const { t } = useI18n()
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const blobRef = useRef<Blob | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const generationRef = useRef(0)
  // Inside WeChat a page cannot open the share sheet or save a file; a long press on the picture does both.
  const inWechat = typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent)
  const [buildError, setBuildError] = useState(false)

  const build = useCallback(async () => {
    const generation = ++generationRef.current
    setBusy(true)
    setBuildError(false)
    try {
      const card = document.createElement('canvas')
      card.width = CARD_WIDTH
      card.height = CARD_HEIGHT
      const context = card.getContext('2d')
      if (!context) throw new Error('Canvas unavailable')

      context.fillStyle = '#07090d'
      context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

      const imageHeight = Math.round(CARD_HEIGHT * 0.68)
      let painted = false

      // A world that knows how to redraw itself wins: WebGL canvases are blank
      // to anyone reading them outside the render loop.
      try {
        const supplied = capture?.()
        if (supplied) {
          const frame = await loadImage(supplied)
          if (!isBlank(frame)) {
            drawCover(context, frame, frame.naturalWidth, frame.naturalHeight, 0, 0, CARD_WIDTH, imageHeight)
            painted = true
          }
        }
      } catch {
        // A lost graphics context can fail during capture as well as decoding.
      }

      const stage = painted ? null : captureStage()
      if (stage && !isBlank(stage)) {
        drawCover(context, stage, stage.width, stage.height, 0, 0, CARD_WIDTH, imageHeight)
        painted = true
      }
      if (!painted && posterUrl) {
        try {
          const poster = await loadImage(posterUrl)
          drawCover(context, poster, poster.naturalWidth, poster.naturalHeight, 0, 0, CARD_WIDTH, imageHeight)
          painted = true
        } catch {
          /* fall through to the plain panel below */
        }
      }
      if (!painted) {
        const wash = context.createLinearGradient(0, 0, CARD_WIDTH, imageHeight)
        wash.addColorStop(0, '#131c26')
        wash.addColorStop(1, '#0a0f15')
        context.fillStyle = wash
        context.fillRect(0, 0, CARD_WIDTH, imageHeight)
      }

      // Let the artwork fade into the caption block instead of hard-cutting.
      const fade = context.createLinearGradient(0, imageHeight - 220, 0, imageHeight)
      fade.addColorStop(0, 'rgba(7, 9, 13, 0)')
      fade.addColorStop(1, 'rgba(7, 9, 13, 1)')
      context.fillStyle = fade
      context.fillRect(0, imageHeight - 220, CARD_WIDTH, 220)

      const margin = 76
      const qrSize = 196
      const textWidth = CARD_WIDTH - margin * 2 - qrSize - 40
      let cursor = imageHeight + 34

      if (summary) {
        context.font = '600 40px system-ui, -apple-system, "PingFang SC", sans-serif'
        context.fillStyle = accent
        for (const line of wrapText(context, summary, textWidth, 2)) {
          context.fillText(line, margin, cursor + 34)
          cursor += 54
        }
        cursor += 16
      }

      context.font = '700 52px system-ui, -apple-system, "PingFang SC", sans-serif'
      context.fillStyle = '#f2f6fb'
      for (const line of wrapText(context, question, textWidth, summary ? 2 : 3)) {
        context.fillText(line, margin, cursor + 44)
        cursor += 70
      }

      context.font = '500 32px system-ui, -apple-system, "PingFang SC", sans-serif'
      context.fillStyle = 'rgba(160, 176, 194, 0.92)'
      context.fillText(`${t('brand.name')}  ·  shapeof.world`, margin, CARD_HEIGHT - 68)
      try { await drawQr(context, url, CARD_WIDTH - margin - qrSize, CARD_HEIGHT - 60 - qrSize, qrSize) }
      catch { /* The picture still names the site. */ }

      const blob = await new Promise<Blob | null>((resolve) => card.toBlob(resolve, 'image/jpeg', 0.92))
      if (generation !== generationRef.current) return
      blobRef.current = blob
      setPreview(card.toDataURL('image/jpeg', 0.92))
    } catch {
      if (generation === generationRef.current) setBuildError(true)
    } finally {
      if (generation === generationRef.current) setBusy(false)
    }
  }, [accent, capture, posterUrl, question, summary, t, url])

  useEffect(() => {
    if (!open) return
    void build()
    window.requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }))
  }, [open, build])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.showModal()
    return () => {
      generationRef.current += 1
      dialog.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [open])

  const [copyError, setCopyError] = useState(false)

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopyError(false)
      setCopied(true)
      onShared?.('copy')
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      trackEvent({ event: 'share_error', worldId, value: 'clipboard' })
      setCopyError(true)
    }
  }, [url, onShared, worldId])

  const download = useCallback(() => {
    if (!preview) return
    const link = document.createElement('a')
    link.href = preview
    link.download = 'shapeof-world.jpg'
    link.click()
    onShared?.('download')
  }, [preview, onShared])

  const shareNative = useCallback(async () => {
    const blob = blobRef.current
    const file = blob ? new File([blob], 'shapeof-world.jpg', { type: 'image/jpeg' }) : null
    try {
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: summary ? `${summary} — ${question}` : question, url })
      } else if (navigator.share) {
        await navigator.share({ title: question, text: summary, url })
      } else {
        await copyLink()
        return
      }
      onShared?.('native')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') { trackEvent({ event: 'share_cancel', worldId, value: 'native' }); return }
      trackEvent({ event: 'share_error', worldId, value: 'native' })
      await copyLink()
    }
  }, [copyLink, onShared, question, summary, url, worldId])

  if (!open) return null

  return (
    <dialog ref={dialogRef} className="moment-card" aria-label={t('experience.share')} onCancel={event => { event.preventDefault(); onClose() }}>
      <div className="moment-card-sheet" style={{ ['--moment-accent' as string]: accent }}>
        <button
          ref={closeRef}
          type="button"
          className="moment-card-close"
          onClick={onClose}
          aria-label={t('moment.close')}
        >
          <X weight="bold" />
        </button>

        <div className="moment-card-preview">
          {preview
            ? <img src={preview} alt={summary ? `${summary} — ${question}` : question} />
            : worldId
              ? <img className="moment-card-placeholder" src={worldThumbnail({ id: worldId })} alt="" width={384} height={256} />
              : <div className="moment-card-skeleton" aria-hidden="true" />}
        </div>

        <div className="moment-card-info">
          {buildError && <p role="alert">{t('share.previewError')} <button type="button" onClick={() => void build()}>{t('system.retry')}</button></p>}
          {copyError && <p role="alert">{t('share.copyError')}</p>}
          <div className="moment-card-actions">
            {!inWechat && <button type="button" className="btn-primary moment-card-primary" onClick={() => void shareNative()} disabled={busy}>
              <ShareNetwork weight="bold" /> {t('experience.share')}
            </button>}
            <button type="button" className={inWechat ? 'btn-primary moment-card-primary' : 'btn-secondary'} onClick={() => void copyLink()}>
              {copied ? <Check weight="bold" /> : <Copy weight="bold" />}
              {copied ? t('moment.copied') : t('moment.copyLink')}
            </button>
            {!inWechat && <button type="button" className="btn-secondary" onClick={download} disabled={!preview}>
              <DownloadSimple weight="bold" /> {t('moment.save')}
            </button>}
          </div>

          <p className="moment-card-note">{t(inWechat ? 'moment.wechat' : 'moment.note')}</p>
        </div>
      </div>
      <button type="button" className="moment-card-scrim" onClick={onClose} aria-hidden="true" tabIndex={-1} />
    </dialog>
  )
}
