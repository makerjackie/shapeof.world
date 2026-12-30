import { useEffect, useState } from 'react'
import { Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { useSaved } from '../data/store'
import { Icon, Touch } from '../ui/parts'
import { ink, sans, serif } from '../ui/theme'
import { say } from '../words'

const pick = () => 4 + Math.floor(Math.random() * 6)
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'close', '0', 'erase'] as const

/** A times-table question a small child cannot answer, asked again after every wrong try. */
export function GrownUp({ onPass, onClose }: { onPass: () => void; onClose: () => void }) {
  const { locale } = useSaved(), low = useWindowDimensions().height < 470
  const [[a, b], ask] = useState<[number, number]>(() => [pick(), pick()]), [typed, type] = useState('')
  const answer = String(a * b)
  useEffect(() => {
    if (typed.length < answer.length) return
    if (typed === answer) return onPass()
    const again = setTimeout(() => { ask([pick(), pick()]); type('') }, 450)
    return () => clearTimeout(again)
  }, [typed, answer, onPass])
  const wrong = typed.length >= answer.length && typed !== answer
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View style={styles.back}>
        <View style={[styles.card, low && styles.across]} accessibilityViewIsModal>
          <View style={[styles.words, low && { flex: 1 }]}>
            <Text style={serif(locale, 22)}>{say(locale, 'grownUp')}</Text>
            <Text style={[sans(15), { textAlign: 'center' }]}>{say(locale, 'grownUpHelp')}</Text>
            <Text style={[sans(30, wrong ? '#ff9d8a' : ink.text), { marginVertical: 8, fontVariant: ['tabular-nums'] }]}>{a} × {b} = {typed || '?'}</Text>
          </View>
          <View style={styles.pad}>
            {keys.map((key) => (
              <Touch key={key} accessibilityLabel={key === 'close' ? say(locale, 'close') : key === 'erase' ? say(locale, 'erase') : key} style={[styles.key, key === 'close' || key === 'erase' ? null : { backgroundColor: '#ffffff12' }]}
                onPress={() => (key === 'close' ? onClose() : wrong ? undefined : key === 'erase' ? type(typed.slice(0, -1)) : type(typed + key))}>
                {key === 'close' || key === 'erase' ? <Icon name={key} size={20} color={ink.soft} /> : <Text style={sans(22, ink.text)}>{key}</Text>}
              </Touch>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  back: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: '#000000b8' },
  card: { width: 316, padding: 22, borderRadius: 26, alignItems: 'center', backgroundColor: '#171c21' },
  across: { width: 560, flexDirection: 'row', gap: 22 },
  words: { alignItems: 'center', gap: 4 },
  pad: { width: 252, flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  key: { width: 78, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
})
