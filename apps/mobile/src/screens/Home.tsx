import { Fragment, memo } from 'react'
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import * as SplashScreen from 'expo-splash-screen'
import { useNavigation } from '@react-navigation/native'
import { useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context'
import { present, useSaved } from '../data/store'
import type { Locale, World } from '../data/types'
import { shelves, worlds } from '../generated/worlds'
import { useOpener } from '../stage/opener'
import { Cover, shade, useWhereabouts } from '../ui/Cover'
import { RoundButton, Touch } from '../ui/parts'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'

/** A different world leads every day, and one nobody has tried yet comes first. */
const day = Math.floor(Date.now() / 86_400_000)
let leading: World | undefined
function lead(played: string[]): World {
  if (!leading) {
    const fresh = worlds.filter((world) => !played.includes(world.id)), pool = fresh.length ? fresh : worlds
    leading = pool[day % pool.length]!
  }
  return leading
}

const GAP = 12

export function Home() {
  const { locale, played, favourites } = useSaved(), insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const first = lead(played), wide = width > height
  const edge = Math.max(18, Math.min(40, width * 0.035)), left = insets.left + edge, right = insets.right + edge
  const loved = present(favourites), again = present(played)
  // Upright, tall covers: two and a half on a phone, four on a tablet. On its side there is width to spare, so four wide ones fill it.
  const inside = width - left - right, four = (inside - 3 * GAP) / 4
  const card = wide ? { width: four, height: four * 0.64, wide } : { width: width >= 600 ? four : width * 0.345, height: (width >= 600 ? four : width * 0.345) * 4 / 3, wide }
  const small = { width: card.width * (wide ? 0.72 : 1.12), height: card.width * (wide ? 0.45 : 0.72), wide: true }
  const down = useSharedValue(0), scrolled = useAnimatedScrollHandler((event) => down.set(event.contentOffset.y))
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(down.get(), [0, 60], [0, 1], 'clamp') }))
  /** A short shelf fills the width with larger covers instead of leaving a hole. */
  const filled = (count: number): Card => {
    const each = (inside - (count - 1) * GAP) / count
    if (each <= card.width) return card
    const tall = Math.min(each * (wide ? 0.64 : 4 / 3), card.height * 1.45)
    return { width: each, height: tall, wide: each / tall > 1.15 }
  }

  return (
    <View style={styles.page}>
      <Animated.ScrollView onScroll={scrolled} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: insets.bottom + 34 }} showsVerticalScrollIndicator={false}>
        {wide
          ? <WideTop world={first} locale={locale} width={width} height={height} left={left} right={right} insets={insets} />
          : <TallTop world={first} locale={locale} width={width} height={height} left={left} right={right} insets={insets} />}
        {shelves.map((shelf, index) => (
          <Fragment key={shelf.id}>
            <Row title={shelf.title[locale]} worlds={present(shelf.worlds)} card={filled(shelf.worlds.length)} {...{ locale, left, right }} />
            {/* After the first shelf: the first screen is for what there is, not for what has been. One lonely cover looks empty; two begin a row. */}
            {index === 0 && again.length > 1 && <Row title={say(locale, 'recent')} worlds={again} {...{ locale, left, right }} card={small} />}
            {index === 0 && loved.length > 0 && <Row title={say(locale, 'favourites')} worlds={loved} {...{ locale, card, left, right }} />}
          </Fragment>
        ))}
      </Animated.ScrollView>
      {/* The clock stays readable when covers and titles pass under it. */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, veil, { bottom: undefined, height: insets.top + 16, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(7,9,11,.9), rgba(7,9,11,.7) 60%, rgba(7,9,11,0))' }]} />
    </View>
  )
}

type Card = { width: number; height: number; wide: boolean }
const Row = memo(function Row({ title, worlds: list, locale, card, left, right }: { title: string; worlds: World[]; locale: Locale; card: Card; left: number; right: number }) {
  return (
    <View style={{ marginTop: 26 }}>
      <Text accessibilityRole="header" style={[serif(locale, 21), { marginLeft: left, marginBottom: 12 }]}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingLeft: left, paddingRight: right, gap: GAP }}>
        {list.map((world) => <Cover key={world.id} world={world} width={Math.floor(card.width)} height={Math.round(card.height)} wide={card.wide} size={card.width < 180 ? (card.wide ? 16 : 18) : 20} />)}
      </ScrollView>
    </View>
  )
}, (before, after) => before.title === after.title && before.card.width === after.card.width && before.card.wide === after.card.wide && before.left === after.left && before.right === after.right && before.worlds.map((world) => world.id).join() === after.worlds.map((world) => world.id).join())

