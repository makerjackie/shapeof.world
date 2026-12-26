import type { Camera, PerspectiveCamera } from 'three'

/**
 * The shell puts the picture above the caption on a 1080 × 1350 card.
 * Recentre on the offset camera's subject before a central crop can cut
 * it off on a narrow phone or lose the right half on a wide desktop.
 */
export function snapshot(canvas: HTMLCanvasElement, camera: Camera) {
  const card = document.createElement('canvas')
  const w = card.width = 1080, h = card.height = 918
  const ctx = card.getContext('2d')
  if (!ctx) return canvas.toDataURL('image/webp', .93)
  const stage = canvas.closest('.wk'), view = (camera as PerspectiveCamera).view
  const x = view?.enabled ? .5 - view.offsetX / view.fullWidth : .5
  const y = view?.enabled ? .5 - view.offsetY / view.fullHeight : .5
  const k = Math.max(w / canvas.width, h / canvas.height)
  const width = k * canvas.width, height = k * canvas.height
  const left = Math.max(w - width, Math.min(0, w * .5 - width * x))
  const top = Math.max(h - height, Math.min(0, h * .445 - height * y))
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(canvas, left, top, width, height)
  // Real-scale planets and the Voyager craft can occupy far less than a pixel.
  // Keep navigation marks from the live view, including its ecliptic chart.
  const chart = stage?.querySelector<HTMLCanvasElement>('.ss-flight-chart[data-deep]')
  if (chart) ctx.drawImage(chart, 90, 154, 900, 474)
  else if (stage) {
    const rect = canvas.getBoundingClientRect(), marks = stage.querySelectorAll<HTMLElement>(
      '.vg-marker,.ss-name[data-dot][data-note],.ss-name[data-aim][data-dot]')
    for (const m of marks) {
      if (getComputedStyle(m).visibility !== 'visible' || m.style.opacity === '0') continue
      const bounds = m.getBoundingClientRect(), label = m.querySelector('span')?.textContent
      const dx = parseFloat(m.style.getPropertyValue('--sx')) || 0
      const dy = parseFloat(m.style.getPropertyValue('--sy')) || 0
      const a = left + (bounds.left + dx - rect.left) * width / rect.width
      const b = top + (bounds.top + dy - rect.top) * height / rect.height
      if (a < 10 || a > w - 10 || b < 10 || b > h - 130) continue
      ctx.strokeStyle = ctx.fillStyle = m.hasAttribute('data-aim') || m.classList.contains('vg-marker') ? '#ffd28a' : '#dae9ff'
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a, b, 7, 0, Math.PI * 2); ctx.stroke()
      if (!label || marks.length > 4) continue
      ctx.font = '500 26px system-ui,sans-serif'; ctx.textAlign = a > w / 2 ? 'right' : 'left'
      ctx.fillText(label, a + (a > w / 2 ? -15 : 15), b + 9)
    }
  }
  return card.toDataURL('image/webp', .93)
}
