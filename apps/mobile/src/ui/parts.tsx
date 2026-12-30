import type { ComponentRef, ReactNode, Ref } from 'react'
import { Pressable, Text, View, type AccessibilityProps, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fonts, icons } from '../generated/type'
import type { Locale } from '../data/types'
import { ink, serif } from './theme'

export function Icon({ name, size = 22, color = ink.text, solid = false, lifted = false }: { name: keyof typeof icons; size?: number; color?: string; solid?: boolean; /** Stands on a picture, light or dark. */ lifted?: boolean }) {
  return <Text allowFontScaling={false} style={{ fontFamily: solid ? fonts.solid : fonts.line, fontSize: size, lineHeight: size, width: size, color, textAlign: 'center', includeFontPadding: false, ...(lifted && { textShadowColor: '#000000a0', textShadowRadius: 7 }) }} importantForAccessibility="no" accessible={false}>{icons[name]}</Text>
}

type TouchProps = AccessibilityProps & { onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode; ref?: Ref<ComponentRef<typeof View>>; give?: number; hitSlop?: number }

/** Anything pressable: it gives a little under the finger and springs back. */
export function Touch({ onPress, style, children, ref, give = 0.965, ...rest }: TouchProps) {
  const scale = useSharedValue(1)
  const moving = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }))
  return (
    <Pressable
      ref={ref} accessibilityRole="button" onPress={onPress}
      onPressIn={() => scale.set(withTiming(give, { duration: 90 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 16, stiffness: 320 }))}
      {...rest}
    >
      <Animated.View style={[style, moving]}>{children}</Animated.View>
    </Pressable>
  )
}

export function RoundButton({ icon, label, onPress, clear = false }: { icon: keyof typeof icons; label: string; onPress: () => void; clear?: boolean }) {
  return (
    <Touch onPress={onPress} accessibilityLabel={label} hitSlop={8} give={0.9}
      style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: clear ? '#07090b80' : 'transparent', borderWidth: clear ? 1 : 0, borderColor: '#ffffff1f' }}>
      <Icon name={icon} size={21} />
    </Touch>
  )
}

/** The bar of a plain page: the way back and its name. */
export function PageBar({ title, locale, back, onBack }: { title: string; locale: Locale; back: string; onBack: () => void }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={{ paddingTop: insets.top + 6, paddingLeft: insets.left + 10, paddingRight: insets.right + 16, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ink.ground }}>
      <RoundButton icon="back" label={back} onPress={onBack} />
      <Text accessibilityRole="header" style={serif(locale, 22)}>{title}</Text>
    </View>
  )
}
