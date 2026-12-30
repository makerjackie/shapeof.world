import { requireNativeModule, requireNativeView } from 'expo'
import type { ComponentType, Ref } from 'react'
import type { ViewProps } from 'react-native'

export type HapticKind = 'tick' | 'tap' | 'thud' | 'rumble'
export type Tier = 'low' | 'mid' | 'high'

type Native = {
  /** Folder of the page's own files, as React Native's pictures address it. */
  files: string
  /** `engine` is the Chromium version behind Android's WebView; 0 where that question does not arise. */
  device(): { tier: Tier; engine: number }
  read(key: string): string | null
  write(key: string, value: string): void
  previousApp(): { locale?: string | null; muted?: boolean | null; haptics?: boolean | null }
  setHaptics(enabled: boolean): Promise<void>
  haptic(kind: HapticKind, strength: number): Promise<void>
  /** Milliseconds since a finger last lifted off a world, or -1. */
  sinceTouch(): number
  setImmersive(on: boolean): Promise<void>
  /** A line in the system log, only while someone is measuring (docs/RUNTIME.md). */
  note(text: string): void
}

export type StageHandle = { send(json: string): Promise<void>; reload(): Promise<void> }
type StageProps = ViewProps & {
  ref?: Ref<StageHandle>
  onMessage: (event: { nativeEvent: { json: string } }) => void
  /** The page's process was lost and a new page is on its way. */
  onGone: (event: { nativeEvent: { crashed: boolean } }) => void
}

export const stage = requireNativeModule<Native>('WorldStage')
export const StageView = requireNativeView('WorldStage') as ComponentType<StageProps>
