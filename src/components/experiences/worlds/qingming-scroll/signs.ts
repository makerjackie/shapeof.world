/** Words that can be read in the painting, on one small sheet (signs.webp beside this file). Cells are left, bottom, right, top. */
import { SHEET } from './sign-sheet'
export type SignId = keyof typeof SHEET
export const SIGN = SHEET
