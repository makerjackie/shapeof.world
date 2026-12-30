import type { ExpoConfig } from 'expo/config'

/**
 * The same identities as the Flutter app this replaces (1.6.1): with any other, people who already have it would
 * get a second app instead of an update. The version code must keep growing; the last Flutter one was 2026091403.
 */
const build = 2026123001
const development = process.env.SOW_DEV === '1'
const ground = '#07090b'

const config: ExpoConfig = {
  name: 'Worldshape',
  slug: 'shape-of-the-world',
  scheme: 'shapeofworld',
  version: '2.0.0',
  orientation: 'default',
  userInterfaceStyle: 'dark',
  backgroundColor: ground,
  icon: './assets/brand/icon.png',
  locales: { 'zh-Hans': './locales/zh-Hans.json', en: './locales/en.json' },
  assetBundlePatterns: ['assets/worlds/*', 'assets/brand/mark.png'],
  updates: { enabled: false },
  ios: {
    bundleIdentifier: 'world.shapeof.shapeOfWorld',
    appleTeamId: 'PCJ84YD7HQ',
    buildNumber: String(build),
    supportsTablet: true,
    associatedDomains: ['applinks:app.shapeof.world'],
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      CFBundleAllowMixedLocalizations: true,
      UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'],
      'UISupportedInterfaceOrientations~ipad': ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'],
    },
    // Settings are kept on the device in UserDefaults; nothing else is touched and nothing is collected.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [],
      NSPrivacyAccessedAPITypes: [{ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] }],
    },
  },
  android: {
    package: 'world.shapeof.shape_of_world',
    versionCode: build,
    adaptiveIcon: { backgroundColor: '#000000', foregroundImage: './assets/brand/icon-front.png', monochromeImage: './assets/brand/icon-one-colour.png' },
    // React Native only hears "back" on Android 13 to 15 while this is off; a world must be able to answer it.
    predictiveBackGestureEnabled: false,
    // The app never goes online, so it does not ask to. Only a development build needs to reach the computer.
    blockedPermissions: [
      ...(development ? [] : ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.ACCESS_WIFI_STATE']),
      'android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    intentFilters: [{
      action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'],
      data: [{ scheme: 'https', host: 'app.shapeof.world', pathPrefix: '/world/' }],
    }],
  },
  plugins: [
    ['expo-font', { fonts: ['SowSerifSC', 'SowSerif', 'SowIcons', 'SowIconsFill'].map((name) => `./assets/fonts/${name}.ttf`) }],
    ['expo-splash-screen', { image: './assets/brand/opening.png', imageWidth: 240, resizeMode: 'contain', backgroundColor: ground }],
    ['expo-build-properties', { android: { minSdkVersion: 24, enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true }, ios: { deploymentTarget: '16.4' } }],
    './plugins/with-world-page.js',
  ],
}

export default config
