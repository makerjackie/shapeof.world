import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BackHandler, Image, Platform, Share, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, FadeIn, FadeOut, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context'
import { stage, StageView, type StageHandle } from '../../modules/world-stage'
import { change, findWorld, saved, useSaved } from '../data/store'
import type { World } from '../data/types'
import { pack, wall } from '../generated/worlds'
import { askToLeave } from '../ui/leave'
import { RoundButton, Touch } from '../ui/parts'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'
import { OpenerContext, type Box, type OpenWorld, type Whereabouts } from './opener'

const device = stage.device()
/** The page is built for this Chromium and later (src/app-runtime/vite.config.mjs). */
const OLDEST_ENGINE = 107
/** Nothing on the screen by then means it will not come. */
const PATIENCE = 20_000
/** The large picture may come this much later than the small one before the way in starts without it. */
const TOGETHER = 220
/** A "back" this soon after play is more likely a finger that slid off the edge than a wish to leave. */
const PLAYING = 900

type Trouble = 'failed' | 'outdated'
type Showing = { world: World; from: Box | null; visit: number }
type Message = { version: number; type: string; payload?: { worldId?: string; ms?: number; message?: string; url?: string } }

const smooth = Easing.bezier(0.22, 0.8, 0.24, 1)

/** The next one along the wall that has not been opened lately. The page shows only its picture, so never one that looks like a real body. */
function following(id: string): string | undefined {
  const at = wall.indexOf(id), rest = [...wall.slice(at + 1), ...wall.slice(0, at)].filter((other) => !findWorld(other)?.graphic), { played } = saved()
  return rest.find((other) => !played.includes(other)) ?? rest[0]
}

/** The website's address, so it also opens for people without the app. */
function share(world: World) {
  const { locale } = saved(), url = `https://shapeof.world/${locale === 'zh' ? 'zh/' : ''}${world.id}`, name = world.name[locale]
  void Share.share(Platform.OS === 'ios' ? { message: name, url } : { message: `${name}\n${url}` }, { dialogTitle: name, subject: name }).catch(() => {})
}

/** A slow start must not look like a stuck one. It keeps moving while the page is busy, because it is not part of it. */
function Working() {
  const run = useSharedValue(0)
  useEffect(() => run.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.bezier(0.5, 0.1, 0.4, 0.9) }), -1)), [run])
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: (run.get() * 2 - 1) * 88 }] }))
  return <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut.duration(200)} pointerEvents="none" style={styles.working}><Animated.View style={[styles.workingBar, moving]} /></Animated.View>
}

/**
 * Holds the one page the worlds are shown in, under everything else, and the way in and out of it.
 *
 *   way in    the cover grows from its place on the shelf to the full screen; the page puts the very same picture up
 *             underneath, then the cover steps aside and the website's own opening takes over. Nothing ever flashes.
 *   way out   the cover comes back, shrinks onto the shelf, and the page starts afresh for the next world.
 */
