import { useState } from 'react'
import { Image, Linking, Platform, Text, View } from 'react-native'
import { pack, worlds } from '../generated/worlds'
import { notices } from '../generated/notices'
import { useSaved } from '../data/store'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'
import { GrownUp } from './GrownUp'
import { Group, Line, Page } from './Settings'

/** The only doors out of the app are on these two pages, and each one asks for a grown-up first. */
function useDoor() {
  const [address, setAddress] = useState<string | null>(null)
  const door = address && <GrownUp onClose={() => setAddress(null)} onPass={() => { setAddress(null); void Linking.openURL(address).catch(() => {}) }} />
  return [door, setAddress] as const
}

export function About() {
  const { locale } = useSaved(), [door, leave] = useDoor()
  return (
    <>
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
          <Line first away title={say(locale, 'website')} value="shapeof.world" onPress={() => leave('https://shapeof.world/')} />
          <Line away title={say(locale, 'code')} value="AGPL-3.0" onPress={() => leave('https://github.com/makerjackie/shapeof.world')} />
          <Line away title={say(locale, 'privacy')} onPress={() => leave('https://shapeof.world/privacy')} />
        </Group>
        <Text style={[sans(14, ink.faint), { textAlign: 'center' }]}>{say(locale, 'version')} {pack.version} · {pack.commit.slice(0, 8)}</Text>
      </Page>
      {door}
    </>
  )
}

export function Credits() {
  const { locale } = useSaved(), [door, leave] = useDoor()
  return (
    <>
      <Page title={say(locale, 'credits')}>
        {worlds.map((world) => (
          <View key={world.id} style={{ gap: 10 }}>
            <Text accessibilityRole="header" style={serif(locale, 20)}>{world.title[locale]}</Text>
            {world.made[locale] ? <Text style={sans(15)}>{world.made[locale]}</Text> : null}
            <Group>
              {world.credits.map((credit, index) => <Line key={credit.url} first={index === 0} away title={credit[locale]} value={credit.license} onPress={() => leave(credit.url)} />)}
              {world.sources.map((source, index) => <Line key={source.url} first={index === 0 && world.credits.length === 0} away title={source[locale]} onPress={() => leave(source.url)} />)}
            </Group>
          </View>
        ))}
        <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={serif(locale, 20)}>{say(locale, 'licences')}</Text>
          <Text style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12, lineHeight: 19, color: ink.faint }}>{notices}</Text>
        </View>
      </Page>
      {door}
    </>
  )
}
