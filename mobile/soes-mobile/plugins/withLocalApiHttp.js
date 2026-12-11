const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins')

// Internal APKs connect to the configured LAN backend over HTTP. HTTPS builds
// retain Android's default network policy.
module.exports = function withLocalApiHttp(config) {
  const apiUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim()
  if (!apiUrl?.startsWith('http://')) return config

  return withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults)
    application.$['android:usesCleartextTraffic'] = 'true'
    return mod
  })
}