export function StageHost({ children }: { children: ReactNode }) {
  const { locale, sound, still } = useSaved(), insets = useSafeAreaInsets(), { width, height } = useWindowDimensions()
  const [showing, setShowing] = useState<Showing | null>(null)
  const [covered, setCovered] = useState(false), [trouble, setTrouble] = useState<Trouble | null>(null), [hint, setHint] = useState(false), [working, setWorking] = useState(false)
  const page = useRef<StageHandle>(null), whereabouts = useRef<Whereabouts | undefined>(undefined), setOff = useRef<{ small: boolean; large: boolean; go: () => void } | undefined>(undefined)
  // What has happened so far on this visit. Read by callbacks that must not wait for a render.
  const visit = useRef({ id: 0, world: null as World | null, pageReady: false, asked: false, grown: false, painted: false, ready: false, late: false, leaving: false })
  const grow = useSharedValue(0), cover = useSharedValue(0), controls = useSharedValue(0), sharp = useSharedValue(0)
  const box = useSharedValue<Box>({ x: 0, y: 0, width: 1, height: 1, radius: 0 })

  const send = useCallback((type: string, payload: object = {}) => void page.current?.send(JSON.stringify({ version: pack.bridgeVersion, type, payload })).catch(() => {}), [])
  const frame = useMemo(() => ({ top: insets.top, left: insets.left, right: insets.right }), [insets.top, insets.left, insets.right])
  const latest = useRef({ frame })
  latest.current = { frame }

  /** Asks the page for the world as soon as both are there. */
  const ask = useCallback(() => {
    const now = visit.current
    if (!now.world || !now.pageReady || now.asked || now.leaving) return
    now.asked = true
    const { locale, sound, still } = saved()
    send('open', { worldId: now.world.id, next: following(now.world.id), locale, muted: !sound, reducedMotion: still, tier: device.tier, insets: latest.current.frame })
  }, [send])

  /** The cover steps aside once it fills the screen and the same picture stands under it. */
  const uncover = useCallback(() => {
    const now = visit.current
    if (!now.grown || !now.painted || now.leaving) return
    cover.set(withTiming(0, { duration: 160 }))
  }, [cover])

  const start = useCallback((world: World, from: Box | null, next = false) => {
    const now = visit.current, id = now.id + 1
    visit.current = { id, world, pageReady: next ? false : now.pageReady, asked: false, grown: false, painted: false, ready: false, late: false, leaving: false }
    stage.note(`open ${world.id}`)
    setTrouble(null)
    setShowing({ world, from, visit: id })
    void stage.setImmersive(true)
    const grown = () => {
      if (visit.current.id !== id) return
      visit.current.grown = true
      setCovered(true)
      controls.set(withTiming(1, { duration: 320 }))
      setTimeout(() => { if (visit.current.id === id && !visit.current.ready && !visit.current.leaving) setWorking(true) }, 700)
      if (next) { visit.current.pageReady = false; void page.current?.reload() }
      uncover()
    }
    const calm = saved().still
    if (from) box.set(from)
    grow.set(from && !calm ? 0 : 1)
    cover.set(0)
    sharp.set(0)
    // Set off by its pictures, so there is never an empty frame to look at.
    setOff.current = { small: false, large: false, go: () => {
      setOff.current = undefined
      if (visit.current.id !== id) return
      if (from && !calm) {
        cover.set(1)
        grow.set(withTiming(1, { duration: 460, easing: smooth }, (done) => { if (done) scheduleOnRN(grown) }))
      } else cover.set(withTiming(1, { duration: calm ? 160 : 260 }, (done) => { if (done) scheduleOnRN(grown) }))
    } }
    if (device.engine && device.engine < OLDEST_ENGINE) setTrouble('outdated')
    else ask()
  }, [ask, uncover, box, grow, cover, sharp, controls])

  /** Both pictures are wanted before the cover moves: changing one for the other halfway shows the thing double. */
  const pictured = useCallback((which: 'small' | 'large') => {
    const waiting = setOff.current
    if (which === 'large') sharp.set(waiting ? 1 : withTiming(1, { duration: 200 }))
    if (!waiting) return
    waiting[which] = true
    if (waiting.small && waiting.large) waiting.go()
    else if (waiting.small) setTimeout(() => { if (setOff.current === waiting) waiting.go() }, TOGETHER)
  }, [sharp])

  const opener = useCallback<OpenWorld>((world, find) => {
    if (visit.current.world) return
    // Taken at once, so a second finger cannot open a second world.
    visit.current.world = world
    whereabouts.current = find
    void (find?.() ?? Promise.resolve(null)).then((from) => start(world, from))
  }, [start])

  const gone = useCallback((id: number) => {
    if (visit.current.id !== id) return
    visit.current = { ...visit.current, world: null, pageReady: false, leaving: false }
    setShowing(null)
    stage.note('closed')
    void page.current?.reload()
  }, [])

  const leave = useCallback(async () => {
    const now = visit.current
    if (!now.world || now.leaving) return
    now.leaving = true
    send('pause')
    setHint(false)
    setWorking(false)
    controls.set(withTiming(0, { duration: 120 }))
    const calm = saved().still, id = now.id
    cover.set(withTiming(1, { duration: 150 }, (done) => { if (done) scheduleOnRN(back) }))
    async function back() {
      setTrouble(null)
      setCovered(false)
      void stage.setImmersive(false)
      const to = calm ? null : await whereabouts.current?.()
      if (to) {
        box.set(to)
        grow.set(withTiming(0, { duration: 400, easing: smooth }, (done) => { if (done) scheduleOnRN(gone, id) }))
      } else cover.set(withTiming(0, { duration: 220 }, (done) => { if (done) scheduleOnRN(gone, id) }))
    }
  }, [send, gone, controls, cover, grow, box])

  const again = useCallback(() => {
    const now = visit.current
    if (!now.world) return
    visit.current = { ...now, asked: false, pageReady: false, painted: false, ready: false, late: false }
    setTrouble(null)
    setWorking(true)
    void page.current?.reload()
  }, [])

  const receive = useCallback((json: string) => {
    let message: Message
    try { message = JSON.parse(json) as Message } catch { return }
    if (message.version !== pack.bridgeVersion) return
    const now = visit.current, about = message.payload?.worldId
    if (message.type === 'runtimeReady') { now.pageReady = true; ask(); return }
    if (!now.world || now.leaving) return
    if (message.type === 'openLink') { if (message.payload?.url) askToLeave(message.payload.url, saved().locale); return }
    if (message.type === 'openWorld') {
      const next = findWorld(about ?? '')
      if (next && next.id !== now.world.id) { whereabouts.current = undefined; controls.set(0); start(next, null, true) }
      return
    }
    if (about === undefined || about !== now.world.id) return
    // It was only slow, and is there after all.
    if (now.late && (message.type === 'poster' || message.type === 'ready')) { now.late = false; setTrouble(null) }
    if (message.type === 'poster') { stage.note(`poster ${about} ${message.payload?.ms}`); now.painted = true; uncover() }
    else if (message.type === 'ready') { stage.note(`ready ${about} ${message.payload?.ms}`); change.played(about); now.ready = true; setWorking(false) }
    else if (message.type === 'error') { now.late = false; stage.note(`error ${about} ${message.payload?.message}`); setTrouble('failed'); setWorking(false) }
  }, [ask, start, uncover, controls])

  // The page may have been lost while a world was open: put the cover back and open it again.
  const lost = useCallback(() => {
    const now = visit.current
    visit.current = { ...now, pageReady: false, asked: false, painted: false }
    if (now.world && !now.leaving) cover.set(1)
  }, [cover])

  useEffect(() => {
    if (!showing || trouble) return
    const id = showing.visit, timer = setTimeout(() => { if (visit.current.id === id && !visit.current.painted) { visit.current.late = true; setTrouble('failed') } }, PATIENCE)
    return () => clearTimeout(timer)
  }, [showing, trouble])

  useEffect(() => send('settings', { locale, muted: !sound, reducedMotion: still, insets: frame }), [send, locale, sound, still, frame])

  useEffect(() => {
    if (!showing) return
    let hide: ReturnType<typeof setTimeout> | undefined, warned = 0
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      const since = stage.sinceTouch()
      if (since >= 0 && since < PLAYING && Date.now() - warned > 2500) {
        warned = Date.now()
        setHint(true)
        hide = setTimeout(() => setHint(false), 2200)
      } else void leave()
      return true
    })
    return () => { back.remove(); clearTimeout(hide); setHint(false) }
  }, [showing, leave])

  const coverStyle = useAnimatedStyle(() => {
    const at = box.get(), t = grow.get(), mix = (from: number, to: number) => from + (to - from) * t
    return { opacity: cover.get(), left: mix(at.x, 0), top: mix(at.y, 0), width: mix(at.width, width), height: mix(at.height, height), borderRadius: at.radius * (1 - t) }
  })
  // The system bars leave while a world is open. The shelf behind the growing cover must not move up with them.
  const upright = height > width, shelf = useRef({ insets, upright })
  if (!showing || shelf.current.upright !== upright) shelf.current = { insets, upright }
  // On the shelf it is the shelf's own picture, and the opening picture well before it fills the screen. The same on the way back.
  const cutStyle = useAnimatedStyle(() => ({ opacity: 1 - sharp.get() * interpolate(grow.get(), [0.04, 0.5], [0, 1], 'clamp') }))
  const controlsStyle = useAnimatedStyle(() => ({ opacity: controls.get() }))
  const world = showing?.world
  // The same rule as the page's own <picture>: src/components/experiences/ExperienceOpeningPoster.tsx.
  const poster = world && `${stage.files}${width <= 720 ? world.poster.tall : world.poster.wide}`

  return (
    <OpenerContext value={opener}>
      <View style={styles.fill}>
        <StatusBar barStyle="light-content" {...(Platform.OS === 'ios' ? { hidden: showing !== null, animated: true } : {})} />
        <View style={StyleSheet.absoluteFill} importantForAccessibility={covered ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!covered}>
          <StageView ref={page} style={styles.fill} onMessage={(event) => receive(event.nativeEvent.json)} onGone={lost} />
        </View>
        <View style={[StyleSheet.absoluteFill, covered && styles.away]} pointerEvents={showing ? 'none' : 'auto'} importantForAccessibility={showing ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={showing !== null}>
          <SafeAreaInsetsContext value={shelf.current.insets}>{children}</SafeAreaInsetsContext>
        </View>
        {world && (
          <Animated.View key={showing.visit} style={[styles.cover, coverStyle]} pointerEvents="none">
            <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} onLoad={() => pictured('large')} />
            <Animated.Image source={(showing.from ? showing.from.width / showing.from.height : width / height) > 1.15 ? world.cover.wide : world.cover.tall} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }, cutStyle]} resizeMode="cover" resizeMethod="scale" fadeDuration={0} onLoadEnd={() => pictured('small')} />
          </Animated.View>
        )}
        {world && trouble && (
          <View style={[StyleSheet.absoluteFill, styles.trouble]}>
            <Text style={[serif(locale, 25), { textAlign: 'center' }]}>{say(locale, trouble)}</Text>
            {trouble === 'outdated' && <Text style={[sans(16), { textAlign: 'center', maxWidth: 380 }]}>{say(locale, 'outdatedHelp')}</Text>}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
              <Touch onPress={() => void leave()} style={[styles.answer, { backgroundColor: '#ffffff1c' }]}><Text style={sans(16, ink.text)}>{say(locale, 'leave')}</Text></Touch>
              {trouble === 'failed' && <Touch onPress={again} style={[styles.answer, { backgroundColor: ink.amber }]}><Text style={[sans(16, ink.onAmber), { fontWeight: '600' }]}>{say(locale, 'again')}</Text></Touch>}
            </View>
          </View>
        )}
        {world && working && !trouble && <Working />}
        {world && !trouble && (
          <Animated.View style={[{ position: 'absolute', top: insets.top + 8, left: insets.left + 10 }, controlsStyle]}>
            <RoundButton clear icon="back" label={say(locale, 'leave')} onPress={() => void leave()} />
          </Animated.View>
        )}
        {world && !trouble && (
          <Animated.View style={[{ position: 'absolute', top: insets.top + 8, right: insets.right + 10 }, controlsStyle]}>
            <RoundButton clear icon={Platform.OS === 'ios' ? 'shareApple' : 'share'} label={say(locale, 'share')} onPress={() => share(world)} />
          </Animated.View>
        )}
        {hint && <View pointerEvents="none" style={[styles.hint, { bottom: insets.bottom + 96 }]}><Text accessibilityLiveRegion="polite" style={[sans(15, ink.text), styles.hintText]}>{say(locale, 'swipeAgain')}</Text></View>}
      </View>
    </OpenerContext>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: ink.ground },
  away: { opacity: 0 },
  cover: { position: 'absolute', overflow: 'hidden', backgroundColor: ink.ground },
  trouble: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 28, backgroundColor: '#07090be0' },
  answer: { height: 50, paddingHorizontal: 24, borderRadius: 25, justifyContent: 'center' },
  working: { position: 'absolute', alignSelf: 'center', bottom: '14%', width: 88, height: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: '#ffffff33' },
  workingBar: { width: 88, height: 3, borderRadius: 2, backgroundColor: ink.amber },
  hint: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  hintText: { overflow: 'hidden', paddingHorizontal: 20, paddingVertical: 11, borderRadius: 22, backgroundColor: '#14181df0' },
})
