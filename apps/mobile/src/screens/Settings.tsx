import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { stage } from '../../modules/world-stage'
import { change, useSaved, type Saved } from '../data/store'
import { Icon, PageBar, Touch } from '../ui/parts'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'

export function Page({ title, children }: { title: string; children: ReactNode }) {
  const { locale } = useSaved(), insets = useSafeAreaInsets(), { goBack } = useNavigation()
  return (
    <View style={{ flex: 1, backgroundColor: ink.ground }}>
      <PageBar title={title} locale={locale} back={say(locale, 'back')} onBack={goBack} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 10, paddingBottom: insets.bottom + 36, paddingLeft: insets.left + 20, paddingRight: insets.right + 20, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 620, gap: 26 }}>{children}</View>
      </ScrollView>
    </View>
  )
}

export const Group = ({ children }: { children: ReactNode }) => <View style={styles.group}>{children}</View>

/** Without `onPress` it is something to read, not a way to somewhere. */
export function Line({ title, help, value, first = false, onPress, away = false }: { title: string; help?: string; value?: string; first?: boolean; onPress?: () => void; away?: boolean }) {
  return (
    <Touch onPress={onPress ?? (() => {})} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'} give={0.985} accessibilityLabel={title} style={[styles.line, !first && styles.divided]}>
      <View style={{ flex: 1 }}>
        <Text style={sans(17, ink.text)}>{title}</Text>
        {help ? <Text style={sans(14, ink.faint)}>{help}</Text> : null}
      </View>
      {value ? <Text style={sans(15, ink.faint)}>{value}</Text> : null}
      {onPress && <Icon name={away ? 'out' : 'next'} size={16} color={ink.faint} />}
    </Touch>
  )
}

function Choice({ title, help, on, set, first = false }: { title: string; help?: string; on: boolean; set: (on: boolean) => void; first?: boolean }) {
  return (
    // The whole line answers, not only the small switch at its end.
    <Touch onPress={() => set(!on)} give={0.985} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={title} style={[styles.line, !first && styles.divided]}>
      <View style={{ flex: 1 }}>
        <Text style={sans(17, ink.text)}>{title}</Text>
        {help ? <Text style={sans(14, ink.faint)}>{help}</Text> : null}
      </View>
      <Switch pointerEvents="none" accessible={false} importantForAccessibility="no" value={on} trackColor={{ true: ink.amber, false: '#343a40' }} thumbColor={on ? '#fffaf0' : '#c9ccd0'} ios_backgroundColor="#343a40" />
    </Touch>
  )
}

export function Settings() {
  const { locale, language, sound, haptics, still } = useSaved(), { navigate } = useNavigation()
  const languages: [Saved['language'], string][] = [['system', say(locale, 'system')], ['zh', say(locale, 'chinese')], ['en', say(locale, 'english')]]
  return (
    <Page title={say(locale, 'settings')}>
      <View style={{ gap: 10 }}>
        <Text style={serif(locale, 19)}>{say(locale, 'language')}</Text>
        <View style={styles.pick} accessibilityRole="radiogroup">
          {languages.map(([value, name]) => {
            const chosen = value === language
            return (
              <View key={value} style={{ flex: 1 }}>
                <Touch onPress={() => change.language(value)} accessibilityRole="radio" accessibilityState={{ checked: chosen }} accessibilityLabel={name} style={[styles.option, chosen && { backgroundColor: ink.amber }]}>
                  <Text style={[sans(16, chosen ? ink.onAmber : ink.soft), chosen && { fontWeight: '600' }]}>{name}</Text>
                </Touch>
              </View>
            )
          })}
        </View>
      </View>
      <Group>
        <Choice first title={say(locale, 'sound')} on={sound} set={change.sound} />
        <Choice title={say(locale, 'haptics')} help={say(locale, 'hapticsHelp')} on={haptics} set={(on) => { change.haptics(on); if (on) void stage.haptic('thud', 1) }} />
        <Choice title={say(locale, 'calm')} help={say(locale, 'calmHelp')} on={still} set={change.calm} />
      </Group>
      <Group>
        <Line first title={say(locale, 'about')} onPress={() => navigate('About')} />
        <Line title={say(locale, 'credits')} onPress={() => navigate('Credits')} />
      </Group>
    </Page>
  )
}

const styles = StyleSheet.create({
  group: { borderRadius: 20, backgroundColor: ink.raised, overflow: 'hidden' },
  line: { minHeight: 62, paddingHorizontal: 18, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: ink.raised },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ffffff24' },
  pick: { flexDirection: 'row', padding: 5, borderRadius: 20, backgroundColor: ink.raised },
  option: { height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
})
