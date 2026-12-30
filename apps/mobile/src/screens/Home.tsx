import { memo, useMemo } from 'react'
import { FlatList, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import * as SplashScreen from 'expo-splash-screen'
import { useNavigation } from '@react-navigation/native'
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context'
import { present, useSaved } from '../data/store'
import type { Locale, World } from '../data/types'
import { leads, shelves, worlds } from '../generated/worlds'
import { useOpener } from '../stage/opener'
import { Cover, held, shade, useWhereabouts } from '../ui/Cover'
import { Icon, RoundButton, Touch } from '../ui/parts'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'

/** A different world leads every day, and one nobody has tried yet comes first. */
const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
let leading: World | undefined
function lead(played: string[]): World {
  if (!leading) {
    const pool = present(leads), fresh = pool.filter((world) => !played.includes(world.id)), from = fresh.length ? fresh : pool
    leading = from[day % from.length]!
  }
  return leading
}

const GAP = 12
/** What a shelf shows before it says "all of them". */
const SHOWN = 8
const calm = (list: World[]) => list.filter((world) => !world.graphic)

type Card = { width: number; height: number; wide: boolean }
type Line = { key: string; title: string; worlds: World[]; card: Card; field?: string; count?: number }

export function Home() {
  const { locale, played, favourites } = useSaved(), insets = useSafeAreaInsets(), { navigate } = useNavigation()
  const { width, height } = useWindowDimensions()
  const first = lead(played), wide = width > height
  const edge = Math.max(18, Math.min(40, width * 0.035)), left = insets.left + edge, right = insets.right + edge
  const down = useSharedValue(0), scrolled = useAnimatedScrollHandler((event) => down.set(event.contentOffset.y))
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(down.get(), [0, 60], [0, 1], 'clamp') }))

  const lines = useMemo(() => {
    // Upright, tall covers: two and a half on a phone, four on a tablet. On its side there is width to spare, so four wide ones fill it.
    const inside = width - left - right, four = (inside - 3 * GAP) / 4
    const card = wide ? { width: four, height: four * 0.64, wide } : { width: width >= 600 ? four : width * 0.345, height: (width >= 600 ? four : width * 0.345) * 4 / 3, wide }
    const small = { width: card.width * (wide ? 0.72 : 1.12), height: card.width * (wide ? 0.45 : 0.72), wide: true }
    // What was opened or kept may be on the first screen, so the ones that look like a real body wait further along.
    const again = calm(present(played)), kept = present(favourites), loved = [...calm(kept), ...kept.filter((world) => world.graphic)]
    const [top, ...rest] = shelves.map((shelf): Line => ({ key: shelf.id, title: shelf.title[locale], worlds: present(shelf.worlds.slice(0, SHOWN)), card, field: shelf.id, count: shelf.worlds.length }))
    return [
      top!,
      // After the first shelf: the first screen is for what there is, not for what has been. One lonely cover looks empty; two begin a row.
      ...(again.length > 1 ? [{ key: 'recent', title: say(locale, 'recent'), worlds: again, card: small }] : []),
      ...(loved.length ? [{ key: 'favourites', title: say(locale, 'favourites'), worlds: loved, card }] : []),
      ...rest,
    ]
  }, [locale, played, favourites, wide, width, left, right])

  return (
    <View style={styles.page}>
      <Animated.FlatList
        data={lines} keyExtractor={(line) => line.key} renderItem={({ item }) => <Row {...item} {...{ locale, left, right }} />}
        ListHeaderComponent={wide
          ? <WideTop world={first} locale={locale} width={width} height={height} left={left} right={right} insets={insets} />
          : <TallTop world={first} locale={locale} width={width} height={height} left={left} right={right} insets={insets} />}
        ListFooterComponent={
          <Touch onPress={() => navigate('All')} style={[styles.everything, { marginLeft: left, marginRight: right }]}>
            <Text style={sans(17, ink.text)}>{say(locale, 'everything').replace('{n}', String(worlds.length))}</Text>
            <Icon name="next" size={15} color={ink.soft} />
          </Touch>}
        // Pictures are let go again a screen away; all 88 at once would fill a small phone's memory.
        initialNumToRender={3} maxToRenderPerBatch={2} windowSize={5}
        onScroll={scrolled} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: insets.bottom + 34 }} showsVerticalScrollIndicator={false}
      />
      {/* The clock stays readable when covers and titles pass under it. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, veil, { bottom: undefined, height: insets.top + 16, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(7,9,11,.9), rgba(7,9,11,.7) 60%, rgba(7,9,11,0))' }]} />
    </View>
  )
}

type RowProps = Omit<Line, 'key'> & { locale: Locale; left: number; right: number }
const Row = memo(function Row({ title, worlds: list, locale, card, left, right, field, count = 0 }: RowProps) {
  const { navigate } = useNavigation(), width = Math.floor(card.width), height = Math.round(card.height)
  const all = () => navigate('All', { field })
  return (
    <View style={{ marginTop: 14 }}>
      <View style={[styles.head, { paddingLeft: left, paddingRight: right }]}>
        <Text accessibilityRole="header" style={[serif(locale, 21), { flex: 1 }]} numberOfLines={1}>{title}</Text>
        {field && (
          <Touch onPress={all} accessibilityLabel={`${title}, ${say(locale, 'all')}`} style={styles.more}>
            <Text style={sans(15, ink.soft)}>{say(locale, 'all')} {count}</Text>
            <Icon name="next" size={12} color={ink.faint} />
          </Touch>
        )}
      </View>
      <FlatList
        horizontal data={list} keyExtractor={(world) => world.id} showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => <Cover world={item} width={width} height={height} wide={card.wide} size={card.width < 180 ? (card.wide ? 16 : 18) : 20} />}
        ItemSeparatorComponent={Between} contentContainerStyle={{ paddingLeft: left, paddingRight: right }}
        getItemLayout={(_, index) => ({ length: width + GAP, offset: left + (width + GAP) * index, index })}
        initialNumToRender={4} maxToRenderPerBatch={3} windowSize={3}
        ListFooterComponent={field && count > list.length ? (
          <Touch onPress={all} accessibilityLabel={`${title}, ${say(locale, 'all')}`} style={[styles.rest, { width: Math.min(width, 130), height, marginLeft: GAP }]}>
            <Text style={sans(16, ink.text)}>{say(locale, 'more').replace('{n}', String(count - list.length))}</Text>
            <Icon name="next" size={14} color={ink.soft} />
          </Touch>) : undefined}
      />
    </View>
  )
}, (before, after) => before.title === after.title && before.count === after.count && before.card.width === after.card.width && before.card.wide === after.card.wide && before.left === after.left && before.right === after.right && before.worlds.map((world) => world.id).join() === after.worlds.map((world) => world.id).join())

const Between = () => <View style={{ width: GAP }} />

function Brand({ locale, style }: { locale: Locale; style: object }) {
  const { navigate } = useNavigation()
  return (
    <View style={[styles.brand, style]}>
      <Image source={require('../../assets/brand/mark.png')} style={{ width: 32, height: 32, marginRight: 10 }} fadeDuration={0} />
      <Text accessibilityRole="header" style={[serif(locale, 18), { flex: 1 }]}>{say(locale, 'name')}</Text>
      <RoundButton icon="search" label={say(locale, 'search')} onPress={() => navigate('All', { search: true })} />
      <RoundButton icon="gear" label={say(locale, 'settings')} onPress={() => navigate('Settings')} />
    </View>
  )
}

type TopProps = { world: World; locale: Locale; width: number; height: number; left: number; right: number; insets: EdgeInsets }

/** Upright: one large picture from edge to edge, the shelves starting right under it. */
function TallTop({ world, locale, width, height, left, right, insets }: TopProps) {
  const tall = Math.round(width >= 600 ? Math.min(height * 0.46, width * 0.8) : Math.min(height * 0.56, width * 1.24))
  return (
    <View>
      <Lead world={world} locale={locale} width={width} height={tall} radius={0} pad={left} size={width >= 600 ? 40 : 31} />
      <Brand locale={locale} style={{ position: 'absolute', left, right: right - 10, top: insets.top + 4 }} />
    </View>
  )
}

/** On its side: the large picture next to four others. */
function WideTop({ world, locale, width, height, left, right, insets }: TopProps) {
  const inside = width - left - right, gap = 14, tall = Math.round(Math.min(height * 0.56, inside * 0.42))
  const main = Math.round((inside - gap) * 0.56), small = Math.floor((inside - main - gap * 2) / 2), low = Math.floor((tall - gap) / 2)
  // Not the ones on the shelf right below, and turn by turn from the other shelves.
  const [below, ...more] = shelves.map((shelf) => calm(present(shelf.worlds)))
  const others = more[0]!.flatMap((_, index) => more.flatMap((shelf) => shelf[index] ?? [])).filter((one, index, all) => one.id !== world.id && !below!.includes(one) && all.indexOf(one) === index)
  return (
    <View style={{ paddingLeft: left, paddingRight: right, paddingTop: insets.top + 4 }}>
      <Brand locale={locale} style={{ marginRight: -10, marginBottom: 6 }} />
      <View style={{ flexDirection: 'row', gap }}>
        <Lead world={world} locale={locale} width={main} height={tall} radius={22} pad={26} size={height < 500 ? 25 : 36} />
        <View style={{ width: small * 2 + gap, flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {others.slice(0, 4).map((other) => <Cover key={other.id} world={other} width={small} height={low} wide={small > low * 1.3} size={height < 500 ? 16 : 20} />)}
        </View>
      </View>
    </View>
  )
}

/** A question with one comma turns at the comma, not wherever the line happens to be full. */
function phrased(world: World, locale: Locale) {
  const question = world.question[locale], [first, second, ...rest] = question.split('，'), words = held(question, world.pieces.question, locale)
  return second && !rest.length && first!.length > 3 && second.length > 3 ? words.replace('，', '，\n') : words
}

function Lead({ world, locale, width, height, radius, pad, size }: { world: World; locale: Locale; width: number; height: number; radius: number; pad: number; size: number }) {
  const open = useOpener(), [ref, whereabouts] = useWhereabouts(radius)
  const across = width / height > 1.15, name = world.name[locale], question = world.question[locale]
  return (
    <Touch ref={ref} give={0.985} onPress={() => open(world, whereabouts)} accessibilityLabel={`${name}. ${question}`} style={{ width, height, borderRadius: radius, overflow: 'hidden', backgroundColor: ink.raised }}>
      <Image source={across ? world.cover.wide : world.cover.tall} style={{ width, height }} resizeMode="cover" resizeMethod="scale" fadeDuration={0} onLoadEnd={() => SplashScreen.hide()} />
      {radius === 0 && <View style={[StyleSheet.absoluteFill, { bottom: undefined, height: 130, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(7,9,11,.62), rgba(7,9,11,0))' }]} />}
      {radius > 0 && <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: 'linear-gradient(to right, rgba(7,9,11,.66), rgba(7,9,11,.4) 42%, rgba(7,9,11,0) 78%)' }]} />}
      <View style={[StyleSheet.absoluteFill, styles.leadWords, { padding: pad, paddingBottom: radius ? pad - 2 : 18 }, shade(36, radius ? 0.9 : 1)]}>
        <Text style={[serif(locale, size), { maxWidth: size * 14 }]} textBreakStrategy="balanced" lineBreakStrategyIOS="push-out" numberOfLines={4}>{phrased(world, locale)}</Text>
        <View style={styles.leadFoot}>
          <View style={styles.play}><Text style={[sans(16, ink.onAmber), { fontWeight: '600' }]}>{say(locale, 'play')}</Text></View>
          {name !== question && <Text style={[sans(15, ink.text), { flexShrink: 1 }]} numberOfLines={1}>{name}</Text>}
        </View>
      </View>
    </Touch>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: ink.ground },
  brand: { flexDirection: 'row', alignItems: 'center' },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 14 },
  more: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  rest: { borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: ink.raised },
  everything: { height: 58, marginTop: 30, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: ink.raised },
  leadWords: { justifyContent: 'flex-end' },
  leadFoot: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  play: { height: 48, paddingHorizontal: 26, borderRadius: 24, justifyContent: 'center', backgroundColor: ink.amber },
})
