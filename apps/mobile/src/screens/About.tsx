import { Image, Platform, Text, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { Pages } from '../App'
import { findWorld, useSaved } from '../data/store'
import { notices } from '../generated/notices'
import { pack, shelves, worlds } from '../generated/worlds'
import { askToLeave } from '../ui/leave'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'
import { Group, Line, Page } from './Settings'

function useDoor() {
  const { locale } = useSaved()
  return (address: string) => askToLeave(address, locale)
}

export function About() {
  const { locale } = useSaved(), leave = useDoor(), { navigate } = useNavigation()
  return (
    <Page title={say(locale, 'about')}>
      <View style={{ alignItems: 'center', gap: 14, paddingVertical: 14 }}>
        <Image source={require('../../assets/brand/mark.png')} style={{ width: 92, height: 92 }} />
        <Text style={serif(locale, 27)}>{say(locale, 'name')}</Text>
        <Text style={[sans(16), { textAlign: 'center', maxWidth: 420 }]}>{say(locale, 'aboutLead')}</Text>
      </View>
      <Group>
        <View style={{ padding: 18, gap: 4 }}>
          <Text style={sans(17, ink.text)}>{say(locale, 'offline')}</Text>
          <Text style={sans(15)}>{say(locale, 'offlineHelp')}</Text>
        </View>
      </Group>
      <Group>
        <Line first away title={say(locale, 'website')} value="shapeof.world" onPress={() => leave(locale === 'zh' ? 'https://shapeof.world/zh' : 'https://shapeof.world/')} />
        <Line away title={say(locale, 'code')} value="AGPL-3.0" onPress={() => leave('https://github.com/makerjackie/shapeof.world')} />
        <Line away title={say(locale, 'privacy')} onPress={() => leave(locale === 'zh' ? 'https://shapeof.world/zh/privacy' : 'https://shapeof.world/privacy')} />
        <Line title={say(locale, 'credits')} onPress={() => navigate('Credits')} />
      </Group>
      <Text style={[sans(14, ink.faint), { textAlign: 'center' }]}>{say(locale, 'version')} {pack.version} · {pack.commit.slice(0, 8)}</Text>
    </Page>
  )
}

/** Every world by subject; each has a page of its own for who made what. */
export function Credits() {
  const { locale } = useSaved(), { navigate } = useNavigation()
  return (
    <Page title={say(locale, 'credits')}>
      <Group><Line first title={say(locale, 'licences')} onPress={() => navigate('Licences')} /></Group>
      {shelves.map((shelf) => (
        <View key={shelf.id} style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={serif(locale, 20)}>{shelf.title[locale]}</Text>
          <Group>{worlds.filter((world) => world.field === shelf.id).map((world, index) => <Line key={world.id} first={index === 0} title={world.name[locale]} onPress={() => navigate('Credit', { id: world.id })} />)}</Group>
        </View>
      ))}
    </Page>
  )
}

export function Credit() {
  const { params } = useRoute<RouteProp<Pages, 'Credit'>>(), { locale } = useSaved(), leave = useDoor()
  const world = findWorld(params.id)
  if (!world) return null
  return (
    <Page title={world.name[locale]}>
      {world.made[locale] ? <Text style={sans(16)}>{world.made[locale]}</Text> : null}
      {world.credits.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={serif(locale, 20)}>{say(locale, 'materials')}</Text>
          <Group>{world.credits.map((credit, index) => <Line key={index} first={index === 0} away title={credit[locale]} help={credit.license === 'Public domain' ? say(locale, 'publicDomain') : credit.license === 'AI' ? say(locale, 'madeWithAi') : credit.license} onPress={credit.url ? () => leave(credit.url!) : undefined} />)}</Group>
        </View>
      )}
      {world.sources.length > 0 && (
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={serif(locale, 20)}>{say(locale, 'facts')}</Text>
          <Group>{world.sources.map((source, index) => <Line key={index} first={index === 0} away title={source[locale]} onPress={() => leave(source.url)} />)}</Group>
        </View>
      )}
    </Page>
  )
}

export function Licences() {
  const { locale } = useSaved()
  return (
    <Page title={say(locale, 'licences')}>
      <Text style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12, lineHeight: 19, color: ink.faint }}>{notices}</Text>
    </Page>
  )
}
