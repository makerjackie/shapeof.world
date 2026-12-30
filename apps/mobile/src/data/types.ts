import type { ImageSourcePropType } from 'react-native'

export type Locale = 'zh' | 'en'
export type Words = Record<Locale, string>
export type Credit = Words & { license: string; url?: string }

/** What the native screens know about a world. Written by scripts/catalog.mjs from the website's catalogue. */
export type World = {
  id: string
  /** The shelf it belongs to. */
  field: string
  /** Looks like a real body. Not on the first screen, and its cover says so before it opens. */
  graphic: boolean
  name: Words
  /** The Chinese name and question in their words, so a line never ends inside one. */
  pieces: { name: string[]; question: string[] }
  question: Words
  /** Names and other words people look for, in both languages and in small letters. */
  search: string
  /** Where the subject stands in the wide picture, from left (0) to right (1). */
  focusX: number
  /** The full-screen covers, as addresses inside the page's own files. */
  poster: { tall: string; wide: string }
  cover: { tall: ImageSourcePropType; wide: ImageSourcePropType }
  made: Partial<Words>
  credits: Credit[]
  sources: (Words & { url: string })[]
}

export type Shelf = { id: string; title: Words; worlds: string[] }
