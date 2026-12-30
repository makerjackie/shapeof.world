import { memo, useCallback, useRef, type ComponentRef } from 'react'
import { Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { change, useSaved } from '../data/store'
import type { World } from '../data/types'
import { useOpener, type Box } from '../stage/opener'
import { say } from '../words'
import { Icon, Touch } from './parts'
import { ink, sans, serif } from './theme'

/** Darkens towards the foot for the words there. It sets in slowly, or a light picture shows where it begins. */
export const shade = (from: number, to = 0.86) => {
  const at = (share: number) => Math.round(from + (100 - from) * share), dark = (share: number) => (to * share).toFixed(2)
  return { experimental_backgroundImage: `linear-gradient(to bottom, rgba(7,9,11,0) ${from}%, rgba(7,9,11,${dark(0.14)}) ${at(0.25)}%, rgba(7,9,11,${dark(0.52)}) ${at(0.55)}%, rgba(7,9,11,${to}) 100%)` }
}

/** Finds a cover on the screen so the way in and the way out both belong to it. */
export function useWhereabouts(radius: number) {
  const ref = useRef<ComponentRef<typeof View>>(null), { width, height } = useWindowDimensions()
  const whereabouts = useCallback(() => new Promise<Box | null>((resolve) => {
    if (!ref.current) return resolve(null)
    ref.current.measure((_x, _y, w, h, x, y) => {
      const onScreen = w > 0 && x > -w / 2 && y > -h / 2 && x < width - w / 2 && y < height - h / 2
      resolve(onScreen ? { x, y, width: w, height: h, radius } : null)
    })
  }), [width, height, radius])
  return [ref, whereabouts] as const
}

/** Characters of one word are held together by a sign nobody sees. iOS has a rule of its own for this. */
export const held = (words: string, pieces: string[], locale: string) => (locale === 'zh' && Platform.OS === 'android' ? pieces.map((piece) => [...piece].join('\u2060')).join('') : words)

type CoverProps = { world: World; width: number; height: number; wide?: boolean; size?: number }

/** A world on a shelf: its cover and its name. */
export const Cover = memo(function Cover({ world, width, height, wide = false, size = 18 }: CoverProps) {
  const { locale, favourites } = useSaved(), open = useOpener()
  const [ref, whereabouts] = useWhereabouts(18)
  const loved = favourites.includes(world.id), name = world.name[locale], note = world.graphic ? say(locale, 'graphic') : ''
  return (
    <View style={{ width, height }}>
      <Touch ref={ref} onPress={() => open(world, whereabouts)} accessibilityLabel={[name, note, world.question[locale]].filter(Boolean).join('. ')} style={[styles.card, { width, height }]}>
        <Image source={wide ? world.cover.wide : world.cover.tall} style={{ width, height }} resizeMode="cover" resizeMethod="scale" fadeDuration={0} />
        <View style={[StyleSheet.absoluteFill, styles.words, width < 125 && { padding: 10 }, shade(wide ? 28 : 38, 0.9)]}>
          <Text style={[serif(locale, size), styles.name]} numberOfLines={wide ? 2 : 4} textBreakStrategy="balanced" lineBreakStrategyIOS="push-out">{held(name, world.pieces.name, locale)}</Text>
          {note ? <Text style={[sans(12, '#f4f0e8cc'), styles.name, { marginTop: 2 }]} numberOfLines={1}>{note}</Text> : null}
        </View>
      </Touch>
      <View style={styles.heart}>
        <Touch onPress={() => change.favourite(world.id)} give={0.8} accessibilityLabel={`${say(locale, loved ? 'removeFavourite' : 'addFavourite')} ${name}`} style={styles.heartFace}>
          <Icon name="heart" lifted solid={loved} size={18} color={loved ? ink.amber : ink.text} />
        </Touch>
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  card: { borderRadius: 18, overflow: 'hidden', backgroundColor: ink.raised },
  words: { justifyContent: 'flex-end', padding: 13 },
  name: { textShadowColor: '#07090bb0', textShadowRadius: 7, textShadowOffset: { width: 0, height: 1 } },
  heart: { position: 'absolute', top: 0, right: 0 },
  heartFace: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
