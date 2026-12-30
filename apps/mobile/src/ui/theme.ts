import { Platform, type TextStyle } from 'react-native'
import type { Locale } from '../data/types'
import { fonts } from '../generated/type'

/** The website's own colours (STYLE.md). */
export const ink = { ground: '#07090b', raised: '#12161a', pressed: '#1a1f25', line: '#ffffff14', text: '#f4f0e8', soft: '#b8b8b3', faint: '#8a8a85', amber: '#ffd166', onAmber: '#14110a' } as const

/** Titles: Song type in Chinese, Cormorant in English, which is drawn smaller and needs a size more. */
export function serif(locale: Locale, size: number): TextStyle {
  return locale === 'zh'
    ? { fontFamily: fonts.serifZh, fontSize: size, lineHeight: Math.round(size * 1.34), color: ink.text, includeFontPadding: false }
    : { fontFamily: fonts.serifEn, fontSize: Math.round(size * 1.14), lineHeight: Math.round(size * 1.36), color: ink.text, includeFontPadding: false }
}
export const sans = (size: number, color: string = ink.soft): TextStyle => ({ fontSize: size, lineHeight: Math.round(size * 1.5), color, includeFontPadding: false, ...Platform.select({ ios: {}, default: { fontFamily: 'sans-serif' } }) })
