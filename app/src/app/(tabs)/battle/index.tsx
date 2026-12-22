import { Ionicons } from '@expo/vector-icons'
import { useStore } from '@nanostores/react'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useCSSVariable, useUniwind } from 'uniwind'

import droneDefenseBanner from '@/assets/images/drone-defense-banner.jpg'
import { $battleStats, computeBattleRank } from '@/features/battle/battle-stats-store'

export default function PlayTabScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { theme } = useUniwind()
  const isDark = theme === 'dark'
  const pageBgColor = useCSSVariable('--background') as string
  const stats = useStore($battleStats)
  const rank = computeBattleRank(stats.xp)

  const handlePlay = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
    router.push('/play/drone-defense')
  }

  return (
    <ScrollView
      className="flex-1"
      contentContainerStyle={{
        paddingTop: insets.top + 14,
        paddingHorizontal: 16,
        paddingBottom: 28,
        gap: 20,
      }}
      showsVerticalScrollIndicator={false}
      style={{ backgroundColor: pageBgColor }}
    >
      <Text className="font-extrabold text-3xl tracking-tight text-neutral-900 dark:text-white">Play</Text>

      {/* Compact Full-Width Rectangular Game Card */}
      <Pressable
        onPress={handlePlay}
        style={({ pressed }) => [
          styles.bannerCard,
          {
            backgroundColor: isDark ? '#121826' : '#0F172A',
            transform: [{ scale: pressed ? 0.985 : 1 }],
          },
        ]}
      >
        <Image resizeMode="cover" source={droneDefenseBanner} style={styles.bannerImage} />
        <View pointerEvents="none" style={styles.bannerScrim} />

        <View style={styles.bannerContent}>
          <View style={styles.bannerText}>
            <Text style={styles.gameTitle}>Drone Defense</Text>
            <Text style={styles.gameSubtitle}>Practice vs Wally AI or battle Online 1v1.</Text>
          </View>

          <Pressable
            onPress={handlePlay}
            style={({ pressed }) => [styles.playBtn, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}
          >
            <Ionicons color="#082F49" name="play" size={16} />
            <Text style={styles.playBtnText}>Play</Text>
          </Pressable>
        </View>
      </Pressable>

      {/* Compact Player Record */}
      <View
        className="flex-row items-center justify-between rounded-2xl border border-neutral-200/80 px-4 py-4 dark:border-neutral-800"
        style={{ backgroundColor: isDark ? '#181A20' : '#FFFFFF' }}
      >
        <View className="flex-1 items-center">
          <Text className="font-extrabold text-xl text-neutral-900 dark:text-white">{stats.wins}</Text>
          <Text className="font-medium text-xs text-neutral-500 dark:text-neutral-400">Wins</Text>
        </View>
        <View className="h-8 w-[1px] bg-neutral-200 dark:bg-neutral-800" />
        <View className="flex-1 items-center">
          <Text className="font-extrabold text-xl text-neutral-900 dark:text-white">{stats.currentStreak}</Text>
          <Text className="font-medium text-xs text-neutral-500 dark:text-neutral-400">Streak</Text>
        </View>
        <View className="h-8 w-[1px] bg-neutral-200 dark:bg-neutral-800" />
        <View className="flex-1 items-center">
          <Text className="font-extrabold text-xl text-neutral-900 dark:text-white">{stats.xp}</Text>
          <Text className="font-medium text-xs text-neutral-500 dark:text-neutral-400">XP</Text>
        </View>
        <View className="h-8 w-[1px] bg-neutral-200 dark:bg-neutral-800" />
        <View className="flex-1 items-center">
          <Text className="font-bold text-sm text-[#02A9EF]">{rank}</Text>
          <Text className="font-medium text-xs text-neutral-500 dark:text-neutral-400">Rank</Text>
        </View>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  bannerCard: {
    width: '100%',
    height: 112,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    elevation: 4,
  },
  bannerImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  bannerScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 15, 32, 0.56)',
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  bannerText: {
    flex: 1,
    gap: 2,
  },
  gameTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 20,
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 4,
  },
  gameSubtitle: {
    color: '#E2E8F0',
    fontFamily: 'Manrope_500Medium',
    fontSize: 12,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 3,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 18,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#38E8FF',
  },
  playBtnText: {
    color: '#082F49',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
  },
})
