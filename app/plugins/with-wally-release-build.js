const fs = require('fs')
const path = require('path')
const { withAppBuildGradle, withDangerousMod, withGradleProperties } = require('expo/config-plugins')

const PROGUARD_KEEP_BLOCK = `
# Solana Mobile Wallet Adapter & Android Widget reflection rules
-keep class com.solana.mobilewalletadapter.** { *; }
-keep class com.solanamobile.** { *; }
-keep class com.reactnativeandroidwidget.** { *; }
`.trim()

const RELEASE_SIGNING_CONFIG = `        dappStore {
            def keystorePath = findProperty("dappKeystorePath") ?: System.getenv("DAPP_KEYSTORE_PATH")
            if (keystorePath) {
                storeFile file(keystorePath)
                storePassword findProperty("dappKeystorePwd") ?: System.getenv("DAPP_KEYSTORE_PWD")
                keyAlias(findProperty("dappKeyAlias") ?: System.getenv("DAPP_KEY_ALIAS") ?: "wally")
                keyPassword findProperty("dappKeyPwd") ?: System.getenv("DAPP_KEY_PWD")
            }
        }`

/**
 * Configures release APK signing via external Gradle/env credentials (never hardcoded in repo)
 * and keeps Mobile Wallet Adapter / widget reflection intact across Expo prebuilds.
 */
function withWallyReleaseBuild(config) {
  config = withGradleProperties(config, (modConfig) => {
    const props = modConfig.modResults
    const idx = props.findIndex(
      (item) => item.type === 'property' && item.key === 'android.enableMinifyInReleaseBuilds',
    )
    if (idx >= 0) {
      props[idx].value = 'false'
    } else {
      props.push({ type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'false' })
    }
    return modConfig
  })

  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents

    if (!contents.includes('dappStore {')) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*\n\s*debug\s*\{[\s\S]*?\n\s*\})/,
        `$1\n${RELEASE_SIGNING_CONFIG}`,
      )
    }

    contents = contents.replace(
      /(release\s*\{[\s\S]*?signingConfig\s+)signingConfigs\.debug/,
      '$1signingConfigs.dappStore',
    )

    modConfig.modResults.contents = contents
    return modConfig
  })

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const proguardPath = path.join(modConfig.modRequest.platformProjectRoot, 'app/proguard-rules.pro')
      if (!fs.existsSync(proguardPath)) {
        return modConfig
      }

      const existing = fs.readFileSync(proguardPath, 'utf8')
      if (!existing.includes('com.solana.mobilewalletadapter')) {
        fs.writeFileSync(proguardPath, `${existing.trimEnd()}\n\n${PROGUARD_KEEP_BLOCK}\n`, 'utf8')
      }

      return modConfig
    },
  ])

  return config
}

module.exports = withWallyReleaseBuild
