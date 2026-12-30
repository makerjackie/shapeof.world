declare module 'virtual:app-worlds' {
  import type { ComponentType } from 'react'
  import type { ExperienceControls } from '~/components/ExperienceShell'
  import type { WorldExperience } from '~/data/worlds/types'
  import type { ExperienceDictionary } from '~/i18n/experience'

  type AppWorld = Pick<WorldExperience, 'id' | 'accent' | 'poster' | 'posterMobile' | 'title' | 'posterTitle'> & {
    titleEn: string
    load: () => Promise<{
      Renderer: ComponentType<{ controls: ExperienceControls }>
      dictionary: ExperienceDictionary
    }>
  }
  /** Written by vite.config.mjs from the app's own list: only the chosen worlds end up in the build. */
  export const worlds: Record<string, AppWorld>
}
