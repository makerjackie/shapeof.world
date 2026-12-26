import { createContext, useContext } from 'react'

/** The world to go to after this one: the same one as in the page header. The shell provides it. */
export type NextWorld = {
  /** Missing when only its picture is known. */
  title?: string
  image: string
  follow: () => void
}

export const NextWorldContext = createContext<NextWorld | null>(null)
export const useNextWorld = () => useContext(NextWorldContext)
