import { useCallback } from 'react'
import { useI18n } from '~/i18n/index'

/** Copy added in pass 4 carries its English right here. The world's generated English
 * dictionary stands at 24,970 of its 25,000 bytes (the opening and the older journey share it),
 * so new sentences cannot go through it until that limit is settled. Older copy still uses tx(). */
export function useBilingual() {
  const { locale } = useI18n()
  return useCallback((zh: string, en: string) => (locale === 'en' ? en : zh), [locale])
}

const NBSP = '\u00a0'
/** Keep "2.92 × 3.52 mm" on one line: no break between a number, a times sign and a unit. */
export function keepTogether(text: string) {
  return text
    .replace(/(\d) (?=×)/g, `$1${NBSP}`)
    .replace(/× (?=\d)/g, `×${NBSP}`)
    .replace(/(\d) (?=(?:µm|μm|mm|nm|cm)(?![A-Za-z]))/g, `$1${NBSP}`)
}
