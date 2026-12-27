// The site listens on window. Give the open card first refusal at document
// level while leaving any modal above the airport in charge of its own keys.
function covered(stage: Element) {
  return stage.closest('[inert], [data-panel-open="true"], [data-overlays-hidden="true"]') || document.querySelector('dialog[open]')
}

export function listenToCard(stage: Element, dismiss: () => void) {
  if (!covered(stage)) stage.querySelector<HTMLElement>('.wk-card-head button')?.focus({ preventScroll: true })
  function key(e: KeyboardEvent) {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || covered(stage)) return
    e.preventDefault()
    dismiss()
  }
  document.addEventListener('keydown', key)
  return () => document.removeEventListener('keydown', key)
}

// Opening a card unmounts its trigger. Look up the new instance after React
// restores the controls. A moving pin may have left the frame in the meantime.
export function returnToTrigger(stage: Element, label: string, owner: Element | null = null, until = performance.now() + 1300) {
  // An upper panel can leave focus on its own trigger after it closes.
  // Restore from there too, unless the visitor has since moved elsewhere.
  const focused = document.activeElement
  if (!stage.isConnected || covered(stage) || (focused !== document.body && focused !== owner)) return
  const buttons = stage.querySelectorAll<HTMLButtonElement>('.wk-tools button, .airport-jobs button')
  const trigger = Array.from(buttons).find(b => b.getAttribute('aria-label') === label)
  // Vehicle pins stay hidden as the camera pulls back. Allow twice the
  // normal pullback time, but never take focus from the visitor's next action.
  if (trigger?.style.visibility === 'hidden' && performance.now() < until) {
    requestAnimationFrame(() => returnToTrigger(stage, label, owner, until))
    return
  }
  trigger?.focus({ preventScroll: true })
  if (document.activeElement !== trigger) stage.querySelector<HTMLElement>('.wk-next')?.focus({ preventScroll: true })
}
