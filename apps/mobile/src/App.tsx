import { useEffect } from 'react'
import { Linking } from 'react-native'
import * as SplashScreen from 'expo-splash-screen'
import { DarkTheme, NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { findWorld } from './data/store'
import { About, Credit, Credits, Licences } from './screens/About'
import { All } from './screens/All'
import { Home } from './screens/Home'
import { Settings } from './screens/Settings'
import { useOpener } from './stage/opener'
import { StageHost } from './stage/Stage'
import { ink } from './ui/theme'

export type Pages = { Home: undefined; All: { field?: string; search?: boolean } | undefined; Settings: undefined; About: undefined; Credits: undefined; Credit: { id: string }; Licences: undefined }
declare global {
  namespace ReactNavigation { interface RootParamList extends Pages {} }
}

SplashScreen.setOptions({ fade: true, duration: 260 })
void SplashScreen.preventAutoHideAsync()

const Stack = createNativeStackNavigator<Pages>()
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: ink.amber, background: ink.ground, card: ink.ground, text: ink.text, border: ink.line } }

/** https://app.shapeof.world/world/<id> and shapeofworld://world/<id>, as the Flutter app understood them. */
export function worldIn(address?: string | null) {
  const id = address?.match(/^(?:https:\/\/app\.shapeof\.world|shapeofworld:\/)\/world\/([a-z0-9-]+)\/?(?:[?#].*)?$/u)?.[1]
  return id ? findWorld(id) : undefined
}

function Links() {
  const open = useOpener()
  useEffect(() => {
    const follow = (address?: string | null) => { const world = worldIn(address); if (world) open(world) }
    void Linking.getInitialURL().then(follow)
    const later = Linking.addEventListener('url', ({ url }) => follow(url))
    return () => later.remove()
  }, [open])
  return null
}

export function App() {
  // The first picture normally ends the opening screen; nothing may ever leave it standing.
  useEffect(() => { const timer = setTimeout(() => SplashScreen.hide(), 2500); return () => clearTimeout(timer) }, [])
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={{ backgroundColor: ink.ground }}>
      <StageHost>
        <NavigationContainer theme={theme}>
          <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: ink.ground } }}>
            <Stack.Screen name="Home" component={Home} />
            <Stack.Screen name="All" component={All} />
            <Stack.Screen name="Settings" component={Settings} />
            <Stack.Screen name="About" component={About} />
            <Stack.Screen name="Credits" component={Credits} />
            <Stack.Screen name="Credit" component={Credit} />
            <Stack.Screen name="Licences" component={Licences} />
          </Stack.Navigator>
        </NavigationContainer>
        <Links />
      </StageHost>
    </SafeAreaProvider>
  )
}
