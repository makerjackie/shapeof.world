/** What both checks share: reading the bar along the bottom of a world, and how patient to be with it. */
import sharp from 'sharp'

/** Runs inside the page. `leave` is the world's own word for "this was the last step". */
export const place = () => {
  const tabs = [...document.querySelectorAll('.wk-steps-tab')], next = document.querySelector('.wk-next'), marks = [...document.querySelectorAll('.wk-steps-marks button')]
  const box = next?.getBoundingClientRect()
  return {
    bar: Boolean(next), chapter: tabs.findIndex((tab) => tab.hasAttribute('data-here')) + 1, of: tabs.length,
    step: next?.closest('.wk-steps')?.getAttribute('data-step') ?? '', mark: marks.findIndex((mark) => mark.hasAttribute('aria-current')) + 1,
    views: [...document.querySelectorAll('.wk-modes button')].map((button) => { const at = button.getBoundingClientRect(); return [at.x + at.width / 2, at.y + at.height / 2] }),
    leave: next?.hasAttribute('data-leave') ?? false, spot: box ? [box.x + box.width / 2, box.y + box.height / 2] : null,
  }
}

/** The button may first show the thing to try, and pressing again starts it over: the longer nothing moves, the longer the wait. */
export const patience = (still) => Math.min(9000, 550 * 2 ** still)

/** Two pictures of the screen, made small: the share of it that changed. */
export async function changed(before, after) {
  const [a, b] = await Promise.all([before, after].map((data) => sharp(data).resize(160, 160, { fit: 'fill' }).greyscale().raw().toBuffer()))
  let count = 0
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 10) count++
  return count / a.length
}