function Brand({ locale, style }: { locale: Locale; style: object }) {
  const { navigate } = useNavigation()
  return (
    <View style={[styles.brand, style]}>
      <Image source={require('../../assets/brand/mark.png')} style={{ width: 32, height: 32 }} fadeDuration={0} />
      <Text accessibilityRole="header" style={[serif(locale, 18), { flex: 1 }]}>{say(locale, 'name')}</Text>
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

/** On its side: the large picture and four more next to it. */
function WideTop({ world, locale, width, height, left, right, insets }: TopProps) {
  const inside = width - left - right, gap = 14, tall = Math.round(Math.min(height * 0.56, inside * 0.42))
  const main = Math.round((inside - gap) * 0.56), small = Math.floor((inside - main - gap * 2) / 2), low = Math.floor((tall - gap) / 2)
  // Not the ones on the shelf right below, and turn by turn from the other shelves.
  const [below, ...more] = shelves.map((shelf) => shelf.worlds)
  const others = more[0]!.flatMap((_, index) => more.flatMap((shelf) => shelf[index] ?? [])).filter((id, index, all) => id !== world.id && !below!.includes(id) && all.indexOf(id) === index)
  const four = present(others.slice(0, 4))
  return (
    <View style={{ paddingLeft: left, paddingRight: right, paddingTop: insets.top + 4 }}>
      <Brand locale={locale} style={{ marginRight: -10, marginBottom: 6 }} />
      <View style={{ flexDirection: 'row', gap }}>
        <Lead world={world} locale={locale} width={main} height={tall} radius={22} pad={26} size={height < 500 ? 25 : 36} />
        <View style={{ width: small * 2 + gap, flexDirection: 'row', flexWrap: 'wrap', gap }}>
          {four.map((other) => <Cover key={other.id} world={other} width={small} height={low} wide={small > low * 1.3} size={height < 500 ? 16 : 20} />)}
        </View>
      </View>
    </View>
  )
}

/** A question with one comma turns at the comma, not wherever the line happens to be full. */
function phrased(question: string) {
  const [first, second, ...rest] = question.split('，')
  return second && !rest.length && first!.length > 3 && second.length > 3 ? `${first}，\n${second}` : question
}

function Lead({ world, locale, width, height, radius, pad, size }: { world: World; locale: Locale; width: number; height: number; radius: number; pad: number; size: number }) {
  const open = useOpener(), [ref, whereabouts] = useWhereabouts(radius)
  const across = width / height > 1.15
  return (
    <Touch ref={ref} give={0.985} onPress={() => open(world, whereabouts)} accessibilityLabel={`${world.title[locale]}. ${world.question[locale]}`} style={{ width, height, borderRadius: radius, overflow: 'hidden', backgroundColor: ink.raised }}>
      <Image source={across ? world.cover.wide : world.cover.tall} style={{ width, height }} resizeMode="cover" resizeMethod="scale" fadeDuration={0} onLoadEnd={() => SplashScreen.hide()} />
      {radius === 0 && <View style={[StyleSheet.absoluteFill, { bottom: undefined, height: 130, experimental_backgroundImage: 'linear-gradient(to bottom, rgba(7,9,11,.62), rgba(7,9,11,0))' }]} />}
      {radius > 0 && <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: 'linear-gradient(to right, rgba(7,9,11,.66), rgba(7,9,11,.4) 42%, rgba(7,9,11,0) 78%)' }]} />}
      <View style={[StyleSheet.absoluteFill, styles.leadWords, { padding: pad, paddingBottom: radius ? pad - 2 : 18 }, shade(36, radius ? 0.9 : 1)]}>
        <Text style={[serif(locale, size), { maxWidth: size * 14 }]} textBreakStrategy="balanced" lineBreakStrategyIOS="push-out" numberOfLines={4}>{phrased(world.question[locale])}</Text>
        <View style={styles.leadFoot}>
          <View style={styles.play}><Text style={[sans(16, ink.onAmber), { fontWeight: '600' }]}>{say(locale, 'play')}</Text></View>
          <Text style={[sans(15, ink.text), { flexShrink: 1 }]} numberOfLines={1}>{world.title[locale]}</Text>
        </View>
      </View>
    </Touch>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: ink.ground },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  leadWords: { justifyContent: 'flex-end' },
  leadFoot: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  play: { height: 48, paddingHorizontal: 26, borderRadius: 24, justifyContent: 'center', backgroundColor: ink.amber },
})
