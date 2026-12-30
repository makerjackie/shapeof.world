import { Alert, Linking } from 'react-native'
import type { Locale } from '../data/types'
import { say } from '../words'

/** The only way out of the app: it asks once, names the site, and opens the browser. */
export function askToLeave(address: string, locale: Locale) {
  Alert.alert(say(locale, 'leaveApp'), address.replace(/^https?:\/\/(?:www\.)?([^/?#]+).*$/u, '$1'), [
    { text: say(locale, 'cancel'), style: 'cancel' },
    { text: say(locale, 'open'), onPress: () => void Linking.openURL(address).catch(() => {}) },
  ], { cancelable: true })
}
