import { createContext, use } from 'react'
import type { World } from '../data/types'

export type Box = { x: number; y: number; width: number; height: number; radius: number }
/** Where a cover is on the screen right now; null once it has scrolled or gone away. */
export type Whereabouts = () => Promise<Box | null>
export type OpenWorld = (world: World, whereabouts?: Whereabouts) => void

export const OpenerContext = createContext<OpenWorld>(() => {})
export const useOpener = () => use(OpenerContext)
