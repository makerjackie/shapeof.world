import { useMemo, useRef, useState } from 'react'
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Pages } from '../App'
import { find } from '../data/search'
import { present, useSaved } from '../data/store'
import { shelves, wall, worlds } from '../generated/worlds'
import { Cover } from '../ui/Cover'
import { Icon, RoundButton, Touch } from '../ui/parts'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'

const GAP = 10

/** Every world: a wall of covers, one subject of it, or whatever answers to the words typed at the top. */
export function All() {
  const { params } = useRoute<RouteProp<Pages, 'All'>>(), { goBack } = useNavigation()
  const { locale } = useSaved(), insets = useSafeAreaInsets(), { width, height } = useWindowDimensions()
  const [field, setField] = useState(params?.field), [typed, type] = useState('')
  const list = useRef<FlatList>(null)
  const edge = width >= 600 ? 24 : 14, inside = width - insets.left - insets.right - edge * 2
  // Three tall covers side by side on a phone; wide ones where the screen is low.
  const wide = width > height && height < 500, columns = wide ? 4 : Math.max(3, Math.round(inside / 190))
  const cover = Math.floor((inside - GAP * (columns - 1)) / columns)
  const found = useMemo(() => find(present(shelves.find((shelf) => shelf.id === field)?.worlds ?? wall), typed), [field, typed])
  const top = () => list.current?.scrollToOffset({ offset: 0, animated: false })
  const choose = (id?: string) => { setField(id); top() }

  return (
    <View style={{ flex: 1, backgroundColor: ink.ground }}>
      <View style={{ paddingTop: insets.top + 6, paddingLeft: insets.left + 6, paddingRight: insets.right + edge, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <RoundButton icon="back" label={say(locale, 'back')} onPress={goBack} />
        <View style={styles.field}>
          <Icon name="search" size={18} color={ink.faint} />
          <TextInput
            value={typed} onChangeText={(text) => { type(text); top() }} autoFocus={params?.search === true} placeholder={say(locale, 'searchAll').replace('{n}', String(worlds.length))}
            placeholderTextColor={ink.faint} selectionColor={ink.amber} cursorColor={ink.amber} style={[sans(16, ink.text), styles.input]} maxLength={40}
            autoCorrect={false} autoCapitalize="none" returnKeyType="search" accessibilityLabel={say(locale, 'search')}
          />
          {typed ? <Touch onPress={() => type('')} hitSlop={12} accessibilityLabel={say(locale, 'clear')} style={styles.clear}><Icon name="close" size={14} color={ink.soft} /></Touch> : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingLeft: insets.left + edge, paddingRight: insets.right + edge, paddingVertical: 8, gap: 8 }}>
        {[{ id: undefined, title: { zh: say('zh', 'all'), en: say('en', 'all') } }, ...shelves].map(({ id, title }) => (
          <Touch key={title.en} onPress={() => choose(id)} hitSlop={4} accessibilityState={{ selected: id === field }} style={[styles.chip, id === field && { backgroundColor: ink.amber }]}>
            <Text style={[sans(15, id === field ? ink.onAmber : ink.soft), id === field && { fontWeight: '600' }]}>{title[locale]}</Text>
          </Touch>
        ))}
      </ScrollView>
      <FlatList
        ref={list} key={columns} data={found} numColumns={columns} keyExtractor={(world) => world.id}
        renderItem={({ item }) => <Cover world={item} width={cover} height={Math.round(wide ? cover * 0.64 : cover * 4 / 3)} wide={wide} size={cover < 130 ? 16 : 18} />}
        columnWrapperStyle={{ gap: GAP }} contentContainerStyle={{ gap: GAP, paddingTop: 6, paddingBottom: insets.bottom + 30, paddingLeft: insets.left + edge, paddingRight: insets.right + edge }}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={Math.ceil(12 / columns) + 1} maxToRenderPerBatch={3} windowSize={5}
        ListEmptyComponent={
          <View style={styles.none}>
            <Text style={[serif(locale, 21), { textAlign: 'center' }]}>{say(locale, 'nothing')}</Text>
            {field ? <Touch onPress={() => choose()} style={styles.wider}><Text style={sans(16, ink.text)}>{say(locale, 'searchWider')}</Text></Touch> : null}
          </View>}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  field: { flex: 1, height: 46, borderRadius: 23, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ink.raised },
  input: { flex: 1, height: 46, padding: 0, lineHeight: undefined, textAlignVertical: 'center' },
  clear: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff14' },
  chip: { height: 38, paddingHorizontal: 15, borderRadius: 19, justifyContent: 'center', backgroundColor: ink.raised },
  none: { alignItems: 'center', gap: 18, paddingTop: 70, paddingHorizontal: 20 },
  wider: { height: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: 'center', backgroundColor: ink.raised },
})
