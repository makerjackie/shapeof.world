const visitKey = 'oneworld:periodic-table:visited:v1'
// Before this entry existed, the cabinet saved a collection (even an empty one) on mount.
const legacyKey = 'oneworld:periodic-table:museum:elements:v1'

export function cabinetFirst(step: string | undefined, capture: boolean) {
  if (capture || step === 'table') return true
  if (step === 'tubes' || step === 'scan' || step === 'sign') return false
  try {
    return localStorage.getItem(visitKey) === '1' || localStorage.getItem(legacyKey) !== null
  } catch {
    return false
  }
}

export function rememberVisit() {
  try { localStorage.setItem(visitKey, '1') } catch { /* Storage may be blocked. */ }
}
